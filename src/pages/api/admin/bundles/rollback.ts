import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { getManifest, setLatestManifest } from '@/lib/manifest-manager.ts';
import { serializeManifest } from '@/lib/utils/bundle-serialization.ts';

export const config = {
    runtime: 'edge',
};

interface RollbackRequest {
    siteId?: string;
    version?: string;
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const body = (await request.json()) as RollbackRequest;
        const { siteId, version } = body;

        if (!siteId || !version) {
            return jsonResponse({ success: false, error: 'siteId and version are required' }, 400);
        }

        const session = validateSessionFromRequest(request);
        if (!session?.accessToken) {
            return jsonResponse({ success: false, error: 'Authentication required' }, 401);
        }

        const env = (locals as any)?.runtime?.env as { WEBFLOW_SCRIPTS?: R2Bucket } | undefined;
        const bucket = env?.WEBFLOW_SCRIPTS;
        if (!bucket) {
            return jsonResponse({ success: false, error: 'R2 bucket WEBFLOW_SCRIPTS not configured' }, 500);
        }

        const manifest = await getManifest(version, bucket);
        if (manifest.siteId !== siteId) {
            return jsonResponse({ success: false, error: 'Manifest siteId mismatch' }, 400);
        }

        await setLatestManifest(manifest, bucket);

        return jsonResponse({
            success: true,
            siteId,
            version,
            manifest: serializeManifest(manifest),
        });
    } catch (error) {
        console.error('[rollback-bundles] error:', error);
        return jsonResponse({ success: false, error: String(error) }, 500);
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
