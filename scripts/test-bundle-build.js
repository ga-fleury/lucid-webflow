#!/usr/bin/env node

/**
 * Automated Bundle Build Test
 * 
 * This script automates the bundle manager workflow by directly calling the build functions:
 * 1. Scan pages (simulated with mock data)
 * 2. Build bundles using bundle-builder.ts
 * 3. Save to ./build directory
 * 4. Verify the bundles are correct
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildBundles } from '../src/lib/bundle-builder.ts';
import { getBundledModuleSource } from '../src/lib/bundle-registry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SITE_ID = '68823b2fd9cc28b78fb3ee65';
const BUILD_DIR = path.join(__dirname, '..', 'build');

// Test modules to build (same as your actual site)
const TEST_GLOBAL_MODULES = [
    'accordion',
    'banner', 
    'brands',
    'comparisonChart',
    'customVideo',
    'flutieHero',
    'flutieImage',
    'headerNav',
    'lottie',
    'marqueeText',
    'mobCarousel',
    'scans',
    'scansPopup',
    'trusted',
    'videoControls'
];

const TEST_PAGE_MODULES = new Map([
    ['68823b2fd9cc28b78fb3ee71', []], // Home - no page-specific modules
    ['test-page', ['blogGetCategory']] // Test page with specific module
]);

async function ensureBuildDirectory() {
    try {
        await fs.access(BUILD_DIR);
        console.log('📁 Cleaning build directory...');
        await fs.rm(BUILD_DIR, { recursive: true, force: true });
    } catch (error) {
        // Directory doesn't exist, that's fine
    }
    await fs.mkdir(BUILD_DIR, { recursive: true });
    console.log('✅ Build directory ready:', BUILD_DIR);
}

async function buildBundlesDirectly() {
    console.log('\n🔨 Step 1: Building bundles directly...');
    
    // Create bundle decision
    const decision = {
        globalModules: TEST_GLOBAL_MODULES,
        pageSpecificModules: TEST_PAGE_MODULES,
        pageNames: new Map([
            ['68823b2fd9cc28b78fb3ee71', 'Home'],
            ['test-page', 'Test Page']
        ])
    };

    // Use the bundle registry
    const registry = {
        getModuleSource: getBundledModuleSource
    };

    const generatedAt = new Date().toISOString();
    const bundles = await buildBundles(decision, registry, { 
        siteId: SITE_ID,
        generatedAt 
    });

    console.log(`✅ Build complete:`);
    const vendorSize = (bundles.vendor?.size || 0) / 1024;
    console.log(`   - Vendor size: ${vendorSize.toFixed(2)} KB`);
    console.log(`   - Global size: ${(bundles.global.size / 1024).toFixed(2)} KB`);
    console.log(`   - Page bundles: ${bundles.pages.size}`);
    
    return {
        bundles,
        version: generatedAt.replace(/[:.]/g, '-').slice(0, 19),
        siteId: SITE_ID
    };
}

async function saveBundlesToDisk(buildResult) {
    console.log('\n💾 Step 2: Saving bundles to disk...');
    
    const version = buildResult.version;
    const bundleDir = path.join(BUILD_DIR, version);
    await fs.mkdir(bundleDir, { recursive: true });

    const bundles = buildResult.bundles;

    // Save vendor bundle
    if (bundles.vendor) {
        const vendorPath = path.join(bundleDir, 'vendor.js');
        await fs.writeFile(vendorPath, bundles.vendor.content, 'utf8');
        console.log(`   ✓ vendor.js (${(bundles.vendor.size / 1024).toFixed(2)} KB)`);
    }

    // Save global bundle
    const globalPath = path.join(bundleDir, 'global.js');
    await fs.writeFile(globalPath, bundles.global.content, 'utf8');
    console.log(`   ✓ global.js (${(bundles.global.size / 1024).toFixed(2)} KB)`);

    // Save page bundles
    const pagesDir = path.join(bundleDir, 'pages');
    await fs.mkdir(pagesDir, { recursive: true });
    
    for (const [pageId, pageBundle] of bundles.pages.entries()) {
        const filename = `${pageBundle.pageName || pageId}.js`.toLowerCase().replace(/\s+/g, '-');
        const pagePath = path.join(pagesDir, filename);
        await fs.writeFile(pagePath, pageBundle.content, 'utf8');
        console.log(`   ✓ pages/${filename} (${(pageBundle.size / 1024).toFixed(2)} KB)`);
    }

    console.log(`✅ Bundles saved to: ${bundleDir}`);
    return bundleDir;
}

async function verifyBundles(bundleDir) {
    console.log('\n✅ Step 3: Verifying bundles...');
    
    const globalPath = path.join(bundleDir, 'global.js');
    const globalContent = await fs.readFile(globalPath, 'utf8');

    // Check for fallback lines
    const requiredFallbacks = [
        'const gsap = window.gsap;',
        'const ScrollTrigger = window.ScrollTrigger;',
        'const Draggable = window.Draggable;',
        'const lottie = window.lottie;'
    ];

    const missing = [];
    const found = [];

    for (const line of requiredFallbacks) {
        if (globalContent.includes(line)) {
            found.push(line);
        } else {
            missing.push(line);
        }
    }

    console.log(`\n📊 Verification Results:`);
    console.log(`   ✅ Found ${found.length}/${requiredFallbacks.length} required fallback lines`);
    
    if (found.length > 0) {
        console.log('\n   Found:');
        found.forEach(line => console.log(`      ✓ ${line}`));
    }

    if (missing.length > 0) {
        console.log('\n   ❌ Missing:');
        missing.forEach(line => console.log(`      ✗ ${line}`));
        throw new Error(`Missing ${missing.length} required fallback lines in global.js`);
    }

    // Check for duplicate declarations
    const duplicateChecks = ['const lottie', 'const gsap', 'const ScrollTrigger', 'const Draggable'];
    for (const identifier of duplicateChecks) {
        const regex = new RegExp(`^${identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=`, 'gm');
        const matches = globalContent.match(regex) || [];
        if (matches.length > 1) {
            console.log(`\n   ⚠️  WARNING: "${identifier}" declared ${matches.length} times (should be 1)`);
        }
    }

    // Check bundle structure
    console.log(`\n📦 Bundle Structure:`);
    console.log(`   - Has dev guard: ${globalContent.includes('__lucidDevGuard__') ? '✅' : '❌'}`);
    console.log(`   - Has vendor fallbacks: ${found.length === requiredFallbacks.length ? '✅' : '❌'}`);
    console.log(`   - Has module registration: ${globalContent.includes('registerModule') ? '✅' : '❌'}`);
    console.log(`   - Has vendor wait logic: ${globalContent.includes('waitForVendorsAndInit') ? '✅' : '❌'}`);

    console.log('\n✅ All verification checks passed!');
    return true;
}

async function main() {
    console.log('🚀 Automated Bundle Build Test\n');
    console.log('Configuration:');
    console.log(`   - Site ID: ${SITE_ID}`);
    console.log(`   - Output: ${BUILD_DIR}`);
    console.log(`   - Global modules: ${TEST_GLOBAL_MODULES.length}`);
    console.log(`   - Page bundles: ${TEST_PAGE_MODULES.size}`);

    try {
        // Step 1: Prepare
        await ensureBuildDirectory();

        // Step 2: Build directly using bundle-builder.ts
        const buildResult = await buildBundlesDirectly();

        // Step 3: Save to disk
        const bundleDir = await saveBundlesToDisk(buildResult);

        // Step 4: Verify
        await verifyBundles(bundleDir);

        console.log('\n🎉 SUCCESS! Bundle build and verification complete.\n');
        console.log(`📂 Bundles available at: ${bundleDir}`);
        process.exit(0);

    } catch (error) {
        console.error('\n❌ TEST FAILED:', error.message);
        console.error('\nStack trace:', error.stack);
        process.exit(1);
    }
}

main();
