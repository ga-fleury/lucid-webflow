import type { APIRoute } from 'astro';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { deleteBlobFile, uploadTextFileToBlob } from '@/lib/vercel-blob.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUTPUT_PATH = join(process.cwd(), 'public', 'data', 'lucid-search.json');
const STAGE_PATH = 'lucid-stage/data/search.json';
const PRODUCTION_PATH = 'lucid/data/search.json';

interface PublishRequestBody {
    environment?: 'stage' | 'production';
}

type PublishResponse = {
    success: boolean;
    environment: 'stage' | 'production';
    url: string;
    path: string;
    size: number;
};

type ErrorResponse = {
    success: false;
    error: string;
};

export const config = {
    runtime: 'node',
};

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const session = validateSessionFromRequest(request);
        if (!session?.accessToken) {
            return jsonResponse<ErrorResponse>(
                {
                    success: false,
                    error: 'Authentication required',
                },
                401
            );
        }

        const body = (await request.json().catch(() => ({}))) as PublishRequestBody;
        const environment = body.environment ?? 'stage';

        if (environment !== 'stage' && environment !== 'production') {
            return jsonResponse<ErrorResponse>(
                {
                    success: false,
                    error: 'Environment must be "stage" or "production"',
                },
                400
            );
        }

        const env =
            (locals as any)?.runtime?.env ??
            (typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined) ??
            process.env;

        const blobToken =
            env?.VERCEL_BLOB_RW_TOKEN ??
            (typeof process !== 'undefined' ? process.env?.VERCEL_BLOB_RW_TOKEN : undefined);

        if (!blobToken) {
            return jsonResponse<ErrorResponse>(
                {
                    success: false,
                    error: 'VERCEL_BLOB_RW_TOKEN is not configured',
                },
                500
            );
        }

        const fileContent = await readFile(OUTPUT_PATH, 'utf8').catch(() => null);

        if (!fileContent) {
            return jsonResponse<ErrorResponse>(
                {
                    success: false,
                    error: `Search data file not found at ${OUTPUT_PATH}. Generate data first.`,
                },
                400
            );
        }

        const targetPath = environment === 'production' ? PRODUCTION_PATH : STAGE_PATH;

        try {
            await deleteBlobFile({ token: blobToken, pathname: targetPath });
        } catch (error) {
            console.warn('[admin/search/publish] Failed to delete existing blob', targetPath, error);
        }

        const uploadResult = await uploadTextFileToBlob({
            token: blobToken,
            pathname: targetPath,
            content: fileContent,
            contentType: 'application/json; charset=utf-8',
        });

        const payload: PublishResponse = {
            success: true,
            environment,
            url: uploadResult.url,
            path: targetPath,
            size: uploadResult.size,
        };

        return jsonResponse({ success: true, data: payload }, 200);
    } catch (error) {
        console.error('[admin/search/publish] Unhandled error', error);
        return jsonResponse<ErrorResponse>(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error publishing search data',
            },
            500
        );
    }
};

function jsonResponse<T>(body: T, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}


