import type { BundleManifest, BuiltBundles, PageMetadata } from './types/bundle-types.ts';

const DEFAULT_BLOB_BASE_PATH = 'lucid/scripts';

export function createBundleSlug(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
}

export function buildBundleRoot(
    siteId: string,
    version: string,
    globalHash: string,
    basePath: string = DEFAULT_BLOB_BASE_PATH
): string {
    const normalizedBase = basePath.replace(/^\/+|\/+$/g, '');
    const hashSegment = globalHash ? globalHash.slice(0, 12) : version.replace(/[^a-z0-9]/gi, '').slice(0, 12);
    const prefix = normalizedBase ? `${normalizedBase}/` : '';
    return `${prefix}${version}-${hashSegment}`;
}

export function buildBundleBlobPath(root: string, slug: string): string {
    const normalizedRoot = root.replace(/\/$/, '');
    return `${normalizedRoot}/${slug}.js`;
}

export function composeManifest(
    siteId: string,
    version: string,
    bundles: BuiltBundles,
    metadataMap?: Map<string, PageMetadata>,
    basePath: string = DEFAULT_BLOB_BASE_PATH
): BundleManifest {
    const timestamp = new Date().toISOString();
    const globalSlug = 'global';
    const bundleRoot = buildBundleRoot(siteId, version, bundles.global.hash, basePath);
    const globalBlobPath = buildBundleBlobPath(bundleRoot, globalSlug);
    const vendorBundle = bundles.vendor;
    const vendorSlug = 'vendor';
    const vendorEntry = vendorBundle
        ? {
              modules: vendorBundle.modules,
              r2Key: buildBundleBlobPath(bundleRoot, vendorSlug),
              blobPath: buildBundleBlobPath(bundleRoot, vendorSlug),
              hash: vendorBundle.hash,
              size: vendorBundle.size,
              bundleSlug: vendorSlug,
              moduleHashes: { ...vendorBundle.moduleHashes },
          }
        : undefined;
    
    // Note: CSS is now inlined into global.js, styles bundle is always null
    const stylesEntry = undefined;

    const pages: BundleManifest['pages'] = {};

    for (const [pageId, bundle] of bundles.pages.entries()) {
        const bundleSlug = createBundleSlug(bundle.pageName || pageId);
        const blobPath = buildBundleBlobPath(bundleRoot, `pages/${bundleSlug}`);
        const metadata = metadataMap?.get(pageId);
        const paths = metadata
            ? [metadata.path, ...(metadata.extraPaths ?? [])].filter(Boolean).filter(
                  (value, index, self) => value && self.indexOf(value) === index
              )
            : undefined;
        pages[pageId] = {
            pageName: bundle.pageName,
            bundleSlug,
            modules: bundle.modules,
            r2Key: blobPath,
            blobPath,
            hash: bundle.hash,
            size: bundle.size,
            moduleHashes: { ...bundle.moduleHashes },
            primaryPath: metadata?.path,
            paths,
            pattern: metadata?.pattern,
            isTemplate: metadata?.isTemplate,
        };
    }

    // Build modules registry for emergency fallback
    const modules: BundleManifest['modules'] = {};
    for (const [moduleName, bundle] of bundles.modules.entries()) {
        const moduleBlobPath = buildBundleBlobPath(bundleRoot, `modules/${moduleName}`);
        modules[moduleName] = {
            modules: bundle.modules,
            r2Key: moduleBlobPath,
            blobPath: moduleBlobPath,
            hash: bundle.hash,
            size: bundle.size,
            bundleSlug: moduleName,
            moduleHashes: { ...bundle.moduleHashes },
        };
    }

    const normalizedRootNoSlash = bundleRoot.replace(/^\/+/g, '').replace(/\/$/g, '');
    const bundleBaseUrl = `/${normalizedRootNoSlash}/`;

    return {
        version,
        timestamp,
        siteId,
        bundleRoot,
        bundleBaseUrl,
        vendor: vendorEntry,
        styles: stylesEntry,
        global: {
            modules: bundles.global.modules,
            r2Key: globalBlobPath,
            blobPath: globalBlobPath,
            hash: bundles.global.hash,
            size: bundles.global.size,
            bundleSlug: globalSlug,
            moduleHashes: { ...bundles.global.moduleHashes },
        },
        pages,
        modules,
    };
}

export function generateTimestampVersion(date: Date = new Date()): string {
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const hh = String(date.getUTCHours()).padStart(2, '0');
    const min = String(date.getUTCMinutes()).padStart(2, '0');
    const ss = String(date.getUTCSeconds()).padStart(2, '0');
    return `${yyyy}.${mm}.${dd}-${hh}${min}${ss}`;
}
