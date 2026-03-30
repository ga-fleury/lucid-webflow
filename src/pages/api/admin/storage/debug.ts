import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';
import { availableBucketBindings } from './_bucket-utils';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request, locals }) => {
    try {
        const env = (locals as any).runtime?.env;

        const debug: Record<string, unknown> = {
            hasLocals: !!locals,
            hasRuntime: !!(locals as any).runtime,
            hasEnv: !!env,
            envKeys: env ? Object.keys(env) : [],
            bucketBindings: availableBucketBindings.map(binding => ({
                binding,
                configured: !!env?.[binding],
                type: env?.[binding] ? typeof env[binding as keyof typeof env] : 'undefined',
            })),
        };

        // Try to list if any bucket exists
        for (const binding of availableBucketBindings) {
            const bucket = env?.[binding] as R2Bucket | undefined;
            if (!bucket) continue;

            try {
                const listed = await bucket.list({ limit: 10 });
                debug[`listResult:${binding}`] = {
                    success: true,
                    objectCount: listed.objects.length,
                    truncated: listed.truncated,
                    objects: listed.objects.map(obj => ({
                        key: obj.key,
                        size: obj.size,
                        uploaded: obj.uploaded.toISOString()
                    }))
                };
            } catch (listError: any) {
                debug[`listResult:${binding}`] = {
                    success: false,
                    error: listError.message,
                    stack: listError.stack
                };
            }
        }

        return new Response(
            JSON.stringify(debug, null, 2),
            {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            }
        );

    } catch (error: any) {
        return new Response(
            JSON.stringify({
                error: 'Debug endpoint failed',
                message: error.message,
                stack: error.stack
            }, null, 2),
            {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
};
