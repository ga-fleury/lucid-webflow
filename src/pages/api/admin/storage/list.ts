import type { APIRoute } from 'astro';
import { resolveBucket } from './_bucket-utils';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request, locals }) => {
    try {
        // Get query parameters for pagination
        const url = new URL(request.url);
        const requestedBucket = url.searchParams.get('bucket');
        const limit = parseInt(url.searchParams.get('limit') || '1000');
        const cursor = url.searchParams.get('cursor') || undefined;
        const prefix = url.searchParams.get('prefix') || undefined;

        // Get the R2 bucket binding from locals runtime env
        const env = (locals as any).runtime.env;
        const { bucket, binding } = resolveBucket(env, requestedBucket);

        console.log('[AdminStorageList] List request receive!', {
            requestedBucket,
            resolvedBinding: binding,
            hasBucket: !!bucket,
            envKeys: env ? Object.keys(env) : [],
            limit,
            cursor: cursor ?? null,
            prefix: prefix ?? null,
        });

        if (!bucket) {
            console.error('[AdminStorageList] Bucket not configured', {
                resolvedBinding: binding,
                requestedBucket,
            });
            return new Response(
                JSON.stringify({ error: `${binding} bucket not configured` }),
                {
                    status: 500,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // List objects in the bucket
        const listed = await bucket.list({
            limit: limit,
            cursor: cursor,
            prefix: prefix
        });

        // Format the response with useful information
        const objects = listed.objects.map(obj => ({
            key: obj.key,
            size: obj.size,
            uploaded: obj.uploaded.toISOString(),
            httpMetadata: obj.httpMetadata,
            etag: obj.etag
        }));

        console.log('[AdminStorageList] List result', {
            count: objects.length,
            truncated: listed.truncated,
            cursor: listed.cursor ?? null,
            bucket: binding,
        });

        return new Response(
            JSON.stringify({
                success: true,
                objects: objects,
                truncated: listed.truncated,
                cursor: listed.cursor,
                delimitedPrefixes: listed.delimitedPrefixes,
                count: objects.length,
                bucket: binding
            }, null, 2),
            {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            }
        );

    } catch (error: any) {
        console.error('R2 list error:', error);
        return new Response(
            JSON.stringify({
                error: 'Failed to list objects from R2',
                details: error.message
            }),
            {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
};
