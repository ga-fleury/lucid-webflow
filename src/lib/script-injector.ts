import type { BundleManifest, ScriptInjectionPlan } from './types/bundle-types.ts';

interface ScriptInjectionOptions {
    manifestUrl?: string;
    bundleBaseUrl?: string;
    loaderUrl?: string | null;
    scriptIdPrefix?: string;
}

const DEFAULT_MANIFEST_URL = 'https://your-project.vercel.app/manifest.json';
const DEFAULT_LOADER_PATH = 'lucid-core.js';
const DEFAULT_PREFIX = 'lucid';

export function generateScriptTags(
    pageId: string,
    manifest: BundleManifest,
    options: ScriptInjectionOptions = {}
): ScriptInjectionPlan {
    const pageEntry = manifest.pages[pageId];
    if (!pageEntry) {
        throw new Error(`No page entry found in manifest for page ID "${pageId}"`);
    }

    const prefix = options.scriptIdPrefix ?? DEFAULT_PREFIX;
    const manifestUrl = options.manifestUrl ?? manifest.manifestUrl ?? DEFAULT_MANIFEST_URL;
    const bundleBaseUrl =
        options.bundleBaseUrl ?? manifest.bundleBaseUrl ?? manifest.assetBaseUrl ?? undefined;

    const vendorEntry = manifest.vendor;
    const vendorGlobals = Array.isArray(vendorEntry?.globals)
        ? vendorEntry.globals
        : Array.isArray(vendorEntry?.modules)
        ? vendorEntry.modules
        : [];

    const resolvedLoaderUrl = (() => {
        if (options.loaderUrl === null) {
            return null;
        }
        if (typeof options.loaderUrl === 'string' && options.loaderUrl.trim()) {
            return options.loaderUrl.trim();
        }
        try {
            return new URL(DEFAULT_LOADER_PATH, manifestUrl).toString();
        } catch {
            return DEFAULT_LOADER_PATH;
        }
    })();

    const configLines: string[] = [
        '<!-- Lucid Framework Loader Configuration -->',
        `<script id="${prefix}-config">`,
        '  (function(){',
        '    var config = window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {};',
        `    config.manifestUrl = ${JSON.stringify(manifestUrl)};`,
    ];

    if (bundleBaseUrl) {
        configLines.push(`    config.bundleBaseUrl = ${JSON.stringify(bundleBaseUrl)};`);
    }
    if (vendorGlobals.length) {
        configLines.push(`    config.vendorGlobals = ${JSON.stringify(vendorGlobals)};`);
    }
    configLines.push(`    config.pageId = ${JSON.stringify(pageId)};`);
    if (pageEntry.bundleSlug) {
        configLines.push(`    config.bundleSlug = ${JSON.stringify(pageEntry.bundleSlug)};`);
    }
    if (manifest.version) {
        configLines.push(`    config.manifestVersion = ${JSON.stringify(manifest.version)};`);
    }
    configLines.push('    window.__LUCID_MANIFEST_URL__ = config.manifestUrl;');
    if (bundleBaseUrl) {
        configLines.push('    window.__LUCID_BUNDLE_BASE_URL__ = config.bundleBaseUrl;');
    }
    if (vendorGlobals.length) {
        configLines.push('    window.__LucidVendorGlobals = config.vendorGlobals;');
    }
    configLines.push('    window.__LUCID_PAGE_ID__ = config.pageId;');
    if (pageEntry.bundleSlug) {
        configLines.push('    window.__LUCID_PAGE_SLUG__ = config.bundleSlug;');
    }
    configLines.push('    if (document && document.documentElement) {');
    configLines.push("      document.documentElement.setAttribute('data-lucid-page-id', String(config.pageId));");
    if (pageEntry.bundleSlug) {
        configLines.push(
            "      document.documentElement.setAttribute('data-lucid-page-slug', String(config.bundleSlug));"
        );
    }
    configLines.push('    }');
    configLines.push('  })();');
    configLines.push('</script>');

    if (resolvedLoaderUrl) {
        configLines.push(
            `<script src="${resolvedLoaderUrl}" data-lucid="core" id="${prefix}-core-script" defer></script>`
        );
    }

    const htmlSnippet = configLines.join('\n');

    return {
        manifestUrl,
        bundleBaseUrl,
        pageId,
        pageName: pageEntry.pageName,
        bundleSlug: pageEntry.bundleSlug,
        loaderScript: resolvedLoaderUrl
            ? {
                  url: resolvedLoaderUrl,
                  id: `${prefix}-core-script`,
                  defer: true,
              }
            : undefined,
        htmlSnippet,
    };
}
