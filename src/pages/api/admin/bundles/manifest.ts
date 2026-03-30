import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import {
    getLatestManifest,
    getManifest,
    listManifestVersions,
} from '@/lib/manifest-manager.ts';
import { serializeManifest } from '@/lib/utils/bundle-serialization.ts';

export const config = {
    runtime: 'edge',
};

export const GET: APIRoute = async ({ request, locals, url }) => {
    try {
        const session = validateSessionFromRequest(request);
        if (!session?.accessToken) {
            return jsonResponse({ success: false, error: 'Authentication required' }, 401);
        }

        const env = (locals as any)?.runtime?.env as { WEBFLOW_SCRIPTS?: R2Bucket } | undefined;
        const bucket = env?.WEBFLOW_SCRIPTS;
        if (!bucket) {
            return jsonResponse({ success: false, error: 'R2 bucket WEBFLOW_SCRIPTS not configured' }, 500);
        }

        const mode = url.searchParams.get('mode');

        if (mode === 'list') {
            const versions = await listManifestVersions(bucket);
            return jsonResponse({ success: true, versions });
        }

        const version = url.searchParams.get('version') ?? undefined;
        const manifest = version ? await getManifest(version, bucket) : await getLatestManifest(bucket);
        const siteIdFilter = url.searchParams.get('siteId');

        if (siteIdFilter && manifest.siteId !== siteIdFilter) {
            return jsonResponse({ success: false, error: 'Manifest siteId mismatch' }, 400);
        }

        return jsonResponse({
            success: true,
            manifest: serializeManifest(manifest),
        });
    } catch (error) {
        console.error('[manifest-endpoint] error:', error);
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
