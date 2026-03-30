import {toKebabCase, toCamelCase} from "@/lib/utils/utils.ts";
/**
 * Module Registry - Build-time module source code registry using import.meta.glob
 * This file provides module source code at build time for edge runtime compatibility
 */

// Import all compiled module files as raw text at build time
// Vite's import.meta.glob with eager and query options loads files synchronously as strings
const modules = import.meta.glob('../modules-compiled/*.js', {
    eager: true,
    query: '?raw',
    import: 'default'
});

function generateAliases(moduleName: string): string[] {
    const aliases: Set<string> = new Set();
    
    // Always add the original name (lowercase)
    aliases.add(moduleName.toLowerCase());
    
    // Detect naming pattern and generate variants
    if (moduleName.includes('-')) {
        // kebab-case input: generate camelCase and lowercase
        const camelCase = toCamelCase(moduleName);
        aliases.add(camelCase);
        aliases.add(camelCase.toLowerCase());
    } else if (/[A-Z]/.test(moduleName)) {
        // Contains uppercase letters (both PascalCase and camelCase)
        const kebabCase = toKebabCase(moduleName);
        aliases.add(kebabCase);
        
        // If it starts with uppercase (PascalCase), also add camelCase version
        if (/^[A-Z]/.test(moduleName)) {
            const camelCase = moduleName.charAt(0).toLowerCase() + moduleName.slice(1);
            aliases.add(camelCase);
            aliases.add(camelCase.toLowerCase());
        }
    }
    
    return Array.from(aliases);
}

// Build the module registry from the glob imports
const moduleRegistry: Record<string, string> = {};

// Process the glob results to create a clean module name -> source mapping
for (const [path, content] of Object.entries(modules)) {
    // Extract module name from path (e.g., '../modules-compiled/banner.js' -> 'banner')
    const moduleName = path
        .split('/')
        .pop()
        ?.replace(/\.js$/, '') || '';
    
    if (moduleName && typeof content === 'string') {
        // Generate all possible aliases for this module
        const aliases = generateAliases(moduleName);
        
        // Register the module under all its aliases
        for (const alias of aliases) {
            moduleRegistry[alias] = content;
        }
    }
}

// Get module source code by name
export function getModuleSource(moduleName: string): string | null {
    return moduleRegistry[moduleName.toLowerCase()] || null;
}

// Get all available module names (returns only the primary names, not aliases)
export function getAvailableModules(): string[] {
    const primaryNames = new Set<string>();
    
    // Collect all unique module names by checking the original file names
    for (const [path] of Object.entries(modules)) {
        const moduleName = path
            .split('/')
            .pop()
            ?.replace(/\.js$/, '') || '';
        
        if (moduleName) {
            primaryNames.add(moduleName);
        }
    }
    
    return Array.from(primaryNames);
}

// Check if a module exists
export function hasModule(moduleName: string): boolean {
    return moduleName.toLowerCase() in moduleRegistry;
}

// Get module registry for debugging
export function getModuleRegistry(): Record<string, string> {
    return moduleRegistry;
}

// Log available modules for debugging
console.log('Module Registry initialized with modules:', getAvailableModules());