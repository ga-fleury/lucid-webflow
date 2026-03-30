/**
 * Module CDN Endpoint
 *
 * Serves individual JavaScript modules as a CDN, bypassing Webflow's 50KB inline script limit.
 * Modules are served with proper caching headers and CORS support.
 *
 * Usage: /api/modules/banner.js
 */

import type { APIRoute } from 'astro';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

// Required for Webflow Cloud edge runtime
export const config = {
    runtime: "edge",
};

// Helper to get the modules directory path
function getModulesPath(): string {
    // In production, modules are in src/modules-compiled
    // We need to handle both development and production environments
    const baseDir = process.cwd();
    return join(baseDir, 'src', 'modules-compiled');
}

export const GET: APIRoute = async ({ params, url }) => {
    try {
        // Get module name from params (includes .js extension)
        const moduleParam = params.module;
        if (!moduleParam) {
            return new Response('Module name required', {
                status: 400,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Remove .js extension if present in the route param
        const moduleName = moduleParam.replace(/\.js$/, '');

        // Add .bundle.js extension for the actual file
        const moduleFileName = `${moduleName}.bundle.js`;
        const modulePath = join(getModulesPath(), moduleFileName);

        console.log(`[Module CDN] Serving module: ${moduleName}`);
        console.log(`[Module CDN] File path: ${modulePath}`);

        // Check if module file exists
        if (!existsSync(modulePath)) {
            console.error(`[Module CDN] Module not found: ${moduleName}`);
            return new Response(`Module '${moduleName}' not found`, {
                status: 404,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Read the module file
        const moduleContent = await readFile(modulePath, 'utf-8');

        // Get version from query params for cache busting
        const version = url.searchParams.get('v') || '1.0.0';

        // Calculate a simple hash for ETag (just for cache validation)
        const etag = `"${moduleName}-${version}-${moduleContent.length}"`;

        // Check if client has cached version (If-None-Match)
        const ifNoneMatch = url.searchParams.get('if-none-match');
        if (ifNoneMatch === etag) {
            return new Response(null, {
                status: 304, // Not Modified
                headers: {
                    'ETag': etag,
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Prepare the module with a header comment
        const responseContent = `/**
 * Lucid Framework Module: ${moduleName}
 * Version: ${version}
 * Served via CDN endpoint
 */
${moduleContent}`;

        // Return the module with proper headers
        return new Response(responseContent, {
            status: 200,
            headers: {
                'Content-Type': 'application/javascript; charset=utf-8',
                'Cache-Control': 'public, max-age=31536000, immutable', // 1 year cache
                'ETag': etag,
                'X-Content-Type-Options': 'nosniff',
                'Access-Control-Allow-Origin': '*', // Allow cross-origin requests
                'Access-Control-Allow-Methods': 'GET, OPTIONS',
                'X-Module-Name': moduleName,
                'X-Module-Version': version,
                'X-Module-Size': String(moduleContent.length)
            }
        });

    } catch (error: any) {
        console.error('[Module CDN] Error serving module:', error);
        return new Response(`Error serving module: ${error.message}`, {
            status: 500,
            headers: {
                'Content-Type': 'text/plain',
                'Access-Control-Allow-Origin': '*'
            }
        });
    }
};

// Handle OPTIONS requests for CORS preflight
export const OPTIONS: APIRoute = async () => {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400', // 24 hours
        }
    });
};