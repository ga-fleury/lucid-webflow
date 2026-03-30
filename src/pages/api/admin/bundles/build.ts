import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';

import { validateSessionFromRequest } from '@/lib/auth-simple.ts';
import { buildBundles } from '@/lib/bundle-builder.ts';
import { composeManifest, generateTimestampVersion } from '@/lib/bundle-manifest-utils.ts';
import { decideBundleSplit, detectChanges } from '@/lib/bundle-decision-engine.ts';
import { getLatestManifest } from '@/lib/manifest-manager.ts';
import { scanAllPages, scanMultiplePages } from '@/lib/multi-route-scanner.ts';
import {
    serializeBuiltBundles,
    serializeManifest,
    serializeModuleUsageAnalysis,
} from '@/lib/utils/bundle-serialization.ts';
import type { ChangeDetectionResult } from '@/lib/types/bundle-types.ts';

export const config = {
    runtime: 'edge',
};

interface BuildRequest {
    siteId?: string;
    pageIds?: string[];
    all?: boolean;
    concurrency?: number;
    dryRun?: boolean;
    version?: string;
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const body = (await request.json()) as BuildRequest;
        const {
            siteId,
            pageIds = [],
            all = false,
            concurrency = 4,
            dryRun = false,
            version,
        } = body;

        if (!siteId) {
            return jsonResponse({ success: false, error: 'siteId is required' }, 400);
        }

        if (!all && pageIds.length === 0) {
            return jsonResponse({ success: false, error: 'pageIds is required when all is false' }, 400);
        }

        const session = validateSessionFromRequest(request);
        const env = (locals as any)?.runtime?.env as {
            WEBFLOW_SITE_API_TOKEN?: string;
            WEBFLOW_SITE_URL_PROD?: string;
            WEBFLOW_SITE_URL?: string;
            WEBFLOW_SITE_URL_PREVIEW?: string;
        } | undefined;
        const accessToken = session?.accessToken ?? env?.WEBFLOW_SITE_API_TOKEN;
        if (!accessToken) {
            return jsonResponse({ success: false, error: 'Authentication required' }, 401);
        }

        const baseUrlOverride =
            env?.WEBFLOW_SITE_URL_PROD?.trim() ||
            env?.WEBFLOW_SITE_URL?.trim() ||
            env?.WEBFLOW_SITE_URL_PREVIEW?.trim() ||
            undefined;

        const analysis = all
            ? await scanAllPages(accessToken, siteId, { concurrency, baseUrl: baseUrlOverride })
            : await scanMultiplePages(accessToken, siteId, pageIds, { concurrency, baseUrl: baseUrlOverride });

        const decision = decideBundleSplit(analysis);
        const bundles = await buildBundles(decision, undefined, {
            siteId,
            generatedAt: new Date().toISOString(),
        });

        const manifestVersion = version ?? generateTimestampVersion();
        const manifest = composeManifest(siteId, manifestVersion, bundles, analysis.pageMetadata);

        let previousManifest = null;
        let changeDetection = null;

        try {
            const env = (locals as any)?.runtime?.env as { WEBFLOW_SCRIPTS?: R2Bucket } | undefined;
            const bucket = env?.WEBFLOW_SCRIPTS;
            if (bucket) {
                previousManifest = await getLatestManifest(bucket);
            }
        } catch (error) {
            console.info('[build-bundles] No previous manifest available yet.');
        }

        changeDetection = serializeChangeDetection(detectChanges(analysis, previousManifest, bundles));

        return jsonResponse({
            success: true,
            siteId,
            dryRun,
            version: manifestVersion,
            analysis: serializeModuleUsageAnalysis(analysis),
            decision: serializeDecision(decision),
            bundles: serializeBuiltBundles(bundles),
            manifest: serializeManifest(manifest),
            changeDetection,
            previousVersion: previousManifest?.version ?? null,
        });
    } catch (error) {
        console.error('[build-bundles] error:', error);
        return jsonResponse({ success: false, error: String(error) }, 500);
    }
};

function serializeDecision(decision: ReturnType<typeof decideBundleSplit>) {
    return {
        globalModules: decision.globalModules,
        pageSpecificModules: Array.from(decision.pageSpecificModules.entries(), ([pageId, modules]) => ({
            pageId,
            modules,
        })),
        estimatedGlobalSize: decision.estimatedGlobalSize,
        estimatedPageSizes: Array.from(decision.estimatedPageSizes.entries(), ([pageId, size]) => ({
            pageId,
            size,
        })),
        missingModules: decision.missingModules ?? [],
        pageNames: decision.pageNames
            ? Array.from(decision.pageNames.entries(), ([pageId, name]) => ({
                  pageId,
                  name,
              }))
            : [],
    };
}

function serializeChangeDetection(result: ChangeDetectionResult) {
    return {
        changedModules: result.changedModules,
        affectedGlobal: result.affectedGlobal,
        affectedPages: Array.from(result.affectedPages),
        requiresFullRebuild: result.requiresFullRebuild,
        newlyGlobalModules: result.newlyGlobalModules,
        newlyPageSpecificModules: result.newlyPageSpecificModules,
        removedModules: result.removedModules,
    };
}

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}
