import { getBundledModuleSource } from './bundle-registry.ts';
import type {
    BundleDecision,
    BundleManifest,
    BuiltBundles,
    ChangeDetectionResult,
    ModuleRegistry,
    ModuleUsageAnalysis,
} from './types/bundle-types.ts';

const defaultRegistry: ModuleRegistry = {
    getModuleSource: getBundledModuleSource,
};

export function decideBundleSplit(
    analysis: ModuleUsageAnalysis,
    registry: ModuleRegistry = defaultRegistry
): BundleDecision {
    const globalModules = [...analysis.sharedModules].sort();
    const globalSet = new Set(globalModules);
    const pageSpecificModules = new Map<string, string[]>();
    const estimatedPageSizes = new Map<string, number>();
    const missingModules = new Set<string>();
    const pageNames = new Map<string, string>();

    const pageMetadata = analysis.pageMetadata ?? new Map();

    for (const [pageId, modules] of analysis.pageModuleMap.entries()) {
        const modulesArray = Array.from(modules);
        const uniqueModules = modulesArray.filter((moduleName) => !globalSet.has(moduleName));

        if (uniqueModules.length) {
            pageSpecificModules.set(pageId, uniqueModules.sort());
        } else if (!pageSpecificModules.has(pageId)) {
            pageSpecificModules.set(pageId, []);
        }

        const pageName = pageMetadata.get(pageId)?.name ?? pageId;
        pageNames.set(pageId, pageName);

        const estimatedSize = uniqueModules.reduce((acc, moduleName) => {
            return acc + estimateModuleSize(moduleName, registry, missingModules);
        }, 0);

        estimatedPageSizes.set(pageId, estimatedSize);
    }

    const estimatedGlobalSize = globalModules.reduce(
        (acc, moduleName) => acc + estimateModuleSize(moduleName, registry, missingModules),
        0
    );

    return {
        globalModules,
        pageSpecificModules,
        estimatedGlobalSize,
        estimatedPageSizes,
        missingModules: missingModules.size ? Array.from(missingModules) : undefined,
        pageNames,
    };
}

function estimateModuleSize(
    moduleName: string,
    registry: ModuleRegistry,
    missingModules: Set<string>
): number {
    const source = registry.getModuleSource(moduleName);
    if (!source) {
        missingModules.add(moduleName);
        return 0;
    }

    return getStringSize(source);
}

function getStringSize(content: string): number {
    if (typeof Blob !== 'undefined') {
        return new Blob([content]).size;
    }

    if (typeof Buffer !== 'undefined') {
        return Buffer.byteLength(content, 'utf8');
    }

    return content.length;
}

export function collectModuleHashesFromBundles(bundles: BuiltBundles): Map<string, string> {
    const map = new Map<string, string>();

    if (bundles.vendor) {
        for (const [moduleName, hash] of Object.entries(bundles.vendor.moduleHashes ?? {})) {
            map.set(moduleName, hash);
        }
    }

    for (const [moduleName, hash] of Object.entries(bundles.global.moduleHashes)) {
        map.set(moduleName, hash);
    }

    for (const bundle of bundles.pages.values()) {
        for (const [moduleName, hash] of Object.entries(bundle.moduleHashes)) {
            map.set(moduleName, hash);
        }
    }

    return map;
}

export function collectModuleHashesFromManifest(manifest: BundleManifest): Map<string, string> {
    const map = new Map<string, string>();

    if (manifest.vendor?.moduleHashes) {
        for (const [moduleName, hash] of Object.entries(manifest.vendor.moduleHashes)) {
            map.set(moduleName, hash);
        }
    }

    for (const [moduleName, hash] of Object.entries(manifest.global.moduleHashes ?? {})) {
        map.set(moduleName, hash);
    }

    for (const entry of Object.values(manifest.pages)) {
        for (const [moduleName, hash] of Object.entries(entry.moduleHashes ?? {})) {
            map.set(moduleName, hash);
        }
    }

    return map;
}

export function detectChanges(
    analysis: ModuleUsageAnalysis,
    previousManifest: BundleManifest | null | undefined,
    currentBundles: BuiltBundles
): ChangeDetectionResult {
    const currentModuleHashes = collectModuleHashesFromBundles(currentBundles);
    const currentGlobalModules = new Set(analysis.sharedModules);
    const allCurrentPages = new Set<string>(analysis.pageModuleMap.keys());

    if (!previousManifest) {
        const changedModules = Array.from(currentModuleHashes.keys()).sort();
        const affectedPages = new Set<string>(allCurrentPages);
        if (affectedPages.size === 0) {
            for (const pageId of currentBundles.pages.keys()) {
                affectedPages.add(pageId);
            }
        }
        return {
            changedModules,
            affectedGlobal: currentGlobalModules.size > 0,
            affectedPages,
            requiresFullRebuild: true,
            newlyGlobalModules: Array.from(currentGlobalModules).sort(),
            newlyPageSpecificModules: [],
            removedModules: [],
        };
    }

    const previousModuleHashes = collectModuleHashesFromManifest(previousManifest);
    const previousGlobalModules = new Set(previousManifest.global.modules);
    const changedModules = new Set<string>();
    const affectedPages = new Set<string>();
    const newlyGlobalModules: string[] = [];
    const newlyPageSpecificModules: string[] = [];
    const removedModules: string[] = [];
    let affectedGlobal = false;
    let requiresFullRebuild = false;

    const markAllPagesAffected = () => {
        requiresFullRebuild = true;
        for (const pageId of allCurrentPages) {
            affectedPages.add(pageId);
        }
        if (allCurrentPages.size === 0) {
            for (const pageId of previousManifest.pages ? Object.keys(previousManifest.pages) : []) {
                affectedPages.add(pageId);
            }
        }
    };

    for (const [moduleName, hash] of currentModuleHashes.entries()) {
        const previousHash = previousModuleHashes.get(moduleName);
        const isGlobalNow = currentGlobalModules.has(moduleName);
        const wasGlobal = previousGlobalModules.has(moduleName);

        const hashChanged = previousHash === undefined || previousHash !== hash;

        if (hashChanged) {
            changedModules.add(moduleName);
        }

        if (isGlobalNow && !wasGlobal) {
            newlyGlobalModules.push(moduleName);
            changedModules.add(moduleName);
            affectedGlobal = true;
            markAllPagesAffected();
        } else if (!isGlobalNow && wasGlobal) {
            newlyPageSpecificModules.push(moduleName);
            changedModules.add(moduleName);
            affectedGlobal = true;
            markAllPagesAffected();
        }

        if (hashChanged && isGlobalNow) {
            affectedGlobal = true;
            markAllPagesAffected();
        }

        const currentPages = analysis.moduleUsageMap.get(moduleName);
        currentPages?.forEach((pageId) => affectedPages.add(pageId));

        const previousPages = findPagesForModule(previousManifest, moduleName);
        previousPages.forEach((pageId) => affectedPages.add(pageId));

        if (!isGlobalNow && wasGlobal) {
            markAllPagesAffected();
        }
    }

    for (const [moduleName] of previousModuleHashes.entries()) {
        if (!currentModuleHashes.has(moduleName)) {
            removedModules.push(moduleName);
            changedModules.add(moduleName);
            const wasGlobal = previousGlobalModules.has(moduleName);
            if (wasGlobal) {
                affectedGlobal = true;
                markAllPagesAffected();
            }

            const previousPages = findPagesForModule(previousManifest, moduleName);
            previousPages.forEach((pageId) => affectedPages.add(pageId));
        }
    }

    const changedArray = Array.from(changedModules).sort();

    return {
        changedModules: changedArray,
        affectedGlobal,
        affectedPages,
        requiresFullRebuild,
        newlyGlobalModules: newlyGlobalModules.sort(),
        newlyPageSpecificModules: newlyPageSpecificModules.sort(),
        removedModules: removedModules.sort(),
    };
}

function findPagesForModule(manifest: BundleManifest, moduleName: string): Set<string> {
    const pages = new Set<string>();

    for (const [pageId, entry] of Object.entries(manifest.pages)) {
        if (entry.modules.includes(moduleName)) {
            pages.add(pageId);
        }
    }

    return pages;
}
