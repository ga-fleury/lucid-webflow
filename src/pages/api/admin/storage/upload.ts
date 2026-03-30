import type { APIRoute } from 'astro';
import { resolveBucket } from './_bucket-utils';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    let debugInfo: Record<string, any> = {};

    try {
        // Parse the multipart form data
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const key = formData.get('key') as string;
        const requestedBucket = (formData.get('bucket') as string | null) ?? undefined;

        // Get the R2 bucket binding from locals runtime env
        const env = (locals as any).runtime.env;
        const { bucket, binding } = resolveBucket(env, requestedBucket);

        debugInfo = {
            requestedBucket: requestedBucket ?? null,
            resolvedBinding: binding,
            hasBucket: !!bucket,
            envKeys: env ? Object.keys(env) : [],
            key,
            fileName: file?.name ?? null,
            fileSize: file?.size ?? null,
            fileType: file?.type ?? null,
            timestamp: new Date().toISOString(),
        };

        console.log('[AdminStorageUpload] Upload request received', {
            requestedBucket,
            resolvedBinding: binding,
            hasBucket: !!bucket,
            envKeys: env ? Object.keys(env) : [],
            key,
            fileName: file?.name,
            fileSize: file ? file.size : null,
            fileType: file?.type
        });

        if (!bucket) {
            console.error('[AdminStorageUpload] Bucket not configured', {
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

        if (!file) {
            return new Response(
                JSON.stringify({ error: 'No file provided' }),
                {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        if (!key) {
            return new Response(
                JSON.stringify({ error: 'No key provided' }),
                {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Get file metadata
        const contentType = file.type || 'application/octet-stream';
        const fileBuffer = await file.arrayBuffer();

        // Upload to R2
        const putResult = await bucket.put(key, fileBuffer, {
            httpMetadata: {
                contentType: contentType,
            },
            customMetadata: {
                originalName: file.name,
                uploadedAt: new Date().toISOString()
            }
        });

        if (putResult) {
            debugInfo.r2Result = {
                key: putResult.key,
                size: putResult.size,
                etag: putResult.etag,
                version: putResult.version,
            };
        }

        if (putResult) {
            console.log('[AdminStorageUpload] R2 put success', {
                key: putResult.key,
                size: putResult.size,
                etag: putResult.etag,
                version: putResult.version,
                binding,
            });
        } else {
            console.warn('[AdminStorageUpload] R2 put returned no result', {
                key,
                binding,
            });
        }

        // Return success response
        return new Response(
            JSON.stringify({
                success: true,
                key: key,
                size: fileBuffer.byteLength,
                contentType: contentType,
                bucket: binding,
                message: 'File uploaded successfully',
                debug: debugInfo,
            }),
            {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            }
        );

    } catch (error: any) {
        console.error('[AdminStorageUpload] R2 upload error:', error);
        return new Response(
            JSON.stringify({
                error: 'Failed to upload file to R2',
                details: error.message,
                debug: debugInfo,
            }),
            {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
};
