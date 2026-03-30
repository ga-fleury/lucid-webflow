export interface PageMetadata {
    id: string;
    name: string;
    slug: string | null;
    url: string;
    path: string;
    hash?: string;
    collectionId?: string | null;
    collectionItemCount?: number;
    sampleItemSlug?: string | null;
    extraPaths?: string[];
    pattern?: string; // Wildcard pattern for collection templates (e.g., "/faqs/**")
    isTemplate?: boolean; // True if this is a collection template page
}

export interface ModuleUsageAnalysis {
    moduleUsageMap: Map<string, Set<string>>;
    pageModuleMap: Map<string, Set<string>>;
    usageCounts: Map<string, number>;
    sharedModules: string[];
    uniqueModules: Map<string, string>;
    totalPages: number;
    totalModules: number;
    pageMetadata?: Map<string, PageMetadata>;
    missingPages?: string[];
}

export interface ModuleRegistry {
    getModuleSource(moduleName: string): string | null;
}

export interface BundleDecision {
    globalModules: string[];
    pageSpecificModules: Map<string, string[]>;
    estimatedGlobalSize: number;
    estimatedPageSizes: Map<string, number>;
    missingModules?: string[];
    pageNames?: Map<string, string>;
}

export interface BuiltBundleInfo {
    content: string;
    modules: string[];
    size: number;
    hash: string;
    moduleHashes: Record<string, string>;
}

export interface BuiltPageBundle extends BuiltBundleInfo {
    pageId: string;
    pageName: string;
}

export interface BuiltBundles {
    vendor: BuiltBundleInfo | null;
    global: BuiltBundleInfo;
    styles: BuiltBundleInfo | null; // DEPRECATED: Always null, CSS is inlined into global.js
    pages: Map<string, BuiltPageBundle>;
    modules: Map<string, BuiltBundleInfo>; // Individual module files for emergency fallback
}

export interface BundleManifest {
    version: string;
    timestamp: string;
    siteId: string;
    bundleRoot?: string;
    manifestUrl?: string;
    assetBaseUrl?: string;
    bundleBaseUrl?: string;
    vendor?: {
        modules: string[];
        r2Key: string;
        hash: string;
        size: number;
        bundleSlug: string;
        moduleHashes: Record<string, string>;
        blobPath?: string;
        hostedUrl?: string;
        globals?: string[];
    };
    styles?: {
        r2Key: string;
        hash: string;
        size: number;
        bundleSlug: string;
        blobPath?: string;
        hostedUrl?: string;
    }; // DEPRECATED: Always undefined, CSS is inlined into global.js
    global: {
        modules: string[];
        r2Key: string;
        hash: string;
        size: number;
        bundleSlug: string;
        moduleHashes: Record<string, string>;
        blobPath?: string;
        hostedUrl?: string;
    };
    pages: Record<
        string,
        {
            pageName: string;
            bundleSlug: string;
            modules: string[];
            r2Key: string;
            hash: string;
            size: number;
            moduleHashes: Record<string, string>;
            blobPath?: string;
            hostedUrl?: string;
            primaryPath?: string;
            paths?: string[];
            pattern?: string; // Wildcard pattern for collection templates (e.g., "/faqs/**")
            isTemplate?: boolean; // True if this is a collection template
        }
    >;
    modules?: Record<
        string,
        {
            modules: string[];
            r2Key: string;
            hash: string;
            size: number;
            bundleSlug: string;
            moduleHashes: Record<string, string>;
            blobPath?: string;
            hostedUrl?: string;
        }
    >; // Individual module files for emergency fallback
    previousVersion?: string;
}

export interface ScriptInjectionPlan {
    manifestUrl: string;
    bundleBaseUrl?: string;
    pageId: string;
    pageName?: string;
    bundleSlug?: string;
    loaderScript?: {
        url: string;
        id: string;
        defer: boolean;
    };
    htmlSnippet: string;
}

export interface ChangeDetectionResult {
    changedModules: string[];
    affectedGlobal: boolean;
    affectedPages: Set<string>;
    requiresFullRebuild: boolean;
    newlyGlobalModules: string[];
    newlyPageSpecificModules: string[];
    removedModules: string[];
}
