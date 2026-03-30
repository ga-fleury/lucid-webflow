/**
 * Status Monitor Check API
 * POST: Run status check, detect regressions, send Slack alerts
 *
 * Authentication:
 * - X-Status-Secret header (for GitHub Actions / automated checks)
 * - Session cookie (for manual checks from UI)
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.js';
import {
    getStatusBucket,
    loadConfig,
    loadBaseline,
    updateCollectionBaseline,
    appendToHistory,
    generateChangeId,
    type CollectionBaseline,
    type BaselineItem,
    type StatusChange,
    type ItemStatus,
} from '../../../../lib/status-monitor-storage.js';

export const config = { runtime: "edge" };

/**
 * Validate authentication - supports both secret header and session
 */
function validateAuth(request: Request, env: any): { isValid: boolean; method: string; accessToken?: string } {
    // Check X-Status-Secret header first (for GitHub Actions)
    const secretHeader = request.headers.get('X-Status-Secret');
    const expectedSecret = env?.STATUS_CHECK_SECRET;

    if (secretHeader && expectedSecret && secretHeader === expectedSecret) {
        return { isValid: true, method: 'secret' };
    }

    // Fall back to session auth (for manual UI checks)
    const session = validateSessionFromRequest(request);
    if (session?.accessToken) {
        return { isValid: true, method: 'session', accessToken: session.accessToken };
    }

    return { isValid: false, method: 'none' };
}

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
 *
 * After Webflow's July 2025 API changes:
 * - isDraft: true + lastPublished: null = true draft (never published)
 * - isDraft: true + lastPublished: timestamp = published with draft changes (still live!)
 * - isDraft: false + lastPublished: timestamp = published (no pending changes)
 */
function getItemStatus(item: any): ItemStatus {
    if (item.isArchived) return 'archived';

    // Check if item has ever been published
    const hasBeenPublished = item.lastPublished !== null && item.lastPublished !== undefined;

    if (hasBeenPublished) {
        // Item is live - check if it has pending draft changes
        if (item.isDraft) {
            return 'published-with-changes';
        }
        return 'published';
    }

    // Never published = true draft
    return 'draft';
}

/**
 * Send Slack Workflow webhook notification
 * Sends raw JSON data for Slack Workflow Builder to format
 */
async function sendSlackAlert(
    webhookUrl: string,
    regressions: StatusChange[],
    siteInfo: { name: string; url?: string }
): Promise<boolean> {
    try {
        // Group regressions by collection for summary
        const byCollection = regressions.reduce((acc, change) => {
            if (!acc[change.collectionName]) {
                acc[change.collectionName] = [];
            }
            acc[change.collectionName].push(change);
            return acc;
        }, {} as Record<string, StatusChange[]>);

        // Create a readable summary of changes
        const changeSummary = Object.entries(byCollection)
            .map(([collectionName, changes]) => {
                const items = changes
                    .slice(0, 5)
                    .map(c => `${c.itemName} (${c.previousStatus} → ${c.currentStatus})`)
                    .join(', ');
                const extra = changes.length > 5 ? ` +${changes.length - 5} more` : '';
                return `${collectionName}: ${items}${extra}`;
            })
            .join(' | ');

        // Send raw data for Slack Workflow to process
        const payload = {
            // Simple fields for workflow variables
            regression_count: regressions.length,
            site_name: siteInfo.name,
            site_url: siteInfo.url || '',
            timestamp: new Date().toISOString(),

            // Pre-formatted summary (easy to use in workflow message)
            summary: changeSummary,

            // Detailed list of first 10 regressions
            changes: regressions.slice(0, 10).map(change => ({
                item_name: change.itemName,
                item_slug: change.itemSlug,
                collection_name: change.collectionName,
                previous_status: change.previousStatus,
                current_status: change.currentStatus,
            })),

            // Collection breakdown
            collections_affected: Object.keys(byCollection),
            collection_count: Object.keys(byCollection).length,
        };

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        return response.ok;
    } catch (error) {
        console.error('Error sending Slack alert:', error);
        return false;
    }
}

export const POST: APIRoute = async ({ request, locals }) => {
    const startTime = Date.now();

    try {
        const env = (locals as any).runtime?.env;

        // Validate authentication
        const auth = validateAuth(request, env);
        if (!auth.isValid) {
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Get R2 bucket
        const bucket = getStatusBucket(env);
        if (!bucket) {
            return new Response(
                JSON.stringify({ success: false, error: 'R2 bucket not configured' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Load config
        const config = await loadConfig(bucket);
        if (!config || config.monitoredCollections.length === 0) {
            return new Response(
                JSON.stringify({
                    success: true,
                    message: 'No collections configured for monitoring',
                    checked: 0,
                    regressions: 0,
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // For secret-based auth, we need a stored access token
        // For now, require the access token to be passed in the request body for automated checks
        let accessToken = auth.accessToken;

        if (!accessToken) {
            // Try to get from request body for automated checks
            try {
                const body = await request.json();
                accessToken = body.accessToken;
            } catch {
                // No body or invalid JSON
            }
        }

        if (!accessToken) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Access token required for Webflow API calls'
                }),
                { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
        }

        // Load existing baseline
        const baseline = await loadBaseline(bucket);
        const baselineMap = new Map<string, CollectionBaseline>();
        baseline?.collections.forEach((c) => baselineMap.set(c.collectionId, c));

        // Track all changes
        const allChanges: StatusChange[] = [];
        const regressions: StatusChange[] = [];
        const collectionStats: { id: string; name: string; published: number; draft: number; archived: number; regressions: number }[] = [];

        // Process each monitored collection
        for (const collectionId of config.monitoredCollections) {
            try {
                // Fetch collection info
                const collectionInfo = await fetchCollectionInfo(collectionId, accessToken);

                // Fetch current items
                const currentItems = await fetchCollectionItems(collectionId, accessToken);

                // Get baseline for this collection
                const collectionBaseline = baselineMap.get(collectionId);

                // Create item maps for comparison
                const currentItemMap = new Map<string, any>();
                currentItems.forEach((item) => currentItemMap.set(item.id, item));

                const baselineItemMap = new Map<string, BaselineItem>();
                collectionBaseline?.items.forEach((item) => baselineItemMap.set(item.itemId, item));

                // Track stats
                let published = 0;
                let draft = 0;
                let archived = 0;
                let collectionRegressions = 0;

                // Compare each item
                for (const [itemId, currentItem] of currentItemMap) {
                    const currentStatus = getItemStatus(currentItem);
                    const itemName = currentItem.fieldData?.name || currentItem.fieldData?.title || itemId;
                    const itemSlug = currentItem.fieldData?.slug || '';

                    // Count stats (published-with-changes counts as published since it's still live)
                    if (currentStatus === 'published' || currentStatus === 'published-with-changes') published++;
                    else if (currentStatus === 'draft') draft++;
                    else if (currentStatus === 'archived') archived++;

                    // Check against baseline
                    const baselineItem = baselineItemMap.get(itemId);

                    if (baselineItem) {
                        // Item existed in baseline - check for status change
                        if (baselineItem.status !== currentStatus) {
                            // A regression is when a previously published item becomes truly unpublished
                        // Note: 'published-with-changes' is still live, so going to that status is NOT a regression
                        const isRegression =
                                (baselineItem.status === 'published' || baselineItem.status === 'published-with-changes') &&
                                (currentStatus === 'draft' || currentStatus === 'archived');

                            const change: StatusChange = {
                                id: generateChangeId(),
                                timestamp: new Date().toISOString(),
                                collectionId,
                                collectionName: collectionInfo.displayName,
                                itemId,
                                itemName,
                                itemSlug,
                                previousStatus: baselineItem.status,
                                currentStatus,
                                changeType: isRegression ? 'regression' : 'improvement',
                            };

                            allChanges.push(change);

                            if (isRegression) {
                                regressions.push(change);
                                collectionRegressions++;
                            }
                        }
                    } else {
                        // New item not in baseline
                        const change: StatusChange = {
                            id: generateChangeId(),
                            timestamp: new Date().toISOString(),
                            collectionId,
                            collectionName: collectionInfo.displayName,
                            itemId,
                            itemName,
                            itemSlug,
                            previousStatus: 'draft', // Assume new items were draft
                            currentStatus,
                            changeType: 'new',
                        };

                        allChanges.push(change);
                    }
                }

                // Update baseline with current state
                const newBaseline: CollectionBaseline = {
                    collectionId,
                    collectionName: collectionInfo.displayName,
                    collectionSlug: collectionInfo.slug,
                    items: currentItems.map((item) => ({
                        itemId: item.id,
                        name: item.fieldData?.name || item.fieldData?.title || item.id,
                        slug: item.fieldData?.slug || '',
                        status: getItemStatus(item),
                        lastPublished: item.lastPublished || item.publishedOn,
                    })),
                    snapshotDate: new Date().toISOString(),
                };

                await updateCollectionBaseline(bucket, newBaseline);

                collectionStats.push({
                    id: collectionId,
                    name: collectionInfo.displayName,
                    published,
                    draft,
                    archived,
                    regressions: collectionRegressions,
                });
            } catch (error: any) {
                console.error(`Error processing collection ${collectionId}:`, error);
                collectionStats.push({
                    id: collectionId,
                    name: collectionId,
                    published: 0,
                    draft: 0,
                    archived: 0,
                    regressions: -1, // Error indicator
                });
            }
        }

        // Save changes to history
        if (allChanges.length > 0) {
            await appendToHistory(bucket, allChanges);
        }

        // Send Slack alert if regressions detected
        let slackSent = false;
        const slackWebhookUrl = env?.SLACK_WEBHOOK_URL;

        if (regressions.length > 0 && slackWebhookUrl) {
            slackSent = await sendSlackAlert(slackWebhookUrl, regressions, {
                name: config.siteId,
                url: undefined, // Could add site URL if stored in config
            });
        }

        const duration = Date.now() - startTime;

        return new Response(
            JSON.stringify({
                success: true,
                checked: config.monitoredCollections.length,
                totalChanges: allChanges.length,
                regressions: regressions.length,
                slackAlertSent: slackSent,
                duration: `${duration}ms`,
                collections: collectionStats,
                changes: allChanges.slice(0, 50), // Return first 50 changes
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error running status check:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};

/**
 * GET: Return check status/info without running a check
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

        const env = (locals as any).runtime?.env;
        const bucket = getStatusBucket(env);

        if (!bucket) {
            return new Response(
                JSON.stringify({ success: false, error: 'R2 bucket not configured' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        const config = await loadConfig(bucket);
        const baseline = await loadBaseline(bucket);

        return new Response(
            JSON.stringify({
                success: true,
                configured: !!config,
                monitoredCollections: config?.monitoredCollections?.length || 0,
                baselineCollections: baseline?.collections?.length || 0,
                lastConfigUpdate: config?.lastUpdated || null,
                lastBaselineUpdate: baseline?.lastUpdated || null,
                hasSlackWebhook: !!env?.SLACK_WEBHOOK_URL,
                hasStatusSecret: !!env?.STATUS_CHECK_SECRET,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error getting check status:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};
