import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

import { getLatestManifest, getManifest } from '@/lib/manifest-manager.ts';
import type { BundleManifest } from '@/lib/types/bundle-types.ts';

// Legacy loader kept for local dev fallback when modules are requested directly
const LUCID_MODULE_LOADER = `
if(!window.LucidModuleLoader){window.LucidModuleLoader={getModuleBaseUrl:function(){if(this._cachedBaseUrl)return this._cachedBaseUrl;var e=new URLSearchParams(window.location.search),t=e.get("dev_url"),n;return n=window.lucidModuleBaseUrl?window.lucidModuleBaseUrl:t?t.endsWith("/modules/")||t.endsWith("/modules")?t.endsWith("/")?t:t+"/":t+(t.endsWith("/")?"modules/":"/modules/"):window.location.hostname==="localhost"?"http://localhost:3000/modules/":"/lucid/modules-compiled/",this._cachedBaseUrl=n,n},loadModuleCSS:function(e){var t=e+".bundle.css";if(!document.querySelector('link[data-module-style="'+e+'"]')){var n=this.getModuleBaseUrl(),o=n+t,i=document.createElement("link");i.rel="stylesheet",i.href=o,i.setAttribute("data-module-style",e),i.onerror=function(){window.Lucid&&window.Lucid.debug&&console.warn("["+e+"] CSS file not found:",o),this.remove()},i.onload=function(){window.Lucid&&window.Lucid.debug&&window.Lucid.log("["+e+"] CSS loaded:",o)},document.head.appendChild(i)}},parseOptions:function(e){var t={},n=Array.from(e.attributes).some(function(e){return e.name.startsWith("data-options-")});return n&&Array.from(e.attributes).forEach(function(e){if(e.name.startsWith("data-options-")){var n=e.name.replace("data-options-","");t[n]=e.value}}),t},initModule:function(e,t){this.loadModuleCSS(e);var n=document.querySelectorAll("[data-module]"),o=0;n.forEach(function(n){if(!n.hasAttribute("data-module-initialized-"+e)){var i=n.getAttribute("data-module").split(" ");if(i.some(function(t){return t===e||t.toLowerCase()===e.toLowerCase()})&&t){var r=this.parseOptions(n);try{new t(n,r),n.setAttribute("data-module-initialized-"+e,"true"),o++,window.Lucid&&window.Lucid.debug&&window.Lucid.log("Initialized "+e+" instance")}catch(t){console.error("["+e+"] Initialization error:",t)}}}},this),window.Lucid&&window.Lucid.debug&&o>0&&window.Lucid.log("Module "+e+" initialized on "+o+" element(s)"),window.dispatchEvent(new CustomEvent("lucid:module-ready",{detail:{module:e,count:o}}))},ready:function(e){document.readyState==="loading"?document.addEventListener("DOMContentLoaded",e):e()}}}
`;

export const config = {
    runtime: 'edge',
};

export const GET: APIRoute = async ({ params, url, locals }) => {
    const slug = (params.page ?? '').replace(/\.js$/, '');
    const requestedType =
        url.searchParams.get('type') ?? (slug === 'global' ? 'global' : slug === 'vendor' ? 'vendor' : 'page');
    const version = url.searchParams.get('v') ?? undefined;
    const pageId = url.searchParams.get('pageId') ?? undefined;

    const env = (locals as any)?.runtime?.env as { WEBFLOW_SCRIPTS?: R2Bucket } | undefined;
    const bucket = env?.WEBFLOW_SCRIPTS;

    if (bucket) {
        try {
            const manifest = version ? await getManifest(version, bucket) : await getLatestManifest(bucket);
            const response = await serveFromManifest({
                manifest,
                bucket,
                slug,
                requestedType,
                pageId,
            });

            if (response) {
                return response;
            }
        } catch (error) {
            console.error('[bundle-endpoint] Failed to serve from manifest:', error);
        }
    }

    if (url.searchParams.has('modules')) {
        return legacyBundleResponse(slug, url);
    }

    return new Response('Bundle not found', {
        status: 404,
        headers: {
            'Content-Type': 'text/plain',
            'Access-Control-Allow-Origin': '*',
        },
    });
};

async function serveFromManifest({
    manifest,
    bucket,
    slug,
    requestedType,
    pageId,
}: {
    manifest: BundleManifest;
    bucket: R2Bucket;
    slug: string;
    requestedType: string;
    pageId?: string;
}): Promise<Response | null> {
    if (requestedType === 'global') {
        const key = manifest.global.r2Key;
        return await serveR2Object(bucket, key, {
            etagSeed: manifest.global.hash,
            manifest,
            bundleType: 'global',
            bundleId: 'global',
            size: manifest.global.size,
        });
    }

    if (requestedType === 'vendor') {
        const vendor = manifest.vendor;
        if (!vendor) {
            return null;
        }
        return await serveR2Object(bucket, vendor.r2Key, {
            etagSeed: vendor.hash,
            manifest,
            bundleType: 'vendor',
            bundleId: 'vendor',
            size: vendor.size,
        });
    }

    const entry = resolvePageEntry(manifest, { slug, pageId });
    if (!entry) {
        return null;
    }

    return await serveR2Object(bucket, entry.r2Key, {
        etagSeed: entry.hash,
        manifest,
        bundleType: 'page',
        bundleId: entry.pageId,
        size: entry.size,
    });
}

function resolvePageEntry(
    manifest: BundleManifest,
    { slug, pageId }: { slug: string; pageId?: string }
): (BundleManifest['pages'][string] & { pageId: string }) | null {
    if (pageId && manifest.pages[pageId]) {
        return { ...manifest.pages[pageId], pageId };
    }

    const normalizedSlug = slug.toLowerCase();
    const pageEntries = Object.entries(manifest.pages) as Array<[
        string,
        BundleManifest['pages'][string]
    ]>;

    for (const [id, entry] of pageEntries) {
        if (entry.bundleSlug === normalizedSlug) {
            return { ...entry, pageId: id };
        }
    }

    return null;
}

async function serveR2Object(
    bucket: R2Bucket,
    key: string,
    options: {
        etagSeed: string;
        manifest: BundleManifest;
        bundleType: 'global' | 'page' | 'vendor';
        bundleId: string;
        size: number;
    }
): Promise<Response | null> {
    try {
        const object = await bucket.get(key);
        if (!object) {
            return null;
        }

        const content = await object.text();
        const headers = new Headers();
        headers.set('Content-Type', object.httpMetadata?.contentType ?? 'application/javascript; charset=utf-8');
        headers.set('Cache-Control', object.httpMetadata?.cacheControl ?? 'public, max-age=31536000, immutable');
        headers.set('ETag', object.httpEtag ?? `"${options.bundleType}-${options.etagSeed}"`);
        headers.set('X-Lucid-Manifest-Version', options.manifest.version);
        headers.set('X-Lucid-Bundle-Key', key);
        headers.set('X-Lucid-Bundle-Type', options.bundleType);
        headers.set('X-Lucid-Bundle-Id', options.bundleId);
        headers.set('X-Lucid-Bundle-Size', String(object.size ?? options.size));
        headers.set('Access-Control-Allow-Origin', '*');

        return new Response(content, {
            status: 200,
            headers,
        });
    } catch (error) {
        console.error('[bundle-endpoint] Failed to read R2 object:', error);
        return null;
    }
}

async function legacyBundleResponse(slug: string, url: URL): Promise<Response> {
    const modulesParam = url.searchParams.get('modules');
    if (!modulesParam) {
        return new Response('Modules parameter required for legacy bundling', {
            status: 400,
            headers: {
                'Content-Type': 'text/plain',
                'Access-Control-Allow-Origin': '*',
            },
        });
    }

    const moduleNames = modulesParam.split(',').map((m) => m.trim()).filter(Boolean);
    if (!moduleNames.length) {
        return new Response('No valid module names provided', {
            status: 400,
            headers: {
                'Content-Type': 'text/plain',
                'Access-Control-Allow-Origin': '*',
            },
        });
    }

    const moduleContents: string[] = [];
    const missingModules: string[] = [];

    for (const moduleName of moduleNames) {
        const content = await loadModuleContent(moduleName);
        if (content) {
            moduleContents.push(`// Module: ${moduleName}\n${content}`);
        } else {
            missingModules.push(moduleName);
        }
    }

    if (!moduleContents.length) {
        return new Response(`No modules found. Missing: ${missingModules.join(', ')}`, {
            status: 404,
            headers: {
                'Content-Type': 'text/plain',
                'Access-Control-Allow-Origin': '*',
            },
        });
    }

    const version = url.searchParams.get('v') ?? 'dev';
    const includeLoader = url.searchParams.get('loader') !== 'false';

    let bundleContent = '';
    bundleContent += `/**\n * Lucid Framework Bundle: ${slug}\n * Modules: ${moduleNames.join(', ')}\n * Version: ${version}\n * Generated: ${new Date().toISOString()}\n */\n\n`;

    if (includeLoader) {
        bundleContent += `${LUCID_MODULE_LOADER}\n\n`;
    }

    bundleContent += moduleContents.join('\n\n');
    bundleContent += `\n\nconsole.log('[Lucid Bundle CDN] Loaded ${slug}: ${moduleNames.join(', ')}');`;

    return new Response(bundleContent, {
        status: 200,
        headers: {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'public, max-age=60',
            'Access-Control-Allow-Origin': '*',
            'X-Lucid-Bundle-Type': 'legacy',
        },
    });
}

async function loadModuleContent(moduleName: string): Promise<string | null> {
    const moduleFileName = `${moduleName}.bundle.js`;
    const modulePath = join(process.cwd(), 'src', 'modules-compiled', moduleFileName);

    if (!existsSync(modulePath)) {
        console.warn(`[bundle-endpoint] Module not found for legacy bundling: ${moduleName}`);
        return null;
    }

    try {
        return await readFile(modulePath, 'utf8');
    } catch (error) {
        console.error(`[bundle-endpoint] Failed to read module ${moduleName}:`, error);
        return null;
    }
}

export const OPTIONS: APIRoute = async () => {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
        },
    });
};
