import type { APIRoute } from 'astro';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { getStorageFromEnv, type StorageProvider } from '@/lib/storage';
import {
    deserializeBuiltBundles,
    deserializeManifest,
    type SerializedBuiltBundles,
    type SerializedBundleManifest,
} from '@/lib/utils/bundle-serialization.ts';
import type { BuiltBundleInfo, BuiltPageBundle } from '@/lib/types/bundle-types.ts';

export const config = {
    runtime: 'edge',
};

interface DeployRequest {
    siteId?: string;
    bundles?: SerializedBuiltBundles;
    manifest?: SerializedBundleManifest;
}

interface RegisteredScript {
    id: string;
    displayName: string;
    version?: string;
}

type ManifestSiteEntry = {
    bundleSlug: string;
    modules: string[];
    r2Key: string;
    blobPath?: string;
    hostedUrl?: string;
    hash: string;
    size: number;
    moduleHashes: Record<string, string>;
};

type ManifestPageEntry = ManifestSiteEntry & { pageName: string };

const DEFAULT_BLOB_BASE_PATH = 'lucid/scripts';
const DEV_LOG_PREFIX = '[Lucid]';

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const body = (await request.json()) as DeployRequest;
        const { siteId, bundles: serializedBundles, manifest: serializedManifest } = body;

        if (!siteId) {
            return jsonResponse({ success: false, error: 'siteId is required' }, 400);
        }

        if (!serializedBundles || !serializedManifest) {
            return jsonResponse({ success: false, error: 'bundles and manifest are required' }, 400);
        }

        const session = validateSessionFromRequest(request);
        if (!session?.accessToken) {
            return jsonResponse({ success: false, error: 'Authentication required' }, 401);
        }

        if (serializedManifest.siteId !== siteId) {
            return jsonResponse({ success: false, error: 'Manifest siteId mismatch' }, 400);
        }

        const env = (locals as any)?.runtime?.env;

        let storage: StorageProvider;
        try {
            storage = getStorageFromEnv(env);
        } catch (error) {
            return jsonResponse({ success: false, error: `Storage configuration error: ${error}` }, 500);
        }

        const blobBasePath = (env?.LUCID_BLOB_BASE_PATH || env?.VERCEL_BLOB_BASE_PATH || DEFAULT_BLOB_BASE_PATH).replace(/\/$/, '');
        const bundles = deserializeBuiltBundles(serializedBundles);
        const manifest = deserializeManifest(serializedManifest);

        const bundleRoot = manifest.bundleRoot;

        const registeredScripts = await retryWithBackoff(
            () => listRegisteredScripts(session.accessToken, siteId),
            { retries: 5, baseDelayMs: 400 }
        );
        const siteCustomCode = await retryWithBackoff(
            () => getSiteCustomCode(session.accessToken, siteId),
            { retries: 5, baseDelayMs: 400 }
        );
        let siteScripts = Array.isArray(siteCustomCode?.scripts) ? [...siteCustomCode.scripts] : [];

        const siteResults: Array<{ type: 'vendor' | 'global'; url: string; scriptId: string }> = [];

        // Vendor bundle (site-wide)
        if (bundles.vendor && manifest.vendor) {
            const vendorResult = await processSiteBundle({
                accessToken: session.accessToken,
                siteId,
                displayName: buildDisplayName('Vendor Bundle'),
                bundle: bundles.vendor,
                manifestEntry: manifest.vendor,
                storage,
                blobBasePath,
                registeredScripts,
                siteScripts,
                version: manifest.version,
                bundleRoot: bundleRoot,
            });

            siteScripts = vendorResult.siteScripts;
            siteResults.push({ type: 'vendor', url: vendorResult.url, scriptId: vendorResult.scriptId });
        }

        // Note: CSS is now inlined into global.js, no separate styles upload needed

        // Global bundle (site-wide)
        const globalResult = await processSiteBundle({
            accessToken: session.accessToken,
            siteId,
            displayName: buildDisplayName('Global Bundle'),
            bundle: bundles.global,
            manifestEntry: manifest.global,
            storage,
            blobBasePath,
            registeredScripts,
            siteScripts,
            version: manifest.version,
            bundleRoot: bundleRoot,
        });

        siteScripts = globalResult.siteScripts;
        siteResults.push({ type: 'global', url: globalResult.url, scriptId: globalResult.scriptId });

        // Persist site-wide scripts (vendor + global)
        await retryWithBackoff(() => updateSiteCustomCode(session.accessToken, siteId, siteScripts), {
            retries: 6,
            baseDelayMs: 500,
        });

        // Handle page bundles
        const pageResults: Array<{ pageId: string; url: string; scriptId: string }> = [];
        let pageIndex = 0;
        for (const [pageId, pageBundle] of bundles.pages.entries()) {
            const manifestEntry = manifest.pages[pageId];
            if (!manifestEntry) {
                console.warn(`${DEV_LOG_PREFIX} No manifest entry found for page ${pageId}; skipping.`);
                continue;
            }

            if (pageIndex > 0) {
                await wait(900);
            }

            const result = await processPageBundle({
                accessToken: session.accessToken,
                siteId,
                pageId,
                displayName: buildDisplayName(`Page Bundle - ${manifestEntry.pageName || manifestEntry.bundleSlug}`),
                bundle: pageBundle,
                manifestEntry,
                storage,
                blobBasePath,
                registeredScripts,
                version: manifest.version,
                bundleRoot,
            });

            pageResults.push({ pageId, url: result.url, scriptId: result.scriptId });
            pageIndex += 1;
        }

        // Handle individual module bundles for emergency fallback
        const moduleResults: Record<string, { url: string; size: number }> = {};
        if (bundles.modules && bundles.modules.size > 0) {
            console.log(`${DEV_LOG_PREFIX} Uploading ${bundles.modules.size} individual module bundles...`);
            
            let moduleIndex = 0;
            for (const [moduleName, moduleBundle] of bundles.modules.entries()) {
                if (moduleIndex > 0 && moduleIndex % 10 === 0) {
                    await wait(500); // Small delay every 10 modules
                }

                const result = await processModuleBundle({
                    moduleName,
                    bundle: moduleBundle,
                    storage,
                    blobBasePath,
                    version: manifest.version,
                    siteId,
                    bundleRoot,
                });

                moduleResults[moduleName] = {
                    url: result.url,
                    size: moduleBundle.size,
                };

                // Update manifest with module info
                if (!manifest.modules) {
                    manifest.modules = {};
                }
                manifest.modules[moduleName] = {
                    r2Key: result.blobPath,
                    blobPath: result.blobPath,
                    hostedUrl: result.url,
                    hash: moduleBundle.hash,
                    size: moduleBundle.size,
                };

                moduleIndex += 1;
            }
            
            console.log(`${DEV_LOG_PREFIX} Successfully uploaded ${moduleIndex} module bundles`);
        }

        return jsonResponse({
            success: true,
            siteId,
            version: manifest.version,
            vendor: siteResults.find((entry) => entry.type === 'vendor') ?? null,
            global: siteResults.find((entry) => entry.type === 'global'),
            pages: pageResults,
            modules: moduleResults,
            manifest,
        });
    } catch (error) {
        console.error('[deploy-bundles] error:', error);
        return jsonResponse({ success: false, error: String(error) }, 500);
    }
};

async function processSiteBundle({
    accessToken,
    siteId,
    displayName,
    bundle,
    manifestEntry,
    storage,
    blobBasePath,
    registeredScripts,
    siteScripts,
    version,
    bundleRoot,
}: {
    accessToken: string;
    siteId: string;
    displayName: string;
    bundle: BuiltBundleInfo;
    manifestEntry: ManifestSiteEntry;
    storage: StorageProvider;
    blobBasePath: string;
    registeredScripts: RegisteredScript[];
    siteScripts: any[];
    version: string;
    bundleRoot?: string;
}) {
    const existingScript = findRegisteredScript(registeredScripts, displayName);
    const blobPath = ensureBlobPath(manifestEntry, siteId, blobBasePath, version, bundleRoot);

    const uploadResult = await storage.upload(blobPath, bundle.content);
    if (!uploadResult.success || !uploadResult.url) {
        throw new Error(`Upload failed: ${uploadResult.error || 'No URL returned'}`);
    }

    manifestEntry.blobPath = blobPath;
    manifestEntry.r2Key = blobPath;
    manifestEntry.hostedUrl = uploadResult.url;

    if (existingScript) {
        await deleteRegisteredScript(accessToken, siteId, existingScript.id);
        siteScripts = removeScriptById(siteScripts, existingScript.id);
        removeRegisteredScript(registeredScripts, existingScript.id);
    }

    const integrityHash = await computeIntegrityHash(bundle.content);

    const registered = await registerHostedScript(accessToken, siteId, {
        displayName,
        hostedLocation: uploadResult.url,
        version,
        integrityHash,
    });

    manifestEntry.hostedUrl = uploadResult.url;

    siteScripts = removeScriptById(siteScripts, registered.id);
    siteScripts.push(createScriptRef(registered.id, version));

    registeredScripts.push({ id: registered.id, displayName, version: registered.version });

    return {
        url: uploadResult.url,
        scriptId: registered.id,
        siteScripts,
    };
}

async function processPageBundle({
    accessToken,
    siteId,
    pageId,
    displayName,
    bundle,
    manifestEntry,
    storage,
    blobBasePath,
    registeredScripts,
    version,
    bundleRoot,
}: {
    accessToken: string;
    siteId: string;
    pageId: string;
    displayName: string;
    bundle: BuiltPageBundle | BuiltBundleInfo;
    manifestEntry: ManifestPageEntry;
    storage: StorageProvider;
    blobBasePath: string;
    registeredScripts: RegisteredScript[];
    version: string;
    bundleRoot?: string;
}) {
    const existingScript = findRegisteredScript(registeredScripts, displayName);
    const blobPath = ensureBlobPath(manifestEntry, siteId, blobBasePath, version, bundleRoot);

    const uploadResult = await storage.upload(blobPath, bundle.content);
    if (!uploadResult.success || !uploadResult.url) {
        throw new Error(`Upload failed: ${uploadResult.error || 'No URL returned'}`);
    }

    manifestEntry.blobPath = blobPath;
    manifestEntry.r2Key = blobPath;
    manifestEntry.hostedUrl = uploadResult.url;

    if (existingScript) {
        await deleteRegisteredScript(accessToken, siteId, existingScript.id);
        removeRegisteredScript(registeredScripts, existingScript.id);
    }

    const integrityHash = await computeIntegrityHash(bundle.content);

    const registered = await registerHostedScript(accessToken, siteId, {
        displayName,
        hostedLocation: uploadResult.url,
        version,
        integrityHash,
    });

    registeredScripts.push({ id: registered.id, displayName, version: registered.version });

    const pageCustomCode = await retryWithBackoff(() => getPageCustomCode(accessToken, pageId), {
        retries: 6,
        baseDelayMs: 500,
    });
    let pageScripts = Array.isArray(pageCustomCode?.scripts) ? [...pageCustomCode.scripts] : [];

    if (existingScript) {
        pageScripts = removeScriptById(pageScripts, existingScript.id);
    }

    pageScripts = removeScriptById(pageScripts, registered.id);
    pageScripts.push(createScriptRef(registered.id, version));

    await retryWithBackoff(() => updatePageCustomCode(accessToken, pageId, pageScripts), {
        retries: 6,
        baseDelayMs: 500,
    });

    return {
        url: uploadResult.url,
        scriptId: registered.id,
    };
}

function ensureBlobPath(
    manifestEntry: { blobPath?: string; r2Key: string; bundleSlug: string },
    siteId: string,
    basePath: string,
    version: string,
    bundleRoot?: string
): string {
    if (manifestEntry.blobPath) {
        return manifestEntry.blobPath;
    }
    if (bundleRoot) {
        const normalizedRoot = bundleRoot.replace(/\/$/, '');
        return `${normalizedRoot}/${manifestEntry.bundleSlug}.js`;
    }
    const normalizedBase = basePath.replace(/^\/+|\/+$/g, '');
    return `${normalizedBase}/${siteId}/${version}/${manifestEntry.bundleSlug}.js`;
}

function createScriptRef(scriptId: string, version: string) {
    return {
        id: scriptId,
        location: 'footer',
        version,
        attributes: {},
    };
}

function removeScriptById(scripts: any[], scriptId?: string): any[] {
    if (!scriptId) return scripts;
    return scripts.filter((entry) => entry?.id && entry.id !== scriptId);
}

function removeRegisteredScript(registry: RegisteredScript[], scriptId: string) {
    const index = registry.findIndex((entry) => entry.id === scriptId);
    if (index >= 0) {
        registry.splice(index, 1);
    }
}

function findRegisteredScript(registry: RegisteredScript[], displayName: string): RegisteredScript | undefined {
    return registry.find((entry) => entry.displayName === displayName);
}

function buildDisplayName(label: string): string {
    const cleaned = label.replace(/[^a-zA-Z0-9]/g, '');
    const suffix = cleaned || 'Bundle';
    const base = `Lucid${suffix}`;
    return base.length > 50 ? base.substring(0, 50) : base;
}

async function computeIntegrityHash(content: string): Promise<string> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
        throw new Error('Web Crypto API is not available to compute integrity hash.');
    }

    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const digest = await subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let base64: string;
    if (typeof btoa === 'function') {
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i += 1) {
            binary += String.fromCharCode(bytes[i]);
        }
        base64 = btoa(binary);
    } else {
        base64 = Buffer.from(bytes).toString('base64');
    }
    return `sha256-${base64}`;
}

async function listRegisteredScripts(accessToken: string, siteId: string): Promise<RegisteredScript[]> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        const message = await response.text();
        throw new Error(`Failed to list registered scripts: ${response.status} ${response.statusText} - ${message}`);
    }

    const data = (await response.json()) as { registeredScripts?: RegisteredScript[] };
    return Array.isArray(data.registeredScripts) ? data.registeredScripts : [];
}

async function deleteRegisteredScript(accessToken: string, siteId: string, scriptId: string): Promise<void> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/${scriptId}`, {
        method: 'DELETE',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok && response.status !== 404) {
        const message = await response.text();
        throw new Error(`Failed to delete script ${scriptId}: ${response.status} ${response.statusText} - ${message}`);
    }
}

async function registerHostedScript(
    accessToken: string,
    siteId: string,
    payload: { displayName: string; hostedLocation: string; version: string; integrityHash: string }
): Promise<{ id: string; version: string }> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/hosted`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({
            displayName: payload.displayName,
            version: payload.version,
            canCopy: true,
            hostedLocation: payload.hostedLocation,
            integrityHash: payload.integrityHash,
        }),
    });

    if (!response.ok) {
        const message = await response.text();
        throw new Error(`Failed to register hosted script: ${response.status} ${response.statusText} - ${message}`);
    }

    const data = (await response.json()) as { id: string; version: string };
    return { id: data.id, version: data.version };
}

async function getSiteCustomCode(accessToken: string, siteId: string): Promise<{ scripts?: any[] } | null> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/custom_code`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        if (response.status === 404) {
            return { scripts: [] };
        }
        const message = await response.text();
        throw new Error(`Failed to fetch site custom code: ${response.status} ${response.statusText} - ${message}`);
    }

    return (await response.json()) as { scripts?: any[] };
}

async function updateSiteCustomCode(accessToken: string, siteId: string, scripts: any[]): Promise<void> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/custom_code`, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({ scripts }),
    });

    if (!response.ok) {
        const message = await response.text();
        throw new Error(`Failed to update site custom code: ${response.status} ${response.statusText} - ${message}`);
    }
}

async function getPageCustomCode(accessToken: string, pageId: string): Promise<{ scripts?: any[] } | null> {
    const response = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        if (response.status === 404) {
            return { scripts: [] };
        }
        const message = await response.text();
        throw new Error(`Failed to fetch page custom code: ${response.status} ${response.statusText} - ${message}`);
    }

    return (await response.json()) as { scripts?: any[] };
}

async function updatePageCustomCode(accessToken: string, pageId: string, scripts: any[]): Promise<void> {
    const response = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({ scripts }),
    });

    if (!response.ok) {
        const message = await response.text();
        throw new Error(`Failed to update page custom code for ${pageId}: ${response.status} ${response.statusText} - ${message}`);
    }
}

async function retryWithBackoff<T>(task: () => Promise<T>, options: { retries?: number; baseDelayMs?: number } = {}) {
    const { retries = 4, baseDelayMs = 250 } = options;

    for (let attempt = 1; attempt <= retries; attempt += 1) {
        try {
            return await task();
        } catch (error) {
            const isLast = attempt === retries;
            const message = error instanceof Error ? error.message : String(error);
            const isRateLimit = /429/.test(message) || /Too Many Requests/i.test(message);

            if (isLast || !isRateLimit) {
                throw error;
            }

            const delay = baseDelayMs * 2 ** (attempt - 1);
            await wait(delay);
        }
    }

    throw new Error('retryWithBackoff exhausted all retries');
}

async function processModuleBundle({
    moduleName,
    bundle,
    storage,
    blobBasePath,
    version,
    siteId,
    bundleRoot,
}: {
    moduleName: string;
    bundle: BuiltBundleInfo;
    storage: StorageProvider;
    blobBasePath: string;
    version: string;
    siteId: string;
    bundleRoot?: string;
}) {
    // Build path: /modules/{moduleName}.js
    let blobPath: string;
    if (bundleRoot) {
        const normalizedRoot = bundleRoot.replace(/\/$/, '');
        blobPath = `${normalizedRoot}/modules/${moduleName}.js`;
    } else {
        const normalizedBase = blobBasePath.replace(/^\/+|\/+$/g, '');
        blobPath = `${normalizedBase}/${siteId}/${version}/modules/${moduleName}.js`;
    }

    const uploadResult = await storage.upload(blobPath, bundle.content);
    if (!uploadResult.success || !uploadResult.url) {
        throw new Error(`Module upload failed: ${uploadResult.error || 'No URL returned'}`);
    }

    return {
        url: uploadResult.url,
        blobPath,
    };
}

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}
