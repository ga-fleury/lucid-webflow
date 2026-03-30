import test from 'node:test';
import assert from 'node:assert/strict';
import { decideBundleSplit, detectChanges } from '../bundle-decision-engine.ts';
import type { BundleManifest, BuiltBundles, BuiltPageBundle, ModuleUsageAnalysis } from '../types/bundle-types.ts';

function createAnalysis(): ModuleUsageAnalysis {
    const moduleUsageMap = new Map<string, Set<string>>([
        ['lottie', new Set(['pageA', 'pageB'])],
        ['banner', new Set(['pageA'])],
        ['accordion', new Set(['pageB'])],
    ]);

    const pageModuleMap = new Map<string, Set<string>>([
        ['pageA', new Set(['lottie', 'banner'])],
        ['pageB', new Set(['lottie', 'accordion'])],
    ]);

    const usageCounts = new Map<string, number>([
        ['lottie', 2],
        ['banner', 1],
        ['accordion', 1],
    ]);

    return {
        moduleUsageMap,
        pageModuleMap,
        usageCounts,
        sharedModules: ['lottie'],
        uniqueModules: new Map([
            ['banner', 'pageA'],
            ['accordion', 'pageB'],
        ]),
        totalPages: 2,
        totalModules: 3,
        pageMetadata: new Map([
            ['pageA', { id: 'pageA', name: 'Page A', slug: 'page-a', url: 'https://example.com/page-a', path: '/page-a' }],
            ['pageB', { id: 'pageB', name: 'Page B', slug: 'page-b', url: 'https://example.com/page-b', path: '/page-b' }],
        ]),
    };
}

test('decideBundleSplit identifies global and page-specific modules', () => {
    const analysis = createAnalysis();
    const decision = decideBundleSplit(analysis, {
        getModuleSource: (moduleName) => `// ${moduleName} source code`,
    });

    assert.deepEqual(decision.globalModules, ['lottie']);
    assert.equal(decision.estimatedGlobalSize > 0, true);

    const pageA = decision.pageSpecificModules.get('pageA') ?? [];
    const pageB = decision.pageSpecificModules.get('pageB') ?? [];

    assert.deepEqual(pageA, ['banner']);
    assert.deepEqual(pageB, ['accordion']);
    assert.equal(decision.estimatedPageSizes.get('pageA')! > 0, true);
    assert.equal(decision.estimatedPageSizes.get('pageB')! > 0, true);
});

test('detectChanges flags page-specific updates without triggering full rebuild', () => {
    const analysis = createAnalysis();

    const pages = new Map<string, BuiltPageBundle>();
    pages.set('pageA', {
        pageId: 'pageA',
        pageName: 'Page A',
        modules: ['banner'],
        size: 45,
        hash: 'banner-hash-new',
        content: '// banner bundle',
        moduleHashes: { banner: 'hash-banner-new' },
    });
    pages.set('pageB', {
        pageId: 'pageB',
        pageName: 'Page B',
        modules: ['accordion'],
        size: 44,
        hash: 'accordion-hash',
        content: '// accordion bundle',
        moduleHashes: { accordion: 'hash-accordion' },
    });

    const bundles: BuiltBundles = {
        vendor: null,
        global: {
            content: '// global bundle',
            modules: ['lottie'],
            size: 123,
            hash: 'global-hash-new',
            moduleHashes: { lottie: 'hash-lottie' },
        },
        pages,
    };

    const previousManifest: BundleManifest = {
        version: 'v1',
        timestamp: new Date().toISOString(),
        siteId: 'site',
        global: {
            modules: ['lottie'],
            r2Key: 'bundles/global-v1.js',
            hash: 'global-hash-old',
            size: 120,
            bundleSlug: 'global',
            moduleHashes: { lottie: 'hash-lottie' },
        },
        pages: {
            pageA: {
                pageName: 'Page A',
                bundleSlug: 'page-a',
                modules: ['banner'],
                r2Key: 'bundles/page-a-v1.js',
                hash: 'banner-hash-old',
                size: 40,
                moduleHashes: { banner: 'hash-banner-old' },
            },
            pageB: {
                pageName: 'Page B',
                bundleSlug: 'page-b',
                modules: ['accordion'],
                r2Key: 'bundles/page-b-v1.js',
                hash: 'accordion-hash',
                size: 40,
                moduleHashes: { accordion: 'hash-accordion' },
            },
        },
        previousVersion: undefined,
    };

    const changes = detectChanges(analysis, previousManifest, bundles);

    assert.deepEqual(changes.changedModules.sort(), ['banner']);
    assert.equal(changes.affectedGlobal, false);
    assert.equal(changes.requiresFullRebuild, false);
    assert.equal(changes.affectedPages.has('pageA'), true);
    assert.deepEqual(changes.removedModules, []);
});

test('detectChanges marks global bundle rebuild when shared module changes', () => {
    const analysis = createAnalysis();

    const pages = new Map<string, BuiltPageBundle>();
    pages.set('pageA', {
        pageId: 'pageA',
        pageName: 'Page A',
        modules: ['banner'],
        size: 45,
        hash: 'banner-hash',
        content: '// banner bundle',
        moduleHashes: { banner: 'hash-banner' },
    });
    pages.set('pageB', {
        pageId: 'pageB',
        pageName: 'Page B',
        modules: ['accordion'],
        size: 44,
        hash: 'accordion-hash',
        content: '// accordion bundle',
        moduleHashes: { accordion: 'hash-accordion' },
    });

    const bundles: BuiltBundles = {
        vendor: null,
        global: {
            content: '// global bundle updated',
            modules: ['lottie'],
            size: 130,
            hash: 'global-hash-new',
            moduleHashes: { lottie: 'hash-lottie-new' },
        },
        pages,
    };

    const previousManifest: BundleManifest = {
        version: 'v1',
        timestamp: new Date().toISOString(),
        siteId: 'site',
        global: {
            modules: ['lottie'],
            r2Key: 'bundles/global-v1.js',
            hash: 'global-hash-old',
            size: 120,
            bundleSlug: 'global',
            moduleHashes: { lottie: 'hash-lottie-old' },
        },
        pages: {
            pageA: {
                pageName: 'Page A',
                bundleSlug: 'page-a',
                modules: ['banner'],
                r2Key: 'bundles/page-a-v1.js',
                hash: 'banner-hash',
                size: 40,
                moduleHashes: { banner: 'hash-banner' },
            },
            pageB: {
                pageName: 'Page B',
                bundleSlug: 'page-b',
                modules: ['accordion'],
                r2Key: 'bundles/page-b-v1.js',
                hash: 'accordion-hash',
                size: 40,
                moduleHashes: { accordion: 'hash-accordion' },
            },
        },
        previousVersion: undefined,
    };

    const changes = detectChanges(analysis, previousManifest, bundles);

    assert.equal(changes.requiresFullRebuild, true);
    assert.equal(changes.affectedGlobal, true);
    assert.equal(changes.changedModules.includes('lottie'), true);
    assert.equal(changes.newlyGlobalModules.length, 0);
    assert.equal(changes.removedModules.length, 0);
    assert.equal(changes.affectedPages.has('pageA'), true);
    assert.equal(changes.affectedPages.has('pageB'), true);
});
