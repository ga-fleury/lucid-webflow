import { getBundledModuleSource } from './bundle-registry.ts';
import type {
    BundleDecision,
    BuiltBundleInfo,
    BuiltBundles,
    BuiltPageBundle,
    ModuleRegistry,
} from './types/bundle-types.ts';
import { computeContentHash } from './utils/content-hash.ts';
import { build as esbuildBuild } from 'esbuild';
import gsapPackage from 'gsap/package.json' assert { type: 'json' };
import lottiePackage from 'lottie-web/package.json' assert { type: 'json' };

const defaultRegistry: ModuleRegistry = {
    getModuleSource: getBundledModuleSource,
};

interface BuildBundleOptions {
    siteId?: string;
    generatedAt?: string;
}

interface BundleBuildContext {
    skipImports?: Set<string>;
    recordImports?: Set<string>;
    forcedDependencyMap?: Map<string, ImportDetails>;
    isGlobal?: boolean;
    vendorRegistry: Map<string, string>;
    vendorChunksOrder: string[];
    bundleId: string;
}

interface ImportDetails {
    statement: string;
    specifier: string;
    defaultImport?: string;
    namedImports?: Array<{ imported: string; local: string }>;
    namespaceImport?: string;
    sideEffect?: boolean;
}

interface ForcedImportConfig {
    defaultStatement: string;
    globalDefault?: string;
    globalNamed?: Record<string, string>;
    globalNamespace?: string;
}

const FORCED_DEPENDENCIES: Record<string, ForcedImportConfig> = {
    gsap: {
        defaultStatement: 'import gsap from "gsap";',
        globalDefault: 'gsap',
        globalNamed: { gsap: 'gsap' },
    },
    'gsap/ScrollTrigger': {
        defaultStatement: 'import { ScrollTrigger } from "gsap/ScrollTrigger";',
        globalNamed: { ScrollTrigger: 'ScrollTrigger' },
    },
    'gsap/Draggable': {
        defaultStatement: 'import { Draggable } from "gsap/Draggable";',
        globalNamed: { Draggable: 'Draggable' },
    },
    'lottie-web': {
        defaultStatement: 'import lottie from "lottie-web";',
        globalDefault: 'lottie',
        globalNamed: { lottie: 'lottie' },
    },
    'lottie-web/build/player/lottie_svg': {
        defaultStatement: 'import lottie from "lottie-web/build/player/lottie_svg";',
        globalDefault: 'lottie',
        globalNamed: { lottie: 'lottie' },
    },
};

const FORCED_DEPENDENCY_PATTERNS: Record<string, RegExp[]> = {
    gsap: [/\bwindow\.gsap\b/, /\bgsap\.registerPlugin\b/],
    'gsap/ScrollTrigger': [/\bwindow\.ScrollTrigger\b/, /\bScrollTrigger\.defaults\b/],
    'gsap/Draggable': [/\bwindow\.Draggable\b/, /\bDraggable\.create\b/],
    'lottie-web': [/\bwindow\.lottie\b/, /\blottie\.loadAnimation\b/],
    'lottie-web/build/player/lottie_svg': [/\bwindow\.lottie\b/, /\blottie\.loadAnimation\b/],
};

const GSAP_VERSION = (gsapPackage as { version?: string }).version ?? '3';
const LOTTIE_VERSION = (lottiePackage as { version?: string }).version ?? '5';

const FORCED_DEPENDENCY_CDN: Record<
    string,
    { global: string; url: string; after?: string }
> = {
    gsap: {
        global: 'gsap',
        url: `https://cdn.jsdelivr.net/npm/gsap@${GSAP_VERSION}/dist/gsap.min.js`,
    },
    'gsap/ScrollTrigger': {
        global: 'ScrollTrigger',
        url: `https://cdn.jsdelivr.net/npm/gsap@${GSAP_VERSION}/dist/ScrollTrigger.min.js`,
        after: 'gsap',
    },
    'gsap/Draggable': {
        global: 'Draggable',
        url: `https://cdn.jsdelivr.net/npm/gsap@${GSAP_VERSION}/dist/Draggable.min.js`,
        after: 'gsap',
    },
    'lottie-web': {
        global: 'lottie',
        url: `https://cdn.jsdelivr.net/npm/lottie-web@${LOTTIE_VERSION}/build/player/lottie.min.js`,
    },
    'lottie-web/build/player/lottie_svg': {
        global: 'lottie',
        url: `https://cdn.jsdelivr.net/npm/lottie-web@${LOTTIE_VERSION}/build/player/lottie.min.js`,
    },
};

const IMPORT_FROM_REGEX = /^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm;
const IMPORT_SIDE_EFFECT_REGEX = /^import\s+['"][^'"]+['"];?/gm;
// Dev log guard - checks against configured production domains via window.LucidConfig
const DEV_LOG_GUARD =
    'typeof window === "undefined" || !window.location || !(window.LucidConfig?.domains?.production || []).includes(window.location.hostname)';

export async function buildBundles(
    decision: BundleDecision,
    registry: ModuleRegistry = defaultRegistry,
    options: BuildBundleOptions = {}
): Promise<BuiltBundles> {
    const generatedAt = options.generatedAt ?? new Date().toISOString();
    const pageNames = decision.pageNames ?? new Map<string, string>();
    const forcedDependencyMap = collectForcedDependencies(decision, registry);
    const globalImportRegistry = new Set<string>();
    const vendorRegistry = new Map<string, string>();
    const vendorChunksOrder: string[] = [];

    const globalBundle = await buildBundleContent({
        bundleId: 'global',
        displayName: 'Lucid Global Bundle',
        modules: decision.globalModules,
        registry,
        generatedAt,
        siteId: options.siteId,
        context: {
            recordImports: globalImportRegistry,
            forcedDependencyMap,
            isGlobal: true,
            vendorRegistry,
            vendorChunksOrder,
            bundleId: 'global',
        },
    });

    const pageBundles = new Map<string, BuiltPageBundle>();

    for (const [pageId, modules] of decision.pageSpecificModules.entries()) {
        const pageName = pageNames.get(pageId) ?? pageId;

        const builtBundle = await buildBundleContent({
            bundleId: pageId,
            displayName: `Lucid Page Bundle: ${pageName}`,
            modules,
            registry,
            generatedAt,
            siteId: options.siteId,
            pageName,
            context: {
                skipImports: globalImportRegistry,
                forcedDependencyMap,
                isGlobal: false,
                vendorRegistry,
                vendorChunksOrder,
                bundleId: pageId,
            },
        });

        pageBundles.set(pageId, {
            ...builtBundle,
            pageId,
            pageName,
        });
    }

    const vendorBundle = await buildVendorBundle({
        forcedDependencyMap,
        vendorChunks: vendorChunksOrder,
        generatedAt,
        siteId: options.siteId,
    });

    const stylesBundle = await buildStylesBundle({
        generatedAt,
        siteId: options.siteId,
    });

    const moduleBundles = await buildModuleBundles({
        decision,
        registry,
        generatedAt,
        siteId: options.siteId,
    });

    return {
        vendor: vendorBundle,
        global: globalBundle,
        styles: stylesBundle,
        pages: pageBundles,
        modules: moduleBundles,
    };
}

interface BuildBundleContentInput {
    bundleId: string;
    displayName: string;
    modules: string[];
    registry: ModuleRegistry;
    generatedAt: string;
    siteId?: string;
    pageName?: string;
    context?: BundleBuildContext;
}

async function buildBundleContent({
    bundleId,
    displayName,
    modules,
    registry,
    generatedAt,
    siteId,
    pageName,
    context,
}: BuildBundleContentInput): Promise<BuiltBundleInfo> {
    const moduleSources: Array<{ name: string; source: string }> = [];
    const includedModules: string[] = [];

    for (const moduleName of modules) {
        const source = registry.getModuleSource(moduleName);
        if (!source) {
            console.warn(`[Lucid] Missing bundled source for module "${moduleName}" — skipping.`);
            continue;
        }

        includedModules.push(moduleName);
        moduleSources.push({
            name: moduleName,
            source,
        });
    }

    const importsForBundle = new Set<string>();
    const fallbackLines = new Set<string>();
    const forcedDependencyMap = context?.forcedDependencyMap ?? new Map<string, ImportDetails>();

    const header = createBundleHeader({
        displayName,
        modules: includedModules,
        generatedAt,
        siteId,
        pageName,
    });

    const moduleBlocks: string[] = [];
    const moduleHashPromises: Array<Promise<readonly [string, string]>> = [];
    for (const module of moduleSources) {
        const { cleanedSource, imports } = stripImports(module.source);

        if (imports.length) {
            imports.forEach((detail) => {
                const forcedConfig = FORCED_DEPENDENCIES[detail.specifier];
                if (forcedConfig) {
                    const normalized = ensureForcedDetail(detail, detail.specifier);
                    forcedDependencyMap.set(detail.specifier, normalized);
                    createForcedFallbackLines(normalized, forcedConfig).forEach((line) =>
                        fallbackLines.add(line)
                    );
                    return;
                }

                if (context?.skipImports?.has(detail.statement)) {
                    return;
                }

                importsForBundle.add(detail.statement);
                context?.recordImports?.add(detail.statement);
            });
        }

        const { cleanedSource: sourceWithoutVendors } = stripVendorChunks(cleanedSource, context);

        const detected = detectForcedDependenciesFromSource(cleanedSource);
        if (detected.length > 0) {
            console.log(`[Bundle Builder] Module "${module.name}" detected dependencies:`, detected);
        }
        detected.forEach((specifier) => {
            if (!FORCED_DEPENDENCIES[specifier]) {
                return;
            }
            
            // Get or create the dependency detail
            let detail = forcedDependencyMap.get(specifier);
            if (!detail) {
                detail = createSyntheticImportDetail(specifier);
                forcedDependencyMap.set(specifier, detail);
                console.log(`[Bundle Builder] Added "${specifier}" to dependency map`);
            }
            
            // ALWAYS add fallback lines for this bundle (even if dependency was already in map)
            // This ensures global.js has: const ScrollTrigger = window.ScrollTrigger;
            const config = FORCED_DEPENDENCIES[specifier];
            const fallbacks = createForcedFallbackLines(detail, config);
            const addedCount = fallbacks.filter(line => {
                const wasNew = !fallbackLines.has(line);
                fallbackLines.add(line);
                return wasNew;
            }).length;
            if (addedCount > 0) {
                console.log(`[Bundle Builder] Added ${addedCount} fallback lines for "${specifier}"`);
            }
        });

        moduleBlocks.push(`// Module: ${module.name}\n${sourceWithoutVendors}`);
        moduleHashPromises.push(
            computeContentHash(sourceWithoutVendors).then((hash) => [module.name, hash] as const)
        );
    }

    const moduleHashesEntries = await Promise.all(moduleHashPromises);
    const moduleHashes = Object.fromEntries(moduleHashesEntries);

    const body =
        moduleBlocks.length > 0
            ? moduleBlocks.join('\n\n')
            : `if (${DEV_LOG_GUARD}) { console.info('[Lucid] No modules required for ${displayName}'); }`;

    const footer = createBundleFooter({ bundleId, modules, pageName });

    const importSection = importsForBundle.size ? `${Array.from(importsForBundle).join('\n')}\n\n` : '';
    
    // Deduplicate fallback lines by variable name
    // Now using 'var' instead of 'const' so they can coexist with module IIFEs
    const declaredVars = new Set<string>();
    const uniqueFallbacks: string[] = [];
    
    Array.from(fallbackLines)
        .map(line => line.trim())
        .sort()
        .forEach(line => {
            // Extract variable name from "var varName = ..." (changed from const to var)
            const match = line.match(/^var\s+(\w+)\s*=/);
            if (match) {
                const varName = match[1];
                
                // Skip if this variable was already declared
                if (!declaredVars.has(varName)) {
                    declaredVars.add(varName);
                    uniqueFallbacks.push(line);
                } else {
                    console.log(`[Bundle Builder] Skipping duplicate declaration: ${line}`);
                }
            } else {
                uniqueFallbacks.push(line);
            }
        });
    
    let fallbackSection = uniqueFallbacks.length ? `${uniqueFallbacks.join('\n')}\n` : '';
    
    if (uniqueFallbacks.length > 0) {
        console.log(`[Bundle Builder] ${bundleId} bundle has ${uniqueFallbacks.length} unique fallback declarations:`, uniqueFallbacks);
        // Add debug logging right after fallback declarations
        fallbackSection += `\n// Debug: verify fallback values\n\n`;
    }

    // For global bundle, inline CSS as <style> tag
    let inlineCssSection = '';
    if (bundleId === 'global') {
        const cssContent = await loadGlobalStylesContent();
        if (cssContent) {
            const escapedCss = cssContent
                .replace(/\\/g, '\\\\')
                .replace(/`/g, '\\`')
                .replace(/\$\{/g, '\\${');
            
            inlineCssSection = `
// Inject global styles
if (typeof document !== 'undefined' && !document.getElementById('lucid-global-styles')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'lucid-global-styles';
    styleEl.setAttribute('data-lucid-styles', 'global');
    styleEl.textContent = \`${escapedCss}\`;
    document.head.appendChild(styleEl);
}

`;
            console.log(`[Bundle Builder] Inlined ${(cssContent.length / 1024).toFixed(2)} KB of CSS into global bundle`);
        }
    }

    const content = `${DEV_MODE_GUARD}\n${header}\n${inlineCssSection}${importSection}${fallbackSection}${body}\n${footer}\n`;
    const size = getStringSize(content);
    const hash = await computeContentHash(content);

    return {
        content,
        modules: includedModules,
        size,
        hash,
        moduleHashes,
    };
}

interface BuildVendorBundleInput {
    forcedDependencyMap: Map<string, ImportDetails>;
    vendorChunks: string[];
    generatedAt: string;
    siteId?: string;
}

async function buildVendorBundle({
    forcedDependencyMap,
    vendorChunks,
    generatedAt,
    siteId,
}: BuildVendorBundleInput): Promise<BuiltBundleInfo | null> {
    const dependencies = Array.from(forcedDependencyMap.keys());
    if (vendorChunks.length === 0 && dependencies.length === 0) {
        return null;
    }

    const header = createBundleHeader({
        displayName: 'Lucid Vendor Bundle',
        modules: dependencies,
        generatedAt,
        siteId,
    });

    const exposureLines = dependencies.length
        ? createForcedExposureLines(new Set(dependencies), forcedDependencyMap)
        : [];
    const bodySections: string[] = [];
    const orderedDependencies = orderForcedDependencies(dependencies);

    const runtimeChunk = await buildVendorRuntimeChunk(orderedDependencies).catch((error) => {
        console.error('[Lucid Bundle Builder] Failed to build inline vendor runtime chunk:', error);
        console.error('[Lucid Bundle Builder] Stack:', error.stack);
        console.error('[Lucid Bundle Builder] Falling back to CDN loader');
        return null;
    });

    if (runtimeChunk) {
        // Inline vendor bundle succeeded - use it directly
        console.log('[Lucid Bundle Builder] ✅ Inline vendor runtime built successfully');
        console.log('[Lucid Bundle Builder] Vendor size:', runtimeChunk.length, 'bytes');
        bodySections.push(runtimeChunk);
        
        // NOTE: Exposure to window is already handled inside the runtime chunk (createVendorRuntimeEntry)
        // The runtime entry includes: window.gsap = gsap; window.ScrollTrigger = ScrollTrigger; etc.
        // No need to add separate exposure lines here!
        
        // Dispatch ready event immediately since vendors are already bundled inline
        const vendorGlobals = orderedDependencies.map(spec => {
            const cdn = FORCED_DEPENDENCY_CDN[spec];
            return cdn ? cdn.global : spec;
        });
        bodySections.push(`
if (typeof window !== 'undefined') {
    console.log('[Lucid Vendor Bundle] Inline vendors loaded, exposing to window');
    window.__LucidVendorCatalog = ${JSON.stringify(orderedDependencies)};
    window.__LucidVendorGlobals = ${JSON.stringify(vendorGlobals)};
    window.__LucidVendorReady = true;
    window.dispatchEvent(new CustomEvent('lucid:vendors-ready'));
}`);
    } else {
        // Fallback to vendor chunks or CDN loader
        console.warn('[Lucid Bundle Builder] ⚠️ Using CDN fallback for vendor loading');
        if (vendorChunks.length) {
            console.log('[Lucid Bundle Builder] Including', vendorChunks.length, 'vendor chunks');
            bodySections.push(vendorChunks.join('\n\n'));
        }
        
        if (exposureLines.length) {
            bodySections.push(exposureLines.join('\n'));
        }
        
        // Use CDN loader as fallback
        if (orderedDependencies.length) {
            console.log('[Lucid Bundle Builder] Creating CDN loader for:', orderedDependencies.join(', '));
            bodySections.push(createVendorLoader(orderedDependencies));
        }
    }

    if (bodySections.length === 0) {
        bodySections.push(`console.warn('[Lucid] Vendor bundle generated with no vendor chunks.');`);
    }

    const footer = createBundleFooter({ bundleId: 'vendor', modules: dependencies });
    const content = `${DEV_MODE_GUARD}\n${header}\n${bodySections.join('\n\n')}\n${footer}\n`;

    const size = getStringSize(content);
    const hash = await computeContentHash(content);

    return {
        content,
        modules: dependencies,
        size,
        hash,
        moduleHashes: { __vendor__: hash },
    };
}

function createBundleHeader({
    displayName,
    modules,
    generatedAt,
    siteId,
    pageName,
}: {
    displayName: string;
    modules: string[];
    generatedAt: string;
    siteId?: string;
    pageName?: string;
}): string {
    const lines = [
        '/**',
        ` * ${displayName}`,
        ` * Modules: ${modules.length ? modules.join(', ') : 'none'}`,
        ` * Generated: ${generatedAt}`,
    ];

    if (siteId) {
        lines.push(` * Site: ${siteId}`);
    }

    if (pageName) {
        lines.push(` * Page: ${pageName}`);
    }

    lines.push(' */');

    return lines.join('\n');
}

function createBundleFooter({
    bundleId,
    modules,
    pageName,
}: {
    bundleId: string;
    modules: string[];
    pageName?: string;
}): string {
    const moduleList = modules.length ? modules.join(', ') : 'none';
    const target = pageName ? `${pageName} (${bundleId})` : bundleId;
    const logCondition = DEV_LOG_GUARD;

    return `\n// Lucid bundle ready: ${target}\nif (${logCondition}) { }`;
}

function stripImports(source: string): { cleanedSource: string; imports: ImportDetails[] } {
    const imports: ImportDetails[] = [];
    let cleaned = source.replace(IMPORT_FROM_REGEX, (match) => {
        const detail = parseImportStatement(match.trim());
        if (detail) imports.push(detail);
        return '';
    });
    cleaned = cleaned.replace(IMPORT_SIDE_EFFECT_REGEX, (match) => {
        const detail = parseImportStatement(match.trim());
        if (detail) imports.push(detail);
        return '';
    });

    return {
        cleanedSource: cleaned.trimStart(),
        imports,
    };
}

function parseImportStatement(statement: string): ImportDetails | null {
    if (!statement.startsWith('import')) return null;
    const sideEffectMatch = statement.match(/^import\s+['"]([^'"]+)['"];?$/);
    if (sideEffectMatch) {
        return {
            statement,
            specifier: sideEffectMatch[1],
            sideEffect: true,
        };
    }

    const fromMatch = statement.match(/^import\s+([\s\S]+?)\s+from\s+['"]([^'"]+)['"];?$/);
    if (!fromMatch) {
        return null;
    }

    let bindings = fromMatch[1].trim();
    const specifier = fromMatch[2].trim();
    const detail: ImportDetails = {
        statement,
        specifier,
    };

    const namespaceMatch = bindings.match(/\*\s+as\s+([A-Za-z0-9_$]+)/);
    if (namespaceMatch) {
        detail.namespaceImport = namespaceMatch[1];
        bindings = bindings.replace(namespaceMatch[0], '').replace(/,,/g, ',').trim();
    }

    const braceMatch = bindings.match(/\{([\s\S]*?)\}/);
    if (braceMatch) {
        const inner = braceMatch[1]
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part) => {
                const [imported, alias] = part.split(/\s+as\s+/);
                const importedName = imported.trim();
                const localName = (alias || importedName).trim();
                return { imported: importedName, local: localName };
            });
        if (inner.length) {
            detail.namedImports = inner;
        }
        bindings = bindings
            .replace(braceMatch[0], '')
            .replace(/,,/g, ',')
            .replace(/(^,|,$)/g, '')
            .trim();
    }

    const parts = bindings
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);

    if (parts.length) {
        detail.defaultImport = parts[0];
    }

    return detail;
}

function stripVendorChunks(
    source: string,
    context?: BundleBuildContext
): { cleanedSource: string } {
    if (!context?.vendorRegistry || !context.vendorChunksOrder) {
        return { cleanedSource: source };
    }

    const vendorRegistry = context.vendorRegistry;
    const vendorChunksOrder = context.vendorChunksOrder;
    const bundleId = context.bundleId ?? (context?.isGlobal ? 'global' : 'unknown');

    const regex = /\/\/ node_modules\/[^\n]+\n[\s\S]*?(?=(\/\/ node_modules\/|\/\/ src\/|var __|function |class |const |let |return\b|$))/g;

    const cleanedSource = source.replace(regex, (match) => {
        const chunk = match.trim();
        const existing = vendorRegistry.get(chunk);
        if (!existing) {
            vendorRegistry.set(chunk, bundleId);
            vendorChunksOrder.push(chunk);
        }
        return '';
    });

    return {
        cleanedSource: cleanedSource.trimStart(),
    };
}

function collectForcedDependencies(
    decision: BundleDecision,
    registry: ModuleRegistry
): Map<string, ImportDetails> {
    const result = new Map<string, ImportDetails>();
    const moduleNames = new Set<string>();
    decision.globalModules.forEach((module) => moduleNames.add(module));
    for (const modules of decision.pageSpecificModules.values()) {
        modules.forEach((module) => moduleNames.add(module));
    }

    for (const moduleName of moduleNames) {
        const source = registry.getModuleSource(moduleName);
        if (!source) continue;
        const { imports } = stripImports(source);
        imports.forEach((detail) => {
            if (FORCED_DEPENDENCIES[detail.specifier] && !result.has(detail.specifier)) {
                result.set(detail.specifier, ensureForcedDetail(detail, detail.specifier));
            }
        });

        const inferred = detectForcedDependenciesFromSource(source);
        inferred.forEach((specifier) => {
            if (FORCED_DEPENDENCIES[specifier] && !result.has(specifier)) {
                result.set(specifier, createSyntheticImportDetail(specifier));
            }
        });
    }

    return result;
}

function ensureForcedDetail(detail: ImportDetails | undefined, specifier: string): ImportDetails {
    if (detail) {
        return detail;
    }
    const config = FORCED_DEPENDENCIES[specifier];
    const fallback = parseImportStatement(config.defaultStatement);
    if (!fallback) {
        return {
            statement: config.defaultStatement,
            specifier,
        };
    }
    return fallback;
}

function createSyntheticImportDetail(specifier: string): ImportDetails {
    const config = FORCED_DEPENDENCIES[specifier];
    const detail: ImportDetails = {
        statement: config.defaultStatement,
        specifier,
    };

    if (config.globalDefault) {
        detail.defaultImport = config.globalDefault;
    }

    if (config.globalNamed) {
        detail.namedImports = Object.entries(config.globalNamed).map(([imported, alias]) => ({
            imported,
            local: alias,
        }));
    }

    if (config.globalNamespace) {
        detail.namespaceImport = config.globalNamespace;
    }

    return detail;
}

function detectForcedDependenciesFromSource(source: string): string[] {
    if (!source) return [];
    const matches = new Set<string>();

    const commentMatch = source.match(/\/\*\s*lucid:externals=([^*]+)\*\//);
    if (commentMatch) {
        commentMatch[1]
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
            .forEach((specifier) => matches.add(specifier));
    }

    for (const [specifier, patterns] of Object.entries(FORCED_DEPENDENCY_PATTERNS)) {
        if (patterns.some((pattern) => pattern.test(source))) {
            matches.add(specifier);
        }
    }
    return Array.from(matches);
}

function orderForcedDependencies(specifiers: string[]): string[] {
    const priority: Record<string, number> = {
        gsap: 1,
        'gsap/ScrollTrigger': 2,
        'gsap/Draggable': 3,
        'lottie-web': 4,
        'lottie-web/build/player/lottie_svg': 4,
    };
    return Array.from(new Set(specifiers)).sort((a, b) => {
        const pa = priority[a] ?? 99;
        const pb = priority[b] ?? 99;
        if (pa !== pb) return pa - pb;
        return a.localeCompare(b);
    });
}

function createVendorLoader(specifiers: string[]): string {
    if (specifiers.length === 0) {
        return `if (typeof window !== 'undefined') { window.__LucidVendorReady = true; window.dispatchEvent(new CustomEvent('lucid:vendors-ready')); }`;
    }

    const entries = specifiers
        .map((specifier) => {
            const cdn = FORCED_DEPENDENCY_CDN[specifier];
            if (!cdn) return null;
            return {
                specifier,
                global: cdn.global,
                url: cdn.url,
                after: cdn.after ?? undefined,
            };
        })
        .filter((entry): entry is { specifier: string; global: string; url: string; after: string | undefined } => entry !== null);

    const catalog = JSON.stringify(specifiers);
    const globals = JSON.stringify(entries.map((entry) => entry.global));
    const tasks = entries
        .map((entry) => {
            const ensureDependency = entry.after
                ? `ensureGlobal('${entry.after}').then(() => loadScript('${entry.url}', '${entry.global}'))`
                : `loadScript('${entry.url}', '${entry.global}')`;
            return `() => ensureGlobal('${entry.global}') ? Promise.resolve('${entry.global}') : ${ensureDependency}`;
        })
        .join(',\n        ');

    return `(function(){
    if (typeof window === 'undefined') return;

    const cache = new Map();

    function ensureGlobal(name) {
        return typeof window[name] !== 'undefined';
    }

    function loadScript(src, globalName) {
        if (ensureGlobal(globalName)) {
            return Promise.resolve(globalName);
        }

        if (cache.has(src)) {
            return cache.get(src);
        }

        const promise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = false;
            script.onload = () => {
                if (ensureGlobal(globalName)) {
                    resolve(globalName);
                } else {
                    reject(new Error(\`Vendor global "\${globalName}" missing after loading \${src}\`));
                }
            };
            script.onerror = () => reject(new Error(\`Failed to load vendor script \${src}\`));
            document.head.appendChild(script);
        });

        cache.set(src, promise);
        return promise;
    }

    const sequence = [
        ${tasks}
    ];

    sequence.reduce((chain, step) => chain.then(step), Promise.resolve())
        .then(() => {
            window.__LucidVendorCatalog = ${catalog};
            window.__LucidVendorGlobals = ${globals};
            window.__LucidVendorReady = true;
            window.dispatchEvent(new CustomEvent('lucid:vendors-ready'));
        })
        .catch((error) => {
            console.error('[Lucid] Vendor loading failed:', error);
            window.__LucidVendorCatalog = ${catalog};
            window.__LucidVendorGlobals = ${globals};
            window.__LucidVendorReady = false;
            window.dispatchEvent(new CustomEvent('lucid:vendors-ready'));
        });
})();`;
}

async function buildVendorRuntimeChunk(specifiers: string[]): Promise<string | null> {
    const normalized = normalizeVendorSpecifiers(specifiers);
    if (normalized.length === 0) {
        return null;
    }

    const entrySource = createVendorRuntimeEntry(normalized);
    if (!entrySource) {
        return null;
    }

    const result = await esbuildBuild({
        stdin: {
            contents: entrySource,
            resolveDir: process.cwd(),
            sourcefile: 'lucid-vendor-entry.js',
        },
        bundle: true,
        format: 'iife',
        platform: 'browser',
        target: 'es2018',
        write: false,
        minify: true,
        sourcemap: false,
    });

    const output = result.outputFiles?.[0]?.text?.trim();
    return output && output.length > 0 ? output : null;
}

function normalizeVendorSpecifiers(specifiers: string[]): string[] {
    if (!specifiers.length) {
        return [];
    }

    const set = new Set(specifiers);

    if (set.has('gsap/ScrollTrigger') || set.has('gsap/Draggable')) {
        set.add('gsap');
    }

    if (set.has('lottie-web/build/player/lottie_svg')) {
        set.delete('lottie-web');
    }

    return orderForcedDependencies(Array.from(set));
}

function createVendorRuntimeEntry(specifiers: string[]): string | null {
    const importLines = new Set<string>();
    const setupLines = new Set<string>();
    const exposureLines = new Set<string>();

    const hasGsap =
        specifiers.includes('gsap') ||
        specifiers.includes('gsap/ScrollTrigger') ||
        specifiers.includes('gsap/Draggable');

    if (hasGsap) {
        importLines.add(`import gsap from "gsap";`);
        exposureLines.add(`window.gsap = gsap;`);
    }

    if (specifiers.includes('gsap/ScrollTrigger')) {
        importLines.add(`import { ScrollTrigger } from "gsap/ScrollTrigger";`);
        setupLines.add(`gsap.registerPlugin(ScrollTrigger);`);
        // Expose as the class (for direct access) AND as module namespace (for Rollup externals)
        exposureLines.add(`window.ScrollTrigger = { ScrollTrigger: ScrollTrigger };`);
    }

    if (specifiers.includes('gsap/Draggable')) {
        importLines.add(`import { Draggable } from "gsap/Draggable";`);
        setupLines.add(`gsap.registerPlugin(Draggable);`);
        // Expose as module namespace (for Rollup externals)
        exposureLines.add(`window.Draggable = { Draggable: Draggable };`);
    }

    if (specifiers.includes('lottie-web/build/player/lottie_svg')) {
        importLines.add(`import lottie from "lottie-web/build/player/lottie_svg";`);
        exposureLines.add(`window.lottie = lottie;`);
    } else if (specifiers.includes('lottie-web')) {
        importLines.add(`import lottie from "lottie-web";`);
        exposureLines.add(`window.lottie = lottie;`);
    }

    if (importLines.size === 0 && exposureLines.size === 0) {
        return null;
    }

    const lines: string[] = [];
    lines.push(...importLines);
    lines.push('');
    lines.push(`if (typeof window !== 'undefined') {`);
    if (setupLines.size) {
        lines.push(`  ${Array.from(setupLines).join('\n  ')}`);
    }
    if (exposureLines.size) {
        lines.push(`  ${Array.from(exposureLines).join('\n  ')}`);
    }
    // Debug: verify exposure
    lines.push(`  console.log('[Lucid Vendor Runtime] Exposed gsap:', typeof window.gsap, 'ScrollTrigger:', typeof window.ScrollTrigger, 'Draggable:', typeof window.Draggable, 'lottie:', typeof window.lottie);`);
    lines.push(`}`);

    return lines.join('\n');
}

function createForcedFallbackLines(detail: ImportDetails, config: ForcedImportConfig): string[] {
    const lines: string[] = [];
    // Use 'var' instead of 'const' to avoid conflicts with module IIFEs that declare 'var lottie', etc.
    // Multiple 'var' declarations of the same name in the same scope coexist (last one wins)
    if (detail.defaultImport) {
        const property = config.globalDefault ?? detail.defaultImport;
        lines.push(`var ${detail.defaultImport} = window.${property};`);
    }
    if (detail.namedImports) {
        detail.namedImports.forEach(({ imported, local }) => {
            const property = config.globalNamed?.[imported] ?? imported;
            lines.push(`var ${local} = window.${property};`);
        });
    }
    if (detail.namespaceImport) {
        const property = config.globalNamespace ?? detail.namespaceImport;
        lines.push(`var ${detail.namespaceImport} = window.${property};`);
    }
    return lines;
}

function createForcedExposureLines(
    specs: Set<string>,
    forcedDependencyMap: Map<string, ImportDetails>
): string[] {
    const lines = new Set<string>();
    specs.forEach((spec) => {
        const config = FORCED_DEPENDENCIES[spec];
        if (!config) return;
        const detail = ensureForcedDetail(forcedDependencyMap.get(spec), spec);
        if (detail.defaultImport) {
            const property = config.globalDefault ?? detail.defaultImport;
            lines.add(
                `if (typeof window !== 'undefined' && typeof ${detail.defaultImport} !== 'undefined') { window.${property} = ${detail.defaultImport}; }`
            );
        }
        if (detail.namedImports) {
            detail.namedImports.forEach(({ imported, local }) => {
                const property = config.globalNamed?.[imported] ?? imported;
                lines.add(
                    `if (typeof window !== 'undefined' && typeof ${local} !== 'undefined') { window.${property} = ${local}; }`
                );
            });
        }
        if (detail.namespaceImport) {
            const property = config.globalNamespace ?? detail.namespaceImport;
            lines.add(
                `if (typeof window !== 'undefined' && typeof ${detail.namespaceImport} !== 'undefined') { window.${property} = ${detail.namespaceImport}; }`
            );
        }
    });
    return Array.from(lines);
}

/**
 * Load the global styles CSS content for inlining
 * @returns {Promise<string|null>} CSS content or null if not found
 */
async function loadGlobalStylesContent(): Promise<string | null> {
    try {
        const fs = await import('fs/promises');
        const path = await import('path');
        const { fileURLToPath } = await import('url');
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        
        // Try multiple possible paths (handles both dev and build contexts)
        const possiblePaths = [
            path.join(__dirname, '../modules-compiled/styles.bundle.css'),  // From src/lib
            path.join(__dirname, '../../src/modules-compiled/styles.bundle.css'),  // From dist/
            path.join(process.cwd(), 'src/modules-compiled/styles.bundle.css'),  // From project root
        ];
        
        // Try each path until we find the file
        for (const tryPath of possiblePaths) {
            try {
                const content = await fs.readFile(tryPath, 'utf8');
                if (content && content.trim().length > 0) {
                    return content;
                }
            } catch {
                // Try next path
            }
        }
        
        return null;
    } catch (error) {
        console.error('[Lucid Bundle Builder] Failed to load global styles:', error);
        return null;
    }
}

interface BuildStylesBundleInput {
    generatedAt: string;
    siteId?: string;
}

/**
 * Build the global styles bundle from the compiled styles.bundle.css file
 * NOTE: DEPRECATED - CSS is now inlined into global.js instead
 * This function always returns null to disable separate styles bundle
 */
async function buildStylesBundle({
    generatedAt,
    siteId,
}: BuildStylesBundleInput): Promise<BuiltBundleInfo | null> {
    // CSS is now inlined into global.js, so no separate styles bundle needed
    return null;
}

/**
 * Build individual module bundles for emergency fallback loading
 * These are standalone versions of each module that can be loaded independently
 */
interface BuildModuleBundlesInput {
    decision: BundleDecision;
    registry: ModuleRegistry;
    generatedAt: string;
    siteId?: string;
}

async function buildModuleBundles({
    decision,
    registry,
    generatedAt,
    siteId,
}: BuildModuleBundlesInput): Promise<Map<string, BuiltBundleInfo>> {
    const moduleBundles = new Map<string, BuiltBundleInfo>();
    
    // Collect all unique modules from global and page bundles
    const allModules = new Set<string>();
    decision.globalModules.forEach(module => allModules.add(module));
    for (const modules of decision.pageSpecificModules.values()) {
        modules.forEach(module => allModules.add(module));
    }
    
    console.log(`[Bundle Builder] Building ${allModules.size} individual module bundles for emergency fallback`);
    
    // Build each module as a standalone bundle
    for (const moduleName of allModules) {
        const source = registry.getModuleSource(moduleName);
        if (!source) {
            console.warn(`[Bundle Builder] Missing source for module "${moduleName}" — skipping individual bundle.`);
            continue;
        }
        
        const { cleanedSource, imports } = stripImports(source);
        const importsSection = imports.length > 0 
            ? `${imports.map(i => i.statement).join('\n')}\n\n` 
            : '';
        
        const header = createBundleHeader({
            displayName: `Lucid Module: ${moduleName}`,
            modules: [moduleName],
            generatedAt,
            siteId,
        });
        
        const footer = `\n// Module ready: ${moduleName}\nif (${DEV_LOG_GUARD}) { console.log('[Lucid] Loaded standalone module: ${moduleName}'); }`;
        
        const content = `${DEV_MODE_GUARD}\n${header}\n${importsSection}${cleanedSource}\n${footer}\n`;
        const size = getStringSize(content);
        const hash = await computeContentHash(content);
        
        moduleBundles.set(moduleName, {
            content,
            modules: [moduleName],
            size,
            hash,
            moduleHashes: { [moduleName]: hash },
        });
    }
    
    console.log(`[Bundle Builder] Successfully built ${moduleBundles.size} individual module bundles`);
    
    return moduleBundles;
}

function getStringSize(content: string): number {
    if (typeof Blob !== 'undefined') {
        return new Blob([content]).size;
    }

    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(content).length;
    }

    if (typeof Buffer !== 'undefined') {
        return Buffer.byteLength(content, 'utf8');
    }

    return content.length;
}
const DEV_MODE_GUARD = `(function __lucidDevGuard__(){
    try {
        if (typeof window === 'undefined') return;
        var params = new URLSearchParams(window.location.search || '');
        var isDev = ['dev', 'development', 'local'].some(function (key) {
            return params.has(key) && params.get(key) !== 'false';
        });
        if (isDev) {
            var scriptSrc = (document.currentScript && document.currentScript.src) || '(inline)';
            console.log('[Lucid] Dev mode detected, skipping bundle execution:', scriptSrc);
            return;
        }
    } catch (guardError) {
        // Fail open: allow bundle execution if guard errors.
    }
})();`;
