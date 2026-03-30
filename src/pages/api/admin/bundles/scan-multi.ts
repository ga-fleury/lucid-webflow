import type { APIRoute } from 'astro';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { scanAllPages, scanMultiplePages, MultiRouteScannerError } from '@/lib/multi-route-scanner.ts';
import { serializeModuleUsageAnalysis } from '@/lib/utils/bundle-serialization.ts';

export const config = {
    runtime: 'edge',
};

interface ScanRequest {
    siteId?: string;
    pageIds?: string[];
    all?: boolean;
    concurrency?: number;
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const { siteId, pageIds = [], all = false, concurrency = 4 } = (await request.json()) as ScanRequest;

        if (!siteId) {
            return jsonResponse({ success: false, error: 'siteId is required' }, 400);
        }

        const session = validateSessionFromRequest(request);
        const env = (locals as any)?.runtime?.env as {
            WEBFLOW_SITE_API_TOKEN?: string;
            WEBFLOW_SITE_URL?: string;
            WEBFLOW_SITE_URL_PROD?: string;
        } | undefined;
        const accessToken = session?.accessToken ?? env?.WEBFLOW_SITE_API_TOKEN;
        console.log('[scan-multi] access token available:', !!accessToken);

        if (!accessToken) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Authentication required. Provide a Webflow access token or configure WEBFLOW_SITE_API_TOKEN.',
                },
                401
            );
        }

        if (!all && pageIds.length === 0) {
            return jsonResponse({ success: false, error: 'pageIds is required when all is false' }, 400);
        }

        const baseUrlOverride =
            env?.WEBFLOW_SITE_URL_PROD?.trim() ||
            env?.WEBFLOW_SITE_URL?.trim() ||
            undefined;

        const analysis = all
            ? await scanAllPages(accessToken, siteId, { concurrency, baseUrl: baseUrlOverride })
            : await scanMultiplePages(accessToken, siteId, pageIds, { concurrency, baseUrl: baseUrlOverride });

        const serialized = serializeModuleUsageAnalysis(analysis);

        return jsonResponse({
            success: true,
            siteId,
            analysis: serialized,
        });
    } catch (error) {
        console.error('[scan-multi] error:', error);
        if (error instanceof MultiRouteScannerError) {
            return jsonResponse({ success: false, error: error.message }, 400);
        }
        return jsonResponse({ success: false, error: 'Unexpected error while scanning pages.' }, 500);
    }
};

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}
