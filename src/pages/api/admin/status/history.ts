/**
 * Status Monitor History API
 * GET: Return change timeline with pagination
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.js';
import {
    getStatusBucket,
    getPaginatedHistory,
    loadHistory,
} from '../../../../lib/status-monitor-storage.js';

export const config = { runtime: "edge" };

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

        // Parse query parameters
        const url = new URL(request.url);
        const page = parseInt(url.searchParams.get('page') || '1', 10);
        const pageSize = parseInt(url.searchParams.get('pageSize') || '50', 10);
        const collectionId = url.searchParams.get('collectionId');
        const changeType = url.searchParams.get('changeType'); // 'regression', 'improvement', 'new'

        // Get paginated history
        const result = await getPaginatedHistory(bucket, page, Math.min(pageSize, 100));

        // Apply filters if provided
        let filteredChanges = result.changes;

        if (collectionId) {
            filteredChanges = filteredChanges.filter(c => c.collectionId === collectionId);
        }

        if (changeType) {
            filteredChanges = filteredChanges.filter(c => c.changeType === changeType);
        }

        // Get summary stats
        const history = await loadHistory(bucket);
        const allChanges = history?.changes || [];

        const stats = {
            totalChanges: allChanges.length,
            regressions: allChanges.filter(c => c.changeType === 'regression').length,
            improvements: allChanges.filter(c => c.changeType === 'improvement').length,
            newItems: allChanges.filter(c => c.changeType === 'new').length,
            lastChecked: history?.lastChecked || null,
        };

        // Get unique collections for filtering
        const collections = [...new Set(allChanges.map(c => ({
            id: c.collectionId,
            name: c.collectionName,
        })))].reduce((acc, curr) => {
            if (!acc.find(c => c.id === curr.id)) {
                acc.push(curr);
            }
            return acc;
        }, [] as { id: string; name: string }[]);

        return new Response(
            JSON.stringify({
                success: true,
                changes: filteredChanges,
                pagination: {
                    page: result.page,
                    pageSize: result.pageSize,
                    total: collectionId || changeType ? filteredChanges.length : result.total,
                    totalPages: collectionId || changeType
                        ? Math.ceil(filteredChanges.length / pageSize)
                        : result.totalPages,
                },
                stats,
                collections,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error loading history:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};
