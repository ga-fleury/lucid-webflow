/**
 * Public R2 Script Bucket Endpoint
 *
 * GET: Fetches bundled scripts from R2 storage and serves them with proper caching headers.
 * PUT: Stores bundled scripts in R2 storage (requires authentication).
 *
 * GET Usage: /api/script-bucket?scriptName={scriptName}
 * PUT Usage: /api/script-bucket?scriptName={scriptName} (with script content in body)
 */

import type { APIRoute } from 'astro';
import type { R2Bucket, R2Object } from '@cloudflare/workers-types';
import { validateSessionFromRequest } from '../../lib/auth-simple.ts';

// Required for Webflow Cloud edge runtime
export const config = {
    runtime: "edge",
};

export const GET: APIRoute = async ({ url, locals }) => {
    try {
        // Get query parameters
        const scriptName = url.searchParams.get('scriptName');

        if (!scriptName) {
            return new Response('Missing required parameter: scriptName', {
                status: 400,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        console.log(`[R2 Scripts] Fetching script: ${scriptName}`);

        // Get R2 bucket from environment
        const env = (locals as any).runtime?.env;
        if (!env || !env.WEBFLOW_SCRIPTS) {
            console.error('[R2 Scripts] R2 bucket not configured in environment');
            return new Response('Storage not configured', {
                status: 503,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        const bucket = env.WEBFLOW_SCRIPTS as R2Bucket;

        // Construct the storage key
        // Format: scripts/{siteId}/{scriptName}
        const storageKey = `${scriptName}`;
        console.log(`[R2 Scripts] Storage key: ${storageKey}`);

        // Fetch the object from R2
        const object = await bucket.get(storageKey);

        if (!object) {
            console.warn(`[R2 Scripts] Script not found: ${storageKey}`);
            return new Response(`Script not found: ${scriptName}`, {
                status: 404,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Get the script content using object.body for proper streaming
        const scriptContent = await object.text();
        console.log(`[R2 Scripts] Retrieved script, size: ${scriptContent.length} bytes`);

        // Extract metadata from the object
        const metadata = object.customMetadata || {};
        const version = metadata.version || '1.0.0';
        const contentType = object.httpMetadata?.contentType || 'application/javascript';

        // Generate ETag for caching
        const etag = `"${object.etag || `${scriptName}-${version}-${scriptContent.length}`}"`;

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

        // Return the script with caching headers
        return new Response(scriptContent, {
            status: 200,
            headers: {
                'Content-Type': `${contentType}; charset=utf-8`,
                'Cache-Control': 'public, max-age=31536000, immutable', // 1 year cache
                'ETag': etag,
                'X-Content-Type-Options': 'nosniff',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, OPTIONS',
                'X-Script-Version': version,
                'X-Script-Size': String(scriptContent.length),
                'X-Storage-Key': storageKey,
                'X-Script-Name': scriptName
            }
        });

    } catch (error: any) {
        console.error('[R2 Scripts] Error fetching script:', error);
        return new Response(`Error fetching script: ${error.message}`, {
            status: 500,
            headers: {
                'Content-Type': 'text/plain',
                'Access-Control-Allow-Origin': '*'
            }
        });
    }
};

export const PUT: APIRoute = async ({ request, url, locals }) => {
    try {
        // Validate authentication for PUT operations
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response('Authentication required', {
                status: 401,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Get query parameters
        const scriptName = url.searchParams.get('scriptName');
        const version = url.searchParams.get('version') || '1.0.0';

        if (!scriptName) {
            return new Response('Missing required parameter: scriptName', {
                status: 400,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        console.log(`[R2 Scripts] Storing script: ${scriptName}, version: ${version}`);

        // Get R2 bucket from environment
        const env = (locals as any).runtime?.env;
        if (!env || !env.WEBFLOW_SCRIPTS) {
            console.error('[R2 Scripts] R2 bucket not configured in environment');
            return new Response('Storage not configured', {
                status: 503,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        const bucket = env.WEBFLOW_SCRIPTS as R2Bucket;

        // Get script content from request body
        if (!request.body) {
            return new Response('Script content required in request body', {
                status: 400,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        const scriptContent = await request.text();
        if (!scriptContent.trim()) {
            return new Response('Script content cannot be empty', {
                status: 400,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Storage key is just the script name
        const storageKey = scriptName;
        console.log(`[R2 Scripts] Storage key: ${storageKey}`);
        console.log(`[R2 Scripts] Script size: ${scriptContent.length} bytes`);

        // Store the script in R2 with metadata
        const result = await bucket.put(storageKey, scriptContent, {
            httpMetadata: {
                contentType: 'application/javascript'
            },
            customMetadata: {
                version: version,
                uploadedAt: new Date().toISOString(),
                uploadedBy: session.userEmail || 'unknown',
                size: String(scriptContent.length)
            }
        });

        if (result) {
            console.log(`[R2 Scripts] Successfully stored script: ${result.key}`);
            return new Response(
                JSON.stringify({
                    success: true,
                    message: 'Script uploaded successfully',
                    key: result.key,
                    size: result.size,
                    version: result.version,
                    uploadedAt: result.uploaded,
                    etag: result.etag
                }),
                {
                    status: 201,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*'
                    }
                }
            );
        } else {
            return new Response('Upload failed due to precondition', {
                status: 412,
                headers: {
                    'Content-Type': 'text/plain',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

    } catch (error: any) {
        console.error('[R2 Scripts] Error storing script:', error);
        return new Response(`Error storing script: ${error.message}`, {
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
            'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Max-Age': '86400', // 24 hours
        }
    });
};