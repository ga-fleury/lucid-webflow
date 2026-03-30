#!/usr/bin/env node

/**
 * FAST Module Compilation for Development
 * Incrementally compiles only changed files using esbuild for maximum speed
 * Skips minification and unnecessary optimizations
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';
import * as sass from 'sass';
import chokidar from 'chokidar';
import chalk from 'chalk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODULES_DIR = path.join(__dirname, '..', 'src', 'modules');
const FRAMEWORK_DIR = path.join(__dirname, '..', 'src', 'framework');
const STYLES_DIR = path.join(__dirname, '..', 'src', 'styles');
const OUTPUT_DIR = path.join(__dirname, '..', 'src', 'modules-compiled');

function createVendorShimPlugin() {
    const shimContents = {
        'gsap': `
            const gsapInstance = window.gsap;
            export default gsapInstance;
        `,
        'gsap/ScrollTrigger': `
            const ScrollTriggerInstance = window.ScrollTrigger?.ScrollTrigger || window.ScrollTrigger;
            export { ScrollTriggerInstance as ScrollTrigger };
        `,
        'gsap/Draggable': `
            const DraggableInstance = window.Draggable?.Draggable || window.Draggable;
            export { DraggableInstance as Draggable };
        `,
        'lottie-web': `
            const lottieInstance = window.lottie;
            export default lottieInstance;
        `,
        'lottie-web/build/player/lottie_svg': `
            const lottieInstance = window.lottie;
            export default lottieInstance;
        `,
    };

    const vendorFilter = /^(gsap(?:\/.*)?|lottie-web(?:\/.*)?)$/;

    return {
        name: 'lucid-dev-vendor-shim',
        setup(build) {
            build.onResolve({ filter: vendorFilter }, (args) => {
                if (shimContents[args.path]) {
                    return { path: args.path, namespace: 'lucid-vendor-shim' };
                }
                return null;
            });

            build.onLoad({ filter: /.*/, namespace: 'lucid-vendor-shim' }, (args) => {
                const contents = shimContents[args.path];
                return {
                    contents,
                    loader: 'ts',
                };
            });
        },
    };
}

// Track last compilation times
const compilationCache = new Map();

async function ensureOutputDirectory() {
    try {
        await fs.access(OUTPUT_DIR);
    } catch {
        await fs.mkdir(OUTPUT_DIR, { recursive: true });
    }
}

/**
 * Check if file needs recompilation
 * Checks both .js and .bundle.js outputs
 */
async function needsCompilation(sourcePath, outputPath) {
    try {
        const baseName = path.basename(outputPath, '.js');
        const bundlePath = path.join(path.dirname(outputPath), `${baseName}.bundle.js`);
        
        const [sourceStat, outputStat, bundleStat] = await Promise.all([
            fs.stat(sourcePath),
            fs.stat(outputPath).catch(() => null),
            fs.stat(bundlePath).catch(() => null)
        ]);

        // If either output doesn't exist, needs compilation
        if (!outputStat) return true;
        
        // For modules that have bundles, check if bundle is missing or outdated
        const needsBundle = !baseName.includes('lucid-core') && 
                           !baseName.includes('lucid-dev-mode') && 
                           baseName !== 'LucidModule' && 
                           baseName !== 'moduleLoader';
        
        if (needsBundle && !bundleStat) return true;
        
        // Check if source is newer than outputs
        if (sourceStat.mtimeMs > outputStat.mtimeMs) return true;
        if (needsBundle && bundleStat && sourceStat.mtimeMs > bundleStat.mtimeMs) return true;
        
        return false;
    } catch {
        return true;
    }
}

/**
 * Fast compile single TypeScript/JavaScript module using esbuild
 */
async function compileModuleFast(filePath, filename) {
    const baseName = path.basename(filename, path.extname(filename));
    const outputPath = path.join(OUTPUT_DIR, `${baseName}.js`);
    const bundlePath = path.join(OUTPUT_DIR, `${baseName}.bundle.js`);

    // Skip if hasn't changed
    if (!await needsCompilation(filePath, outputPath)) {
        console.log(chalk.gray(`⏭️  Skipped (unchanged): ${baseName}`));
        return { success: true, file: filename, skipped: true };
    }

    const startTime = Date.now();

    try {
        // Check if it's a framework file (just copy)
        if (baseName === 'lucid-core' || baseName === 'lucid-dev-mode-v2' || baseName === 'lucid-loader') {
            const content = await fs.readFile(filePath, 'utf8');
            await fs.writeFile(outputPath, content, 'utf8');
            
            // Copy to public folder for production builds
            const publicPath = path.join(__dirname, '..', 'public', `${baseName}.js`);
            await fs.writeFile(publicPath, content, 'utf8');
            
            const duration = Date.now() - startTime;
            console.log(chalk.green(`✓ ${baseName}.js`) + chalk.gray(` (${duration}ms)`));
            return { success: true, file: filename, baseName, isGlobalScript: true };
        }

        const moduleSource = await fs.readFile(filePath, 'utf8');
        const needsLucidModule = moduleSource.includes('extends LucidModule') || 
                                moduleSource.includes('import LucidModule');
        const needsBundle = baseName !== 'LucidModule' && baseName !== 'moduleLoader';

        // Build ES6 module (fast, no minification)
        await build({
            entryPoints: [filePath],
            outfile: outputPath,
            bundle: false,
            format: 'esm',
            target: 'es2020',
            platform: 'browser',
            sourcemap: false,
            minify: false, // No minification for speed
            logLevel: 'silent',
        });

        // Build bundle if needed
        if (needsBundle) {
            // For dev, create a simpler bundle
            const bundleCode = [];
            
            // If needs LucidModule, inline a minimal version
            if (needsLucidModule) {
                const lucidModulePath = path.join(MODULES_DIR, 'LucidModule.ts');
                const lucidSource = await fs.readFile(lucidModulePath, 'utf8');
                
                await build({
                    entryPoints: [filePath],
                    outfile: bundlePath,
                    bundle: true,
                    format: 'iife',
                    globalName: `__${baseName}_temp`,
                    target: 'es2020',
                    platform: 'browser',
                    sourcemap: false,
                    minify: false, // No minification for speed
                    logLevel: 'silent',
                    plugins: [createVendorShimPlugin()],
                    banner: {
                        js: `/* DEV MODE - ${baseName} - Not minified */`
                    },
                    footer: {
                        js: `
// Expose default export as global
var ${baseName} = __${baseName}_temp.default || __${baseName}_temp;
${createBundleFooter(baseName)}`
                    }
                });
            } else {
                // No dependencies, simple bundle
                await build({
                    entryPoints: [filePath],
                    outfile: bundlePath,
                    bundle: true,
                    format: 'iife',
                    globalName: `__${baseName}_temp`,
                    target: 'es2020',
                    platform: 'browser',
                    sourcemap: false,
                    minify: false,
                    logLevel: 'silent',
                    plugins: [createVendorShimPlugin()],
                    banner: {
                        js: `/* DEV MODE - ${baseName} - Not minified */`
                    },
                    footer: {
                        js: `
// Expose default export as global
var ${baseName} = __${baseName}_temp.default || __${baseName}_temp;
${createBundleFooter(baseName)}`
                    }
                });
            }
        }

        const duration = Date.now() - startTime;
        compilationCache.set(filePath, Date.now());
        
        if (needsBundle) {
            console.log(chalk.green(`✓ ${baseName}.js + bundle`) + chalk.gray(` (${duration}ms)`));
        } else {
            console.log(chalk.green(`✓ ${baseName}.js`) + chalk.gray(` (${duration}ms)`));
        }

        return { success: true, file: filename, baseName, duration };
    } catch (error) {
        console.error(chalk.red(`✗ ${baseName}:`), error.message);
        return { success: false, file: filename, error: error.message };
    }
}

/**
 * Create bundle footer for auto-initialization
 */
function createBundleFooter(baseName) {
    return `
// Ensure vendor globals are available when modules execute
var gsap = window.gsap;
var ScrollTrigger = window.ScrollTrigger?.ScrollTrigger || window.ScrollTrigger;
var Draggable = window.Draggable?.Draggable || window.Draggable;
var lottie = window.lottie;

// Register with Lucid Framework if available
if (typeof window !== 'undefined' && window.Lucid && window.Lucid.registerModule) {
    window.Lucid.registerModule('${baseName}', ${baseName});
}

// Auto-initialize if data-module attribute matches
if (typeof document !== 'undefined') {
    function initModule() {
        // Check if CSS file exists and load it
        const cssFile = '${baseName}.bundle.css';

        // Check for dev_url parameter in the URL
        const urlParams = new URLSearchParams(window.location.search);
        const devUrl = urlParams.get('dev_url');

        let baseUrl;
        if (window.lucidModuleBaseUrl) {
            baseUrl = window.lucidModuleBaseUrl;
        } else if (devUrl) {
            if (!devUrl.endsWith('/modules/') && !devUrl.endsWith('/modules')) {
                baseUrl = devUrl + (devUrl.endsWith('/') ? 'modules/' : '/modules/');
            } else {
                baseUrl = devUrl.endsWith('/') ? devUrl : devUrl + '/';
            }
        } else if (window.location.hostname === 'localhost') {
            baseUrl = 'http://localhost:3000/modules/';
        } else {
            baseUrl = '/lucid/modules-compiled/';
        }

        const cssUrl = baseUrl + cssFile;

        // Only try to load CSS if we haven't loaded it before
        if (!document.querySelector(\`link[data-module-style="${baseName}"]\`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssUrl;
            link.setAttribute('data-module-style', '${baseName}');
            link.onerror = function() { this.remove(); };
            document.head.appendChild(link);
        }

        // Find and initialize elements
        const elements = document.querySelectorAll('[data-module]');
        elements.forEach(element => {
            const moduleNames = element.getAttribute('data-module').split(' ');
            if (moduleNames.some(name => name === '${baseName}' || name.toLowerCase() === '${baseName.toLowerCase()}')) {
                if (typeof ${baseName} !== 'undefined' && !element.hasAttribute('data-module-initialized')) {
                    const options = {};
                    Array.from(element.attributes).forEach(attr => {
                        if (attr.name.startsWith('data-options-')) {
                            const optionName = attr.name.replace('data-options-', '');
                            options[optionName] = attr.value;
                        }
                    });
                    new ${baseName}(element, options);
                    element.setAttribute('data-module-initialized', 'true');
                }
            }
        });
    }

    // Wait for both DOM ready AND vendor dependencies before initializing
    function waitForVendorsAndInit() {
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            initModule();
        } else {
            window.addEventListener('lucid:vendors-ready', function onVendorsReady() {
                window.removeEventListener('lucid:vendors-ready', onVendorsReady);
                initModule();
            }, { once: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', waitForVendorsAndInit);
    } else {
        waitForVendorsAndInit();
    }
}`;
}

/**
 * Fast compile CSS/SCSS files
 */
async function compileCSSFast(filePath, filename) {
    const baseName = path.basename(filename, path.extname(filename));
    const outputPath = path.join(OUTPUT_DIR, `${baseName}.css`);
    const bundlePath = path.join(OUTPUT_DIR, `${baseName}.bundle.css`);
    const isScss = filename.endsWith('.scss') || filename.endsWith('.sass');

    // Skip if hasn't changed
    if (!await needsCompilation(filePath, bundlePath)) {
        console.log(chalk.gray(`⏭️  Skipped (unchanged): ${baseName}.css`));
        return { success: true, file: filename, skipped: true };
    }

    const startTime = Date.now();

    try {
        if (isScss) {
            // Expanded version for dev
            const expandedResult = sass.compile(filePath, { style: 'expanded' });
            await fs.writeFile(outputPath, expandedResult.css, 'utf8');

            // Compressed version for bundle
            const compressedResult = sass.compile(filePath, { style: 'compressed' });
            await fs.writeFile(bundlePath, compressedResult.css, 'utf8');
        } else {
            // Regular CSS - just copy
            const content = await fs.readFile(filePath, 'utf8');
            await fs.writeFile(outputPath, content, 'utf8');
            await fs.writeFile(bundlePath, content, 'utf8');
        }

        const duration = Date.now() - startTime;
        console.log(chalk.green(`✓ ${baseName}.css + bundle`) + chalk.gray(` (${duration}ms)`));

        return { success: true, file: filename, baseName, duration };
    } catch (error) {
        console.error(chalk.red(`✗ ${baseName}.css:`), error.message);
        return { success: false, file: filename, error: error.message };
    }
}

/**
 * Get all module files
 */
async function getModuleFiles() {
    const allFiles = [];

    try {
        const moduleFiles = await fs.readdir(MODULES_DIR);
        allFiles.push(...moduleFiles
            .filter(f => f.endsWith('.ts') || f.endsWith('.js'))
            .map(f => ({ file: f, path: path.join(MODULES_DIR, f) }))
        );
    } catch (error) {
        console.warn('No modules directory found');
    }

    try {
        const frameworkFiles = await fs.readdir(FRAMEWORK_DIR);
        allFiles.push(...frameworkFiles
            .filter(f => f.endsWith('.js'))
            .map(f => ({ file: f, path: path.join(FRAMEWORK_DIR, f) }))
        );
    } catch {
        // Framework directory optional
    }

    return allFiles;
}

/**
 * Get all CSS/SCSS files
 */
async function getCSSFiles() {
    try {
        const styleFiles = await fs.readdir(STYLES_DIR);
        return styleFiles
            .filter(f => f.endsWith('.css') || f.endsWith('.scss') || f.endsWith('.sass'))
            .map(f => ({ file: f, path: path.join(STYLES_DIR, f) }));
    } catch {
        return [];
    }
}

/**
 * Main compilation function
 */
async function compileAll() {
    const startTime = Date.now();
    console.log(chalk.bold.cyan('\n⚡ Fast Dev Compilation\n'));

    await ensureOutputDirectory();

    const moduleFiles = await getModuleFiles();
    const cssFiles = await getCSSFiles();

    console.log(chalk.gray(`Found ${moduleFiles.length} modules, ${cssFiles.length} styles\n`));

    const results = {
        compiled: 0,
        skipped: 0,
        failed: 0
    };

    // Compile CSS first
    if (cssFiles.length > 0) {
        console.log(chalk.yellow('CSS/SCSS:'));
        for (const cssFile of cssFiles) {
            const result = await compileCSSFast(cssFile.path, cssFile.file);
            if (result.success) {
                if (result.skipped) results.skipped++;
                else results.compiled++;
            } else {
                results.failed++;
            }
        }
        console.log('');
    }

    // Compile modules
    console.log(chalk.yellow('Modules:'));
    
    // Compile LucidModule first
    const lucidModuleFile = moduleFiles.find(f => f.file.startsWith('LucidModule'));
    if (lucidModuleFile) {
        const result = await compileModuleFast(lucidModuleFile.path, lucidModuleFile.file);
        if (result.success && !result.skipped) results.compiled++;
        else if (result.skipped) results.skipped++;
        else results.failed++;
    }

    // Then compile everything else
    for (const moduleFile of moduleFiles) {
        if (moduleFile === lucidModuleFile) continue;
        
        const result = await compileModuleFast(moduleFile.path, moduleFile.file);
        if (result.success) {
            if (result.skipped) results.skipped++;
            else results.compiled++;
        } else {
            results.failed++;
        }
    }

    const totalTime = Date.now() - startTime;
    
    console.log('');
    console.log(chalk.bold.green('━'.repeat(50)));
    console.log(chalk.green(`✓ Compiled: ${results.compiled}`) + 
                chalk.gray(` | Skipped: ${results.skipped}`) + 
                (results.failed ? chalk.red(` | Failed: ${results.failed}`) : ''));
    console.log(chalk.gray(`Total time: ${totalTime}ms`));
    console.log(chalk.bold.green('━'.repeat(50)) + '\n');

    return results;
}

/**
 * Watch mode
 */
async function watch() {
    console.log(chalk.bold.magenta('👁️  Watch mode enabled\n'));
    
    // Initial compilation
    await compileAll();

    const watcher = chokidar.watch([
        path.join(MODULES_DIR, '**/*.{ts,js}'),
        path.join(FRAMEWORK_DIR, '**/*.js'),
        path.join(STYLES_DIR, '**/*.{css,scss,sass}')
    ], {
        ignored: /node_modules/,
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: {
            stabilityThreshold: 100,
            pollInterval: 50
        }
    });

    let compileTimeout;

    const handleChange = (filepath) => {
        const filename = path.basename(filepath);
        const ext = path.extname(filename);
        
        console.log(chalk.blue('📝'), `Changed: ${filename}`);

        clearTimeout(compileTimeout);
        compileTimeout = setTimeout(async () => {
            const startTime = Date.now();
            
            try {
                if (ext === '.css' || ext === '.scss' || ext === '.sass') {
                    await compileCSSFast(filepath, filename);
                } else {
                    await compileModuleFast(filepath, filename);
                }
                
                const duration = Date.now() - startTime;
                console.log(chalk.green('✓ Ready') + chalk.gray(` (${duration}ms)\n`));
            } catch (error) {
                console.error(chalk.red('✗ Error:'), error.message);
            }
        }, 100);
    };

    watcher.on('change', handleChange);
    watcher.on('add', handleChange);
    
    watcher.on('unlink', (filepath) => {
        console.log(chalk.red('➖'), `Deleted: ${path.basename(filepath)}`);
    });

    console.log(chalk.gray('Watching for changes... Press Ctrl+C to stop\n'));
}

// CLI
const args = process.argv.slice(2);
const isWatchMode = args.includes('--watch') || args.includes('-w');

if (isWatchMode) {
    watch();
} else {
    compileAll();
}
