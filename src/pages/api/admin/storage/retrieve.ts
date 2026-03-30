import type { APIRoute } from 'astro';
import { resolveBucket } from './_bucket-utils';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request, locals }) => {
    try {
        // Get the object key from the query parameter
        const url = new URL(request.url);
        const key = url.searchParams.get('key');
        const requestedBucket = url.searchParams.get('bucket');

        // Get the R2 bucket binding from locals runtime env
        const env = (locals as any).runtime.env;
        const { bucket, binding } = resolveBucket(env, requestedBucket);

        if (!bucket) {
            return new Response(
                JSON.stringify({ error: `${binding} bucket not configured` }),
                {
                    status: 500,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        if (!key) {
            return new Response(
                JSON.stringify({ error: 'Object key is required. Use ?key=your-object-key' }),
                {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Get the object from the R2 bucket
        const object = await bucket.get(key);

        if (!object) {
            return new Response(
                JSON.stringify({ error: `Object not found: ${key}` }),
                {
                    status: 404,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Return the object with appropriate headers
        return new Response(object.body, {
            headers: {
                'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
                'Content-Length': object.size.toString(),
                'ETag': object.etag,
                'Cache-Control': object.httpMetadata?.cacheControl || 'public, max-age=3600',
                'Content-Disposition': `inline; filename="${key.split('/').pop()}"`,
                'X-R2-Bucket': binding,
            }
        });

    } catch (error: any) {
        console.error('R2 retrieval error:', error);
        return new Response(
            JSON.stringify({
                error: 'Failed to retrieve object from R2',
                details: error.message
            }),
            {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
};
