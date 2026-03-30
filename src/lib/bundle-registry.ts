import { toKebabCase, toCamelCase } from './utils/utils.ts'

/**
 * Bundle Registry - Build-time bundled module source code registry using import.meta.glob
 * This file provides pre-bundled module source code at build time for edge runtime compatibility
 */

// Import all bundled module files as raw text at build time
// Vite's import.meta.glob with eager and query options loads files synchronously as strings
type ImportMetaWithGlob = ImportMeta & {
    glob?: (pattern: string, options: Record<string, unknown>) => Record<string, unknown>;
};

let bundles: Record<string, unknown> = {};
try {
    bundles = import.meta.glob('../modules-compiled/*.bundle.js', {
        eager: true,
        query: '?raw',
        import: 'default',
    });
} catch (error) {
    console.warn('[bundle-registry] import.meta.glob unavailable; continuing with empty registry.');
}

function generateBundleAliases(moduleName: string): string[]
{
    const aliases: Set<string> = new Set()

    // Always add the original name
    aliases.add(moduleName)

    // Add lowercase version
    aliases.add(moduleName.toLowerCase())

    // Detect naming pattern and generate variants
    if (moduleName.includes('-'))
    {
        // kebab-case input: generate camelCase
        const camelCase = toCamelCase(moduleName)
        aliases.add(camelCase)
        aliases.add(camelCase.toLowerCase())
    }
    else if (/[A-Z]/.test(moduleName))
    {
        // Contains uppercase letters (both PascalCase and camelCase)
        const kebabCase = toKebabCase(moduleName)
        aliases.add(kebabCase)

        // If it starts with uppercase (PascalCase), also add camelCase version
        if (/^[A-Z]/.test(moduleName))
        {
            const camelCase = moduleName.charAt(0).toLowerCase() + moduleName.slice(1)
            aliases.add(camelCase)
            aliases.add(camelCase.toLowerCase())
        }
    }

    return Array.from(aliases)
}

// Build the bundle registry from the glob imports
const bundleRegistry: Record<string, string> = {}

// Process the glob results to create a clean module name -> bundle source mapping
for (const [path, content] of Object.entries(bundles))
{
    // Extract module name from path (e.g., '../modules-compiled/banner.bundle.js' -> 'banner')
    const match = path.match(/\/([^\/]+)\.bundle\.js$/)
    if (!match) continue

    const moduleName = match[1]

    if (moduleName && typeof content === 'string')
    {
        // Generate all possible aliases for this bundle
        const aliases = generateBundleAliases(moduleName)

        // Register the bundle under all its aliases
        for (const alias of aliases)
        {
            bundleRegistry[alias] = content
        }
    }
}

// Get bundled module source code by name
export function getBundledModuleSource(moduleName: string): string | null
{
    // First try exact match
    if (bundleRegistry[moduleName])
    {
        return bundleRegistry[moduleName]
    }

    // Try lowercase
    if (bundleRegistry[moduleName.toLowerCase()])
    {
        return bundleRegistry[moduleName.toLowerCase()]
    }

    // Try other variants
    const aliases = generateBundleAliases(moduleName)
    for (const alias of aliases)
    {
        if (bundleRegistry[alias])
        {
            return bundleRegistry[alias]
        }
    }

    return null
}

// Get all available bundled module names (returns only the primary names, not aliases)
export function getAvailableBundles(): string[]
{
    const primaryNames = new Set<string>()

    // Collect all unique module names by checking the original file names
    for (const [path] of Object.entries(bundles))
    {
        const match = path.match(/\/([^\/]+)\.bundle\.js$/)
        if (match)
        {
            primaryNames.add(match[1])
        }
    }

    return Array.from(primaryNames)
}

// Check if a bundled module exists
export function hasBundledModule(moduleName: string): boolean
{
    const aliases = generateBundleAliases(moduleName)
    for (const alias of aliases)
    {
        if (alias in bundleRegistry)
        {
            return true
        }
    }
    return false
}

// Get bundle registry for debugging
export function getBundleRegistry(): Record<string, string>
{
    return bundleRegistry
}

// Log available bundles for debugging
console.log('Bundle Registry initialized with bundles:', getAvailableBundles())
