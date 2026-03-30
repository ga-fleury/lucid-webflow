import type {
    BundleManifest,
    BuiltBundles,
    BuiltBundleInfo,
    ModuleUsageAnalysis,
    PageMetadata,
} from '../types/bundle-types.ts';

type BuiltPageBundle = BuiltBundles['pages'] extends Map<string, infer V> ? V : never;

type ModuleUsageEntry = {
    module: string;
    pages: string[];
};

type PageModulesEntry = {
    pageId: string;
    modules: string[];
};

type UsageCountEntry = {
    module: string;
    count: number;
};

type UniqueModuleEntry = {
    module: string;
    pageId: string;
};

export interface SerializedModuleUsageAnalysis {
    moduleUsage: ModuleUsageEntry[];
    pageModules: PageModulesEntry[];
    usageCounts: UsageCountEntry[];
    sharedModules: string[];
    uniqueModules: UniqueModuleEntry[];
    totalPages: number;
    totalModules: number;
    pageMetadata: Array<PageMetadata & { pageId: string }>;
    missingPages?: string[];
}

export interface SerializedBuiltBundles {
    vendor: {
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    } | null;
    styles: {
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    } | null;
    global: {
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    };
    pages: Array<{
        pageId: string;
        pageName: string;
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    }>;
    modules: Array<{
        moduleName: string;
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    }>;
}

export interface SerializedBundleManifest {
    version: string;
    timestamp: string;
    siteId: string;
    bundleRoot?: string | null;
    vendor: BundleManifest['vendor'] | null;
    styles: BundleManifest['styles'] | null;
    global: BundleManifest['global'];
    pages: Array<BundleManifest['pages'][string] & { pageId: string }>;
    modules: Array<NonNullable<BundleManifest['modules']>[string] & { moduleName: string }> | undefined;
    previousVersion?: string;
}

export function serializeModuleUsageAnalysis(
    analysis: ModuleUsageAnalysis
): SerializedModuleUsageAnalysis {
    const moduleUsage: ModuleUsageEntry[] = [];
    for (const [moduleName, pages] of analysis.moduleUsageMap.entries()) {
        moduleUsage.push({ module: moduleName, pages: Array.from(pages).sort() });
    }

    const pageModules: PageModulesEntry[] = [];
    for (const [pageId, modules] of analysis.pageModuleMap.entries()) {
        pageModules.push({ pageId, modules: Array.from(modules).sort() });
    }

    const usageCounts: UsageCountEntry[] = [];
    for (const [moduleName, count] of analysis.usageCounts.entries()) {
        usageCounts.push({ module: moduleName, count });
    }

    const uniqueModules: UniqueModuleEntry[] = [];
    for (const [moduleName, pageId] of analysis.uniqueModules.entries()) {
        uniqueModules.push({ module: moduleName, pageId });
    }

    const pageMetadata: Array<PageMetadata & { pageId: string }> = [];
    analysis.pageMetadata?.forEach((value, key) => {
        pageMetadata.push({ ...value, pageId: key });
    });

    return {
        moduleUsage: moduleUsage.sort((a, b) => a.module.localeCompare(b.module)),
        pageModules: pageModules.sort((a, b) => a.pageId.localeCompare(b.pageId)),
        usageCounts: usageCounts.sort((a, b) => a.module.localeCompare(b.module)),
        sharedModules: [...analysis.sharedModules].sort(),
        uniqueModules: uniqueModules.sort((a, b) => a.module.localeCompare(b.module)),
        totalPages: analysis.totalPages,
        totalModules: analysis.totalModules,
        pageMetadata: pageMetadata.sort((a, b) => a.pageId.localeCompare(b.pageId)),
        missingPages: analysis.missingPages,
    };
}

export function serializeBuiltBundles(bundles: BuiltBundles): SerializedBuiltBundles {
    const pages: SerializedBuiltBundles['pages'] = [];

    for (const [pageId, bundle] of bundles.pages.entries()) {
        pages.push({
            pageId,
            pageName: bundle.pageName,
            modules: [...bundle.modules],
            size: bundle.size,
            hash: bundle.hash,
            content: bundle.content,
            moduleHashes: { ...bundle.moduleHashes },
        });
    }

    const modules: SerializedBuiltBundles['modules'] = [];
    for (const [moduleName, bundle] of bundles.modules.entries()) {
        modules.push({
            moduleName,
            size: bundle.size,
            hash: bundle.hash,
            content: bundle.content,
            moduleHashes: { ...bundle.moduleHashes },
        });
    }

    return {
        vendor: bundles.vendor
            ? {
                  modules: [...bundles.vendor.modules],
                  size: bundles.vendor.size,
                  hash: bundles.vendor.hash,
                  content: bundles.vendor.content,
                  moduleHashes: { ...bundles.vendor.moduleHashes },
              }
            : null,
        styles: bundles.styles
            ? {
                  size: bundles.styles.size,
                  hash: bundles.styles.hash,
                  content: bundles.styles.content,
                  moduleHashes: { ...bundles.styles.moduleHashes },
              }
            : null,
        global: {
            modules: [...bundles.global.modules],
            size: bundles.global.size,
            hash: bundles.global.hash,
            content: bundles.global.content,
            moduleHashes: { ...bundles.global.moduleHashes },
        },
        pages: pages.sort((a, b) => a.pageId.localeCompare(b.pageId)),
        modules: modules.sort((a, b) => a.moduleName.localeCompare(b.moduleName)),
    };
}

export function serializeManifest(manifest: BundleManifest): SerializedBundleManifest {
    const pages = Object.entries(manifest.pages).map(([pageId, entry]) => ({
        pageId,
        ...entry,
    }));

    const modules = manifest.modules 
        ? Object.entries(manifest.modules).map(([moduleName, entry]) => ({
            moduleName,
            ...entry,
        }))
        : undefined;

    return {
        version: manifest.version,
        timestamp: manifest.timestamp,
        siteId: manifest.siteId,
        bundleRoot: manifest.bundleRoot ?? null,
        vendor: manifest.vendor ?? null,
        styles: manifest.styles ?? null,
        global: manifest.global,
        pages: pages.sort((a, b) => a.pageId.localeCompare(b.pageId)),
        modules: modules?.sort((a, b) => a.moduleName.localeCompare(b.moduleName)),
        previousVersion: manifest.previousVersion,
    };
}

export function deserializeBuiltBundles(serialized: SerializedBuiltBundles): BuiltBundles {
    const pages = new Map<string, BuiltPageBundle>();

    for (const page of serialized.pages) {
        pages.set(page.pageId, {
            pageId: page.pageId,
            pageName: page.pageName,
            modules: page.modules,
            size: page.size,
            hash: page.hash,
            content: page.content,
            moduleHashes: page.moduleHashes ?? {},
        });
    }

    const modules = new Map<string, BuiltBundleInfo>();
    for (const module of serialized.modules || []) {
        modules.set(module.moduleName, {
            modules: [],
            size: module.size,
            hash: module.hash,
            content: module.content,
            moduleHashes: module.moduleHashes ?? {},
        });
    }

    return {
        vendor: serialized.vendor
            ? {
                  modules: serialized.vendor.modules,
                  size: serialized.vendor.size,
                  hash: serialized.vendor.hash,
                  content: serialized.vendor.content,
                  moduleHashes: serialized.vendor.moduleHashes ?? {},
              }
            : null,
        styles: serialized.styles
            ? {
                  modules: [],
                  size: serialized.styles.size,
                  hash: serialized.styles.hash,
                  content: serialized.styles.content,
                  moduleHashes: serialized.styles.moduleHashes ?? {},
              }
            : null,
        global: {
            modules: serialized.global.modules,
            size: serialized.global.size,
            hash: serialized.global.hash,
            content: serialized.global.content,
            moduleHashes: serialized.global.moduleHashes ?? {},
        },
        pages,
        modules,
    };
}

export function deserializeManifest(serialized: SerializedBundleManifest): BundleManifest {
    const pages: BundleManifest['pages'] = {};
    for (const entry of serialized.pages) {
        pages[entry.pageId] = {
            pageName: entry.pageName,
            bundleSlug: entry.bundleSlug,
            modules: entry.modules,
            r2Key: entry.r2Key,
            blobPath: entry.blobPath,
            hostedUrl: entry.hostedUrl,
            hash: entry.hash,
            size: entry.size,
            moduleHashes: entry.moduleHashes ?? {},
            primaryPath: entry.primaryPath,
            paths: entry.paths,
            pattern: entry.pattern,
            isTemplate: entry.isTemplate,
        };
    }

    // Deserialize modules registry
    const modules: BundleManifest['modules'] = {};
    if (serialized.modules) {
        for (const entry of serialized.modules) {
            modules[entry.moduleName] = {
                modules: entry.modules,
                r2Key: entry.r2Key,
                blobPath: entry.blobPath,
                hostedUrl: entry.hostedUrl,
                hash: entry.hash,
                size: entry.size,
                bundleSlug: entry.bundleSlug,
                moduleHashes: entry.moduleHashes ?? {},
            };
        }
    }

    return {
        version: serialized.version,
        timestamp: serialized.timestamp,
        siteId: serialized.siteId,
        bundleRoot: serialized.bundleRoot ?? undefined,
        vendor: serialized.vendor ?? undefined,
        styles: serialized.styles ?? undefined,
        global: serialized.global,
        pages,
        modules: Object.keys(modules).length > 0 ? modules : undefined,
        previousVersion: serialized.previousVersion,
    };
}
