/**
 * Cache Flush Admin API
 *
 * This endpoint allows authenticated admins to flush the CMS_CACHE KV storage.
 * Requires valid Webflow session authentication.
 *
 * Usage: POST /api/admin/flush-cache
 * Optional query params:
 *   - prefix: Flush only keys matching this prefix (e.g., 'cms:', 'ratelimit:')
 *   - collection: Flush only cache for specific collection (e.g., 'biomarkers')
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        // Validate session using the standardized function
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Authentication required'
                }),
                {
                    status: 401,
                    headers: { "Content-Type": "application/json" }
                }
            );
        }

        // Get environment
        const env = locals?.runtime?.env || import.meta.env;
        if (!env) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Runtime environment not available'
                }),
                {
                    status: 500,
                    headers: { "Content-Type": "application/json" }
                }
            );
        }

        // Check if KV storage is available
        const kv = env.CMS_CACHE;
        if (!kv) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'CMS_CACHE KV storage not configured'
                }),
                {
                    status: 500,
                    headers: { "Content-Type": "application/json" }
                }
            );
        }

        // Get query parameters for selective flushing
        const url = new URL(request.url);
        const prefix = url.searchParams.get('prefix');
        const collection = url.searchParams.get('collection');
        const siteId = env.WEBFLOW_SITE_ID;

        let deletedCount = 0;
        let keysToDelete: string[] = [];

        // Determine which keys to delete based on parameters
        if (collection && siteId) {
            // Flush specific collection cache
            const collectionPrefix = `cms:${siteId}:${collection}:`;

            // List all keys with this prefix
            const list = await kv.list({ prefix: collectionPrefix });
            keysToDelete = list.keys.map(k => k.name);

            // Delete all matching keys
            for (const key of keysToDelete) {
                await kv.delete(key);
                deletedCount++;
            }

            return new Response(
                JSON.stringify({
                    success: true,
                    message: `Flushed cache for collection '${collection}'`,
                    deletedKeys: deletedCount,
                    keys: keysToDelete
                }),
                {
                    status: 200,
                    headers: { "Content-Type": "application/json" }
                }
            );
        } else if (prefix) {
            // Flush keys with specific prefix
            const list = await kv.list({ prefix });
            keysToDelete = list.keys.map(k => k.name);

            for (const key of keysToDelete) {
                await kv.delete(key);
                deletedCount++;
            }

            return new Response(
                JSON.stringify({
                    success: true,
                    message: `Flushed cache with prefix '${prefix}'`,
                    deletedKeys: deletedCount,
                    keys: keysToDelete
                }),
                {
                    status: 200,
                    headers: { "Content-Type": "application/json" }
                }
            );
        } else {
            // Flush ALL cache keys
            const list = await kv.list();
            keysToDelete = list.keys.map(k => k.name);

            for (const key of keysToDelete) {
                await kv.delete(key);
                deletedCount++;
            }

            return new Response(
                JSON.stringify({
                    success: true,
                    message: 'Flushed entire CMS_CACHE KV storage',
                    deletedKeys: deletedCount,
                    warning: 'All cache and rate limit data has been cleared',
                    keys: keysToDelete
                }),
                {
                    status: 200,
                    headers: { "Content-Type": "application/json" }
                }
            );
        }

    } catch (error: any) {
        console.error('Cache flush error:', error);
        return new Response(
            JSON.stringify({
                success: false,
                error: 'Failed to flush cache',
                details: error.message
            }),
            {
                status: 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};

// Handle OPTIONS for CORS
export const OPTIONS: APIRoute = async () => {
    return new Response(null, {
        status: 204,
        headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400"
        }
    });
};
