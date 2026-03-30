import type { APIRoute } from 'astro';
import { validateSession } from '@/lib/auth-simple.ts';

export const config = { runtime: "edge" };

// Simple JavaScript minifier (basic implementation for edge runtime compatibility)
function minifyJavaScript(code: string): string {
    return code
        // Remove comments
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        // Remove unnecessary whitespace
        .replace(/\s+/g, ' ')
        .replace(/;\s*}/g, '}')
        .replace(/{\s*/g, '{')
        .replace(/}\s*/g, '}')
        .replace(/,\s*/g, ',')
        .replace(/:\s*/g, ':')
        .replace(/;\s*/g, ';')
        // Remove spaces around operators
        .replace(/\s*([=+\-*/%<>!&|^~?:;,{}()[\]])\s*/g, '$1')
        .trim();
}

// Extract and process script tags and imports
function processCodeContent(rawCode: string): {
    processedCode: string;
    imports: string[];
    scripts: string[];
    hasImports: boolean;
    hasInlineScripts: boolean;
} {
    const imports: string[] = [];
    const scripts: string[] = [];
    
    // Extract import statements
    const importRegex = /import\s+(?:.*?\s+from\s+)?['"`]([^'"`]+)['"`]\s*;?/g;
    let importMatch;
    while ((importMatch = importRegex.exec(rawCode)) !== null) {
        imports.push(importMatch[0]);
    }
    
    // Extract script tags
    const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
    let scriptMatch;
    while ((scriptMatch = scriptRegex.exec(rawCode)) !== null) {
        scripts.push(scriptMatch[1]);
    }
    
    // Remove import statements and script tags from the raw code
    let processedCode = rawCode
        .replace(importRegex, '')
        .replace(scriptRegex, '');
    
    // If we have scripts, add them to the processed code
    if (scripts.length > 0) {
        processedCode = scripts.join('\n') + '\n' + processedCode;
    }
    
    return {
        processedCode: processedCode.trim(),
        imports,
        scripts,
        hasImports: imports.length > 0,
        hasInlineScripts: scripts.length > 0
    };
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const env = locals?.runtime?.env;
        if (!env) {
            return new Response(
                JSON.stringify({ error: 'Runtime environment not available' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // Parse request body
        const body = await request.json();
        const { code, options = {} } = body;

        if (!code || typeof code !== 'string') {
            return new Response(
                JSON.stringify({ error: 'Missing or invalid code parameter' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Extract session ID and validate
        const sessionId = request.headers.get('x-session-id') || 
                         new URL(request.url).searchParams.get('sessionId') ||
                         (() => {
                             const cookies = request.headers.get('cookie');
                             if (!cookies) return null;
                             const match = cookies.match(/webflow_session_data=([^;]+)/);
                             return match ? match[1] : null;
                         })();

        if (!sessionId) {
            return new Response(
                JSON.stringify({ error: 'Session required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        const session = validateSession(sessionId);
        if (!session) {
            return new Response(
                JSON.stringify({ error: 'Invalid or expired session' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Process the code content
        const processed = processCodeContent(code);
        
        // Bundle options
        const bundleOptions = {
            minify: options.minify !== false, // Default to true
            uglify: options.uglify !== false, // Default to true
            preserveImports: options.preserveImports === true, // Default to false
            wrapInIIFE: options.wrapInIIFE !== false, // Default to true
            ...options
        };

        let bundledCode = processed.processedCode;

        // Handle imports if present
        if (processed.hasImports && bundleOptions.preserveImports) {
            // Add import statements back if preserveImports is true
            bundledCode = processed.imports.join('\n') + '\n' + bundledCode;
        } else if (processed.hasImports) {
            // Convert imports to dynamic imports or script tags
            const importTags = processed.imports.map(imp => {
                const urlMatch = imp.match(/['"`]([^'"`]+)['"`]/);
                if (urlMatch) {
                    return `<script src="${urlMatch[1]}"></script>`;
                }
                return `<!-- ${imp} -->`;
            }).join('\n');
            
            bundledCode = importTags + '\n<script>\n' + bundledCode + '\n</script>';
        }

        // Minify if requested
        if (bundleOptions.minify && bundledCode) {
            bundledCode = minifyJavaScript(bundledCode);
        }

        // Wrap in IIFE if requested and not already wrapped in script tags
        if (bundleOptions.wrapInIIFE && !bundledCode.includes('<script')) {
            bundledCode = `(function(){${bundledCode}})();`;
        }

        // Generate bundle metadata
        const metadata = {
            originalSize: code.length,
            bundledSize: bundledCode.length,
            compressionRatio: ((code.length - bundledCode.length) / code.length * 100).toFixed(2),
            hasImports: processed.hasImports,
            hasInlineScripts: processed.hasInlineScripts,
            importsCount: processed.imports.length,
            scriptsCount: processed.scripts.length,
            bundledAt: new Date().toISOString()
        };

        return new Response(
            JSON.stringify({
                success: true,
                originalCode: code,
                bundledCode,
                metadata,
                processed,
                options: bundleOptions
            }),
            {
                status: 200,
                headers: {
                    "Content-Type": "application/json",
                    "Cache-Control": "no-cache"
                }
            }
        );

    } catch (error: any) {
        console.error('Failed to bundle code:', error);
        
        return new Response(
            JSON.stringify({
                error: error.message || 'Failed to bundle code',
                context: 'codeBundling'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};