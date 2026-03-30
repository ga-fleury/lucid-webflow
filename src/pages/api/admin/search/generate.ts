import type { APIRoute } from 'astro';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { generateSearchData } from '@/lib/search-data.ts';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUTPUT_DIR = join(process.cwd(), 'public', 'data');
const OUTPUT_FILENAME = 'lucid-search.json';

type JsonResponse<T> = {
    success: boolean;
    data?: T;
    error?: string;
};

export const config = {
    runtime: 'node',
};

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const session = validateSessionFromRequest(request);
        if (!session?.accessToken) {
            return jsonResponse({ success: false, error: 'Authentication required' }, 401);
        }

        const env =
            (locals as any)?.runtime?.env ??
            (typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined) ??
            process.env;

        const accessToken = session.accessToken ?? env?.WEBFLOW_SITE_API_TOKEN;
        const siteId = session.siteId ?? env?.WEBFLOW_SITE_ID;

        if (!accessToken) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Webflow API access token not available. Configure WEBFLOW_SITE_API_TOKEN.',
                },
                500
            );
        }

        console.log('[search/generate] resolved siteId for page crawl', siteId);

        const resolvedSiteId =
            typeof siteId === 'string' && siteId.trim()
                ? siteId.trim()
                : typeof (import.meta as any)?.env?.WEBFLOW_SITE_ID === 'string' &&
                      (import.meta as any).env.WEBFLOW_SITE_ID.trim()
                    ? (import.meta as any).env.WEBFLOW_SITE_ID.trim()
                    : typeof process.env?.WEBFLOW_SITE_ID === 'string' && process.env.WEBFLOW_SITE_ID.trim()
                        ? process.env.WEBFLOW_SITE_ID.trim()
                        : undefined;

        console.log('[search/generate] resolved siteId for page crawl', resolvedSiteId);

        const result = await generateSearchData(accessToken, {
            siteId: resolvedSiteId,
        });
        const absolutePath = join(OUTPUT_DIR, OUTPUT_FILENAME);

        await mkdir(OUTPUT_DIR, { recursive: true });
        const compactJson = JSON.stringify(result.items);
        await writeFile(absolutePath, compactJson, 'utf8');

        const payload = {
            items: result.items,
            summary: result.summary,
            file: {
                path: absolutePath,
                relative: `/data/${OUTPUT_FILENAME}`,
                size: Buffer.byteLength(compactJson, 'utf8'),
            },
        };

        return jsonResponse({ success: true, data: payload }, 200);
    } catch (error) {
        console.error('[admin/search/generate] Unhandled error', error);
        return jsonResponse(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error generating search data',
            },
            500
        );
    }
};

function jsonResponse<T>(body: JsonResponse<T>, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}


