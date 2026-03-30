#!/usr/bin/env node

/**
 * Module Compilation Script
 * Compiles TypeScript modules to JavaScript and creates bundled versions using Rollup
 * Creates both regular ES6 modules and IIFE bundles for Webflow injection
 * Also processes CSS files from the styles directory
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { rollup } from 'rollup';
import esbuild from 'rollup-plugin-esbuild';
import terser from '@rollup/plugin-terser';
import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import virtual from '@rollup/plugin-virtual';
import postcss from 'postcss';
import cssnano from 'cssnano';
import * as sass from 'sass';
import alias from '@rollup/plugin-alias';

const FORCED_VENDOR_EXTERNALS = [
    'gsap',
    'gsap/ScrollTrigger',
    'gsap/Draggable',
    'lottie-web',
    'lottie-web/build/player/lottie_svg',
];

const FORCED_VENDOR_GLOBALS = {
    gsap: 'gsap',
    'gsap/ScrollTrigger': 'ScrollTrigger',
    'gsap/Draggable': 'Draggable',
    'lottie-web': 'lottie',
    'lottie-web/build/player/lottie_svg': 'lottie',
};

const isForcedVendor = (id) => FORCED_VENDOR_EXTERNALS.includes(id);

function extractForcedVendorsFromSource(source) {
    const vendors = new Set();
    for (const specifier of FORCED_VENDOR_EXTERNALS) {
        if (source.includes(`'${specifier}'`) || source.includes(`"${specifier}"`)) {
            vendors.add(specifier);
        }
    }
    return Array.from(vendors);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODULES_DIR = path.join(__dirname, '..', 'src', 'modules');
const FRAMEWORK_DIR = path.join(__dirname, '..', 'src', 'framework');
const STYLES_DIR = path.join(__dirname, '..', 'src', 'styles');
const OUTPUT_DIR = path.join(__dirname, '..', 'src', 'modules-compiled');
const SRC_DIR = path.join(__dirname, '..', 'src');

const ALIAS_ENTRIES = [
    { find: '@', replacement: SRC_DIR },
    { find: '~', replacement: SRC_DIR },
    { find: '@utils', replacement: path.join(SRC_DIR, 'utils') },
    { find: '@lib', replacement: path.join(SRC_DIR, 'lib') },
];

async function ensureOutputDirectory() {
    try {
        await fs.access(OUTPUT_DIR);
    } catch (error) {
        console.log('Creating modules-compiled directory...');
        await fs.mkdir(OUTPUT_DIR, { recursive: true });
    }
}

async function getModuleFiles() {
    try {
        const allFiles = [];

        // Get files from modules directory
        try {
            const moduleFiles = await fs.readdir(MODULES_DIR);
            const filtered = moduleFiles.filter(file => file.endsWith('.ts') || file.endsWith('.js'));
            allFiles.push(...filtered.map(file => ({
                file,
                dir: MODULES_DIR,
                path: path.join(MODULES_DIR, file)
            })));
        } catch (error) {
            console.warn('Modules directory not found or inaccessible:', error.message);
        }

        // Get files from framework directory if exists
        try {
            const frameworkFiles = await fs.readdir(FRAMEWORK_DIR);
            const filtered = frameworkFiles.filter(file => file.endsWith('.ts') || file.endsWith('.js'));
            allFiles.push(...filtered.map(file => ({
                file,
                dir: FRAMEWORK_DIR,
                path: path.join(FRAMEWORK_DIR, file)
            })));
        } catch (error) {
            // Framework directory is optional
        }

        return allFiles;
    } catch (error) {
        console.error('Error reading directories:', error.message);
        throw error;
    }
}

async function getCSSFiles() {
    try {
        const cssFiles = [];

        // Get CSS and SCSS files from styles directory
        try {
            const styleFiles = await fs.readdir(STYLES_DIR);
            const filtered = styleFiles.filter(file =>
                file.endsWith('.css') || file.endsWith('.scss') || file.endsWith('.sass')
            );
            cssFiles.push(...filtered.map(file => ({
                file,
                dir: STYLES_DIR,
                path: path.join(STYLES_DIR, file),
                isScss: file.endsWith('.scss') || file.endsWith('.sass')
            })));
        } catch (error) {
            console.log('No styles directory found, skipping CSS compilation');
        }

        return cssFiles;
    } catch (error) {
        console.error('Error reading styles directory:', error.message);
        return [];
    }
}

async function compileCSSFile(fileInfo) {
    const { file: filename, path: filePath, isScss } = fileInfo;
    // Remove any extension to get base name
    const baseName = path.basename(filename).replace(/\.(css|scss|sass)$/, '');
    const outputPath = path.join(OUTPUT_DIR, `${baseName}.css`);
    const bundlePath = path.join(OUTPUT_DIR, `${baseName}.bundle.css`);

    try {
        console.log(`Processing ${isScss ? 'SCSS' : 'CSS'}: ${filename}...`);

        let cssContent;

        if (isScss) {
            // Compile SCSS to CSS
            const result = sass.compile(filePath, {
                style: 'expanded' // For development version
            });
            cssContent = result.css;

            // Write the expanded version for development
            await fs.writeFile(outputPath, cssContent, 'utf8');

            // Now minify for bundle using sass directly
            const minifiedResult = sass.compile(filePath, {
                style: 'compressed'
            });

            // Write the minified CSS directly as the bundle
            await fs.writeFile(bundlePath, minifiedResult.css, 'utf8');
        } else {
            // Process regular CSS files without Rollup to silence empty chunk warnings
            const content = await fs.readFile(filePath, 'utf8');
            await fs.writeFile(outputPath, content, 'utf8');

            const result = await postcss([cssnano()]).process(content, {
                from: filePath,
                to: bundlePath
            });

            await fs.writeFile(bundlePath, result.css, 'utf8');
        }

        console.log(`✓ Processed ${isScss ? 'SCSS' : 'CSS'}: ${filename} -> ${baseName}.css & ${baseName}.bundle.css`);
        return { success: true, file: filename, baseName, cssContent };
    } catch (error) {
        console.error(`✗ Failed to process ${isScss ? 'SCSS' : 'CSS'} ${filename}:`, error.message);
        return { success: false, file: filename, error: error.message };
    }
}

/**
 * Create a single concatenated global styles bundle from all SCSS files
 */
async function createGlobalStylesBundle() {
    try {
        console.log('\n📦 Creating global styles bundle...');
        
        const styleFiles = await fs.readdir(STYLES_DIR);
        const scssFiles = styleFiles.filter(file => file.endsWith('.scss') || file.endsWith('.sass'));
        
        if (scssFiles.length === 0) {
            console.log('No SCSS files found, skipping global styles bundle');
            return null;
        }

        let concatenatedCSS = '';
        let concatenatedMinified = '';

        // Compile each SCSS file and concatenate
        for (const file of scssFiles) {
            const filePath = path.join(STYLES_DIR, file);
            const baseName = path.basename(file).replace(/\.(scss|sass)$/, '');
            
            // Compile expanded version
            const expandedResult = sass.compile(filePath, {
                style: 'expanded'
            });
            
            // Compile minified version
            const minifiedResult = sass.compile(filePath, {
                style: 'compressed'
            });
            
            // Add module comment for debugging
            concatenatedCSS += `\n/* Module: ${baseName} */\n${expandedResult.css}\n`;
            concatenatedMinified += `/* ${baseName} */${minifiedResult.css}`;
        }

        // Write global styles bundle (expanded for development)
        const globalStylesPath = path.join(OUTPUT_DIR, 'styles.css');
        await fs.writeFile(globalStylesPath, concatenatedCSS.trim(), 'utf8');

        // Write minified global styles bundle
        const globalStylesBundlePath = path.join(OUTPUT_DIR, 'styles.bundle.css');
        await fs.writeFile(globalStylesBundlePath, concatenatedMinified.trim(), 'utf8');

        const stats = await fs.stat(globalStylesBundlePath);
        const sizeKB = (stats.size / 1024).toFixed(2);

        console.log(`✅ Created global styles bundle: styles.bundle.css (${sizeKB} KB)`);
        console.log(`   - Included ${scssFiles.length} SCSS file(s)`);
        
        return {
            success: true,
            files: scssFiles,
            size: stats.size,
            path: globalStylesBundlePath
        };
    } catch (error) {
        console.error('✗ Failed to create global styles bundle:', error.message);
        return { success: false, error: error.message };
    }
}

const ESBUILD_INCLUDE_PATTERNS = [
    'src/modules/**/*.{ts,tsx,js}',
    'src/framework/**/*.{ts,tsx,js}',
    'src/utils/**/*.{ts,tsx,js}'
];

function createEsbuildPlugin() {
    return esbuild({
        include: ESBUILD_INCLUDE_PATTERNS,
        target: 'es2020',
        loaders: {
            '.ts': 'ts',
            '.tsx': 'tsx'
        },
        tsconfig: path.join(__dirname, '..', 'tsconfig.json'),
        legalComments: 'none'
    });
}

function createAliasPlugin() {
    return alias({
        entries: ALIAS_ENTRIES
    });
}

function handleRollupWarning(warning, defaultHandler) {
    const suppressedCodes = new Set(['EMPTY_CHUNK', 'FILE_NAME_CONFLICT', 'UNUSED_EXTERNAL_IMPORT', 'THIS_IS_UNDEFINED', 'MISSING_EXPORT', 'NAMESPACE_CONFLICT']);

    if (suppressedCodes.has(warning.code)) {
        if (warning.code === 'UNUSED_EXTERNAL_IMPORT' && (warning.source?.includes('node_modules/gsap') || warning.message.includes('node_modules/gsap'))) {
            return;
        }

        if (warning.code === 'EMPTY_CHUNK' && warning.message.includes('_virtual_virtual-entry')) {
            return;
        }

        if (warning.code === 'FILE_NAME_CONFLICT' && warning.message.includes('.bundle.css')) {
            return;
        }
    }

    // Suppress lottie-web 'this' keyword warnings
    if (warning.code === 'THIS_IS_UNDEFINED' && warning.id?.includes('lottie-web')) {
        return;
    }

    // Suppress false positive "loadAnimation is not exported" from lottie-web
    if (warning.code === 'MISSING_EXPORT' && (warning.id?.includes('lottie-web') || warning.message?.includes('lottie-web'))) {
        return;
    }

    // Also catch by message content for lottie-web warnings
    if (warning.message?.includes('lottie-web') && (warning.message?.includes('is not exported') || warning.message?.includes('loadAnimation'))) {
        return;
    }

    // Suppress GSAP ambiguous namespace warnings
    if (warning.message?.includes('Ambiguous external namespace') && warning.message?.includes('gsap')) {
        return;
    }

    // Suppress unused default imports (non-critical)
    if (warning.message?.includes('is imported from external module') && warning.message?.includes('but never used')) {
        return;
    }

    defaultHandler(warning);
}

async function compileSingleModule(fileInfo) {
    const { file: filename, path: filePath } = fileInfo;
    const baseName = path.basename(filename, path.extname(filename));
    const outputPath = path.join(OUTPUT_DIR, `${baseName}.js`);

    // Special handling for lucid-core.js (it's a global script, not a module)
    if (baseName === 'lucid-core' || baseName === 'lucid-loader' || baseName === 'utm-accessmapper') {
        console.log(`Processing ${filename} (global script)...`);
        const content = await fs.readFile(filePath, 'utf8');
        await fs.writeFile(outputPath, content, 'utf8');
        
        // Copy to public folder for production builds
        const publicPath = path.join(__dirname, '..', 'public', `${baseName}.js`);
        await fs.writeFile(publicPath, content, 'utf8');
        
        console.log(`✓ Processed ${filename} -> ${baseName}.js`);
        return { success: true, file: filename, baseName, isGlobalScript: true };
    }

    try {
        console.log(`Compiling ${filename}...`);

        // Build the module as a regular ES6 module
        const bundle = await rollup({
            input: filePath,
            plugins: [
                createAliasPlugin(),
                resolve({
                    browser: true,
                    preferBuiltins: false
                }),
                commonjs(),
                createEsbuildPlugin(),
                terser({
                    compress: {
                        drop_console: false,      // Keep console logs for debugging
                        keep_fnames: true,         // Preserve function names for stack traces
                        keep_classnames: true,     // Preserve class names for instanceof checks
                        pure_getters: false,       // Don't assume getters are pure
                        unsafe: false              // No unsafe optimizations
                    },
                    mangle: false,                // Disable variable name mangling completely
                    format: {
                        comments: false,
                        semicolons: true,
                    }
                })
            ],
            onwarn: handleRollupWarning,
            external: (id) => {
                if (isForcedVendor(id)) return true;
                if (baseName === 'LucidModule') return false;
                return id.startsWith('./') || id.startsWith('../') || id.includes('LucidModule');
            } // LucidModule has no externals; others keep relative imports external
        });

        // Generate ES6 module output
        await bundle.write({
            file: outputPath,
            format: 'es',
            exports: 'default'
        });

        await bundle.close();
        console.log(`✓ Compiled ${filename} -> ${baseName}.js`);

        return { success: true, file: filename, baseName };
    } catch (error) {
        console.error(`✗ Failed to compile ${filename}:`, error.message);
        return { success: false, file: filename, error: error.message };
    }
}

async function createBundledModule(fileInfo, lucidModuleSource) {
    const { file: filename, path: filePath } = fileInfo;
    const baseName = path.basename(filename, path.extname(filename));
    const bundlePath = path.join(OUTPUT_DIR, `${baseName}.bundle.js`);
    const cssPath = path.join(OUTPUT_DIR, `${baseName}.bundle.css`);
    const rawCss = await fs.readFile(cssPath, 'utf8').catch(() => null);
    const inlineCss = rawCss
        ? rawCss
              .replace(/\\/g, '\\\\')
              .replace(/`/g, '\\`')
              .replace(/\$\{/g, '\\${')
        : null;

    // Skip creating bundles for LucidModule itself and framework files
    if (baseName === 'LucidModule' || baseName === 'lucid-core' || baseName === 'lucid-loader' || baseName === 'moduleLoader' || baseName === 'lucid-dev-mode-v2' || baseName === 'utm-accessmapper') {
        return null;
    }

    try {
        console.log(`Creating bundle for ${filename}...`);

        // Check if module needs LucidModule
        const moduleSource = await fs.readFile(filePath, 'utf8');
        const needsLucidModule = moduleSource.includes('extends LucidModule') ||
                                moduleSource.includes('import LucidModule');

        const plugins = [
            createAliasPlugin(),
            resolve({
                browser: true,
                preferBuiltins: false
            }),
            commonjs(),
            createEsbuildPlugin(),
            terser({
                compress: {
                    drop_console: false,      // Keep console logs for debugging
                    keep_fnames: true,         // Preserve function names for stack traces
                    keep_classnames: true,     // Preserve class names for instanceof checks
                    pure_getters: false,       // Don't assume getters are pure
                    unsafe: false              // No unsafe optimizations
                },
                mangle: false,                // Disable variable name mangling completely
                format: {
                    comments: false,
                    semicolons: true,
                }
            })
        ];

        // If module needs LucidModule, provide it as a virtual module
        if (needsLucidModule && lucidModuleSource) {
            // Transform LucidModule to non-exported version for bundling
            const virtualLucid = lucidModuleSource
                .replace('export default class LucidModule', 'class LucidModule')
                .replace(/export\s+default\s+/, '');

            plugins.unshift(virtual({
                './LucidModule': virtualLucid,
                '../modules/LucidModule': virtualLucid,
                './LucidModule.js': virtualLucid,
                'LucidModule': virtualLucid
            }));
        }

        // Build the bundle
        const bundle = await rollup({
            input: filePath,
            plugins,
            onwarn: handleRollupWarning,
            external: (id) => isForcedVendor(id)
        });

        // Generate IIFE output with minimal footer
        const writeResult = await bundle.write({
            file: bundlePath,
            format: 'iife',
            name: baseName,
            exports: 'default',
            globals: FORCED_VENDOR_GLOBALS,
            footer: `
// Register with Lucid Framework if available
if (typeof window !== 'undefined' && window.Lucid && window.Lucid.registerModule) {
    window.Lucid.registerModule('${baseName}', ${baseName});
}

// Auto-initialize if data-module attribute matches
if (typeof document !== 'undefined') {
    function initModule() {
        // Check if CSS file exists and load it
        ${inlineCss ? `
        const styleId = 'lucid-style-${baseName}';
        if (!document.getElementById(styleId)) {
            const styleEl = document.createElement('style');
            styleEl.id = styleId;
            styleEl.setAttribute('data-module-style', '${baseName}');
            styleEl.textContent = \`${inlineCss}\`;
            document.head.appendChild(styleEl);
        }
        ` : ''}

        // Find all elements with data-module attribute
        const elements = document.querySelectorAll('[data-module]');
        elements.forEach(element => {
            const moduleNames = element.getAttribute('data-module').split(' ');
            // Check for exact match (case-sensitive) OR lowercase match
            // This supports both data-module="comparisonChart" and data-module="comparisonchart"
            if (moduleNames.some(name => name === '${baseName}' || name.toLowerCase() === '${baseName.toLowerCase()}')) {
                if (typeof ${baseName} !== 'undefined' && !element.hasAttribute('data-module-initialized')) {
                    // Parse data-options-* attributes into an options object if they exist
                    const options = {};
                    const hasOptions = Array.from(element.attributes).some(attr =>
                        attr.name.startsWith('data-options-')
                    );

                    if (hasOptions) {
                        Array.from(element.attributes).forEach(attr => {
                            if (attr.name.startsWith('data-options-')) {
                                // Remove 'data-options-' prefix and convert to camelCase
                                const optionName = attr.name.replace('data-options-', '');
                                options[optionName] = attr.value;
                            }
                        });
                    }

                    new ${baseName}(element, options);
                    element.setAttribute('data-module-initialized', 'true');
                }
            }
        });
    }

    // Wait for both DOM ready AND vendor dependencies before initializing
    function waitForVendorsAndInit() {
        // Check if vendors are ready
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            initModule();
        } else {
            // Wait for vendor ready event
            window.addEventListener('lucid:vendors-ready', function onVendorsReady() {
                window.removeEventListener('lucid:vendors-ready', onVendorsReady);
                initModule();
            }, { once: true });
        }
    }

    // Call initialization when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', waitForVendorsAndInit);
    } else {
        // DOM is already ready
        waitForVendorsAndInit();
    }
}`
        });

        const usedExternalSpecifiers = new Set();
        for (const chunk of writeResult.output) {
            if (chunk.type === 'chunk' && Array.isArray(chunk.imports)) {
                chunk.imports.forEach((id) => {
                    if (isForcedVendor(id)) {
                        usedExternalSpecifiers.add(id);
                    }
                });
            }
        }

        if (usedExternalSpecifiers.size > 0) {
            const comment = `/* lucid:externals=${Array.from(usedExternalSpecifiers).join(',')} */\n`;
            let bundleContent = await fs.readFile(bundlePath, 'utf8');
            
            // Add externals comment if not present
            if (!bundleContent.startsWith('/* lucid:externals=')) {
                bundleContent = `${comment}${bundleContent}`;
            }
            
            // Wrap the bundle in a vendor-ready check to ensure vendors are available
            // when the IIFE captures global variables
            // The IIFE expects lottie, gsap, ScrollTrigger, Draggable to be in scope
            // Note: ScrollTrigger and Draggable are exposed as objects { ScrollTrigger: ..., Draggable: ... }
            // so we pass the entire object, not just the class
            const wrappedContent = `(function() {
    // Declare vendor variables in outer scope
    var lottie, gsap, ScrollTrigger, Draggable;
    
    function executeModule() {
        // Assign vendor globals from window right before IIFE executes
        // Pass the objects as-is since the bundle expects them in their window format
        lottie = window.lottie;
        gsap = window.gsap;
        ScrollTrigger = window.ScrollTrigger;
        Draggable = window.Draggable;
        
        ${bundleContent}
    }
    
    function waitForVendorsAndExecute() {
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            executeModule();
        } else {
            window.addEventListener('lucid:vendors-ready', function onVendorsReady() {
                window.removeEventListener('lucid:vendors-ready', onVendorsReady);
                executeModule();
            }, { once: true });
        }
    }
    
    waitForVendorsAndExecute();
})();`;

            await fs.writeFile(bundlePath, wrappedContent, 'utf8');
        }

        await bundle.close();
        console.log(`✓ Created bundle: ${baseName}.bundle.js`);

        return { success: true, file: filename, bundle: `${baseName}.bundle.js` };
    } catch (error) {
        console.error(`✗ Failed to create bundle for ${filename}:`, error.message);
        return { success: false, file: filename, error: error.message };
    }
}

async function compileModules() {
    console.log('🔧 Starting module compilation with Rollup...\n');

    try {
        // Ensure output directory exists
        await ensureOutputDirectory();

        // Get all module files
        const moduleFiles = await getModuleFiles();
        console.log(`Found ${moduleFiles.length} module files to process`);

        // Get all CSS/SCSS files
        const cssFiles = await getCSSFiles();
        console.log(`Found ${cssFiles.length} CSS/SCSS files to process\n`);

        // First, compile all modules to get LucidModule compiled
        let lucidModuleCompiledSource = null;

        const results = [];
        const bundleResults = [];
        const cssResults = [];

        // First pass: compile all CSS/SCSS files
        if (cssFiles.length > 0) {
            console.log('=== Processing CSS/SCSS files ===');
            for (const cssFile of cssFiles) {
                const result = await compileCSSFile(cssFile);
                cssResults.push(result);
            }
            
            // Create global concatenated styles bundle
            await createGlobalStylesBundle();
        }

        // Second pass: compile all modules to ES6 format
        console.log('\n=== Compiling modules ===');
        for (const fileInfo of moduleFiles) {
            const result = await compileSingleModule(fileInfo);
            results.push(result);

            // If this is LucidModule, read the compiled version for bundling
            if (result.success && result.baseName === 'LucidModule') {
                const compiledPath = path.join(OUTPUT_DIR, 'LucidModule.js');
                lucidModuleCompiledSource = await fs.readFile(compiledPath, 'utf8');
            }
        }

        // Third pass: create IIFE bundles for non-framework modules
        console.log('\n=== Creating bundles ===');
        for (const fileInfo of moduleFiles) {
            const bundleResult = await createBundledModule(fileInfo, lucidModuleCompiledSource);
            if (bundleResult) {
                bundleResults.push(bundleResult);
            }
        }

        // Summary
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        const bundlesCreated = bundleResults.filter(r => r && r.success).length;
        const cssProcessed = cssResults.filter(r => r.success).length;

        console.log(`\n📊 Compilation Summary:`);
        console.log(`✅ Modules compiled: ${successful}`);
        console.log(`📦 Bundles created: ${bundlesCreated}`);
        console.log(`🎨 CSS files processed: ${cssProcessed}`);
        console.log(`❌ Failed: ${failed}`);

        if (failed > 0) {
            console.log('\nFailed files:');
            results.filter(r => !r.success).forEach(r => {
                console.log(`  - ${r.file}: ${r.error}`);
            });
        }

        console.log(`\n🎉 Module compilation completed with Rollup!`);
        return failed === 0;

    } catch (error) {
        console.error('❌ Compilation failed:', error.message);
        throw error;
    }
}

// Always run compilation when script is executed
compileModules()
    .then(success => {
        process.exit(success ? 0 : 1);
    })
    .catch(error => {
        console.error('Fatal error:', error);
        process.exit(1);
    });

export { compileModules };
