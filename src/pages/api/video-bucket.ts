/**
 * Public Videos R2 Bucket Endpoint
 *
 * GET: Fetches video assets from the VIDEO R2 storage bucket.
 * Usage: /api/video-bucket?key={objectKey}
 */

import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';

// Required for Webflow Cloud edge runtime
export const config = {
    runtime: 'edge',
};

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
    'Access-Control-Max-Age': '86400',
};

export const GET: APIRoute = async ({ url, locals, request }) => {
    try {
        const key = url.searchParams.get('key');

        if (!key) {
            return new Response('Missing required parameter: key', {
                status: 400,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'text/plain',
                },
            });
        }

        const env = (locals as any).runtime?.env;

        console.log('[R2 Videos] Fetch request received', {
            key,
            hasEnv: !!env,
            envKeys: env ? Object.keys(env) : [],
            hasVideoBinding: !!env?.VIDEO,
        });

        if (!env?.VIDEO) {
            console.error('[R2 Videos] VIDEO bucket not configured in environment');
            return new Response('Video storage not configured', {
                status: 503,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'text/plain',
                },
            });
        }

        const bucket = env.VIDEO as R2Bucket;
        const object = await bucket.get(key);

        if (!object || !object.body) {
            console.warn('[R2 Videos] Video not found', {
                key,
                size: object?.size ?? null,
                hasBody: !!object?.body,
            });
            return new Response(`Video not found: ${key}`, {
                status: 404,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'text/plain',
                },
            });
        }

        const httpMetadata = object.httpMetadata || {};
        const metadata = object.customMetadata || {};
        const contentType = httpMetadata.contentType || 'application/octet-stream';
        const etag = object.etag ? `"${object.etag}"` : `"${key}-${object.size ?? 'unknown'}"`;
        const ifNoneMatch = request.headers.get('if-none-match');

        if (etag && ifNoneMatch === etag) {
            return new Response(null, {
                status: 304,
                headers: {
                    ...CORS_HEADERS,
                    ETag: etag,
                    'Cache-Control': httpMetadata.cacheControl || 'public, max-age=86400',
                    'X-Storage-Key': key,
                },
            });
        }

        const headers = new Headers({
            ...CORS_HEADERS,
            'Content-Type': `${contentType}`,
            'Cache-Control': httpMetadata.cacheControl || 'public, max-age=86400',
            ETag: etag,
            'X-Storage-Key': key,
        });

        if (object.size != null) {
            headers.set('Content-Length', String(object.size));
        }

        if (metadata.originalName) {
            headers.set('X-Original-Filename', metadata.originalName);
        }

        return new Response(object.body, {
            status: 200,
            headers,
        });

    } catch (error: any) {
        console.error('[R2 Videos] Error fetching video:', error);
        return new Response(`Error fetching video: ${error.message}`, {
            status: 500,
            headers: {
                ...CORS_HEADERS,
                'Content-Type': 'text/plain',
            },
        });
    }
};

export const OPTIONS: APIRoute = async () =>
    new Response(null, {
        status: 204,
        headers: CORS_HEADERS,
    });
