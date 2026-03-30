/**
 * Status Monitor Baseline API
 * POST: Reset baseline for specified collections (snapshots current published items)
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.js';
import {
    getStatusBucket,
    loadConfig,
    updateCollectionBaseline,
    loadBaseline,
    type CollectionBaseline,
    type BaselineItem,
} from '../../../../lib/status-monitor-storage.js';

export const config = { runtime: "edge" };

/**
 * Fetch all items from a collection with pagination
 */
async function fetchCollectionItems(
    collectionId: string,
    accessToken: string
): Promise<any[]> {
    const items: any[] = [];
    let offset = 0;
    const limit = 100;
    let hasMore = true;

    while (hasMore) {
        const response = await fetch(
            `https://api.webflow.com/v2/collections/${collectionId}/items?limit=${limit}&offset=${offset}`,
            {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                },
            }
        );

        if (!response.ok) {
            throw new Error(`Failed to fetch collection items: ${response.statusText}`);
        }

        const data = await response.json();
        items.push(...(data.items || []));

        // Check if there are more items
        hasMore = data.items?.length === limit;
        offset += limit;
    }

    return items;
}

/**
 * Fetch collection info
 */
async function fetchCollectionInfo(
    collectionId: string,
    accessToken: string
): Promise<{ displayName: string; slug: string }> {
    const response = await fetch(
        `https://api.webflow.com/v2/collections/${collectionId}`,
        {
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
            },
        }
    );

    if (!response.ok) {
        throw new Error(`Failed to fetch collection info: ${response.statusText}`);
    }

    const data = await response.json();
    return {
        displayName: data.displayName || data.name || collectionId,
        slug: data.slug || '',
    };
}

/**
 * Determine item status from Webflow item data
 */
function getItemStatus(item: any): 'published' | 'draft' | 'archived' {
    if (item.isArchived) return 'archived';
    if (item.isDraft) return 'draft';
    return 'published';
}

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        // Validate authentication
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
        }

        const accessToken = session.accessToken;
        if (!accessToken) {
            return new Response(
                JSON.stringify({ success: false, error: 'No access token available' }),
                { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Parse request body
        const body = await request.json();
        const { collectionIds } = body;

        // Get R2 bucket
        const env = (locals as any).runtime?.env;
        const bucket = getStatusBucket(env);

        if (!bucket) {
            return new Response(
                JSON.stringify({ success: false, error: 'R2 bucket not configured' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // If no collection IDs provided, use all monitored collections from config
        let targetCollections: string[] = collectionIds;

        if (!targetCollections || targetCollections.length === 0) {
            const config = await loadConfig(bucket);
            if (!config || config.monitoredCollections.length === 0) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        error: 'No collections specified and no monitored collections configured'
                    }),
                    { status: 400, headers: { 'Content-Type': 'application/json' } }
                );
            }
            targetCollections = config.monitoredCollections;
        }

        // Process each collection
        const results: { collectionId: string; itemCount: number; error?: string }[] = [];

        for (const collectionId of targetCollections) {
            try {
                // Fetch collection info
                const collectionInfo = await fetchCollectionInfo(collectionId, accessToken);

                // Fetch all items
                const items = await fetchCollectionItems(collectionId, accessToken);

                // Create baseline items (only include published items for regression detection)
                const baselineItems: BaselineItem[] = items.map((item) => ({
                    itemId: item.id,
                    name: item.fieldData?.name || item.fieldData?.title || item.id,
                    slug: item.fieldData?.slug || '',
                    status: getItemStatus(item),
                    lastPublished: item.lastPublished || item.publishedOn,
                }));

                // Create collection baseline
                const collectionBaseline: CollectionBaseline = {
                    collectionId,
                    collectionName: collectionInfo.displayName,
                    collectionSlug: collectionInfo.slug,
                    items: baselineItems,
                    snapshotDate: new Date().toISOString(),
                };

                // Save to R2
                const saved = await updateCollectionBaseline(bucket, collectionBaseline);

                if (saved) {
                    results.push({
                        collectionId,
                        itemCount: baselineItems.length,
                    });
                } else {
                    results.push({
                        collectionId,
                        itemCount: 0,
                        error: 'Failed to save baseline',
                    });
                }
            } catch (error: any) {
                results.push({
                    collectionId,
                    itemCount: 0,
                    error: error.message,
                });
            }
        }

        // Calculate totals
        const successCount = results.filter((r) => !r.error).length;
        const totalItems = results.reduce((sum, r) => sum + r.itemCount, 0);

        return new Response(
            JSON.stringify({
                success: successCount > 0,
                message: `Baseline reset for ${successCount}/${targetCollections.length} collection(s), ${totalItems} total items`,
                results,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error resetting baseline:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};

/**
 * GET: Return current baseline data
 */
export const GET: APIRoute = async ({ request, locals }) => {
    try {
        // Validate authentication
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Get R2 bucket
        const env = (locals as any).runtime?.env;
        const bucket = getStatusBucket(env);

        if (!bucket) {
            return new Response(
                JSON.stringify({ success: false, error: 'R2 bucket not configured' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Load baseline
        const baseline = await loadBaseline(bucket);

        return new Response(
            JSON.stringify({
                success: true,
                baseline: baseline || { collections: [], lastUpdated: null },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error loading baseline:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};
