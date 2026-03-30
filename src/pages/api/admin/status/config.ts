/**
 * Status Monitor Configuration API
 * GET: Return current monitoring config
 * POST: Save selected collections to R2
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.js';
import {
    getStatusBucket,
    loadConfig,
    saveConfig,
    type MonitorConfig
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

        // Load config
        const monitorConfig = await loadConfig(bucket);

        return new Response(
            JSON.stringify({
                success: true,
                config: monitorConfig || {
                    monitoredCollections: [],
                    siteId: '',
                    lastUpdated: null
                }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error loading config:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};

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

        // Parse request body
        const body = await request.json();
        const { monitoredCollections, siteId } = body;

        if (!siteId) {
            return new Response(
                JSON.stringify({ success: false, error: 'siteId is required' }),
                { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
        }

        if (!Array.isArray(monitoredCollections)) {
            return new Response(
                JSON.stringify({ success: false, error: 'monitoredCollections must be an array' }),
                { status: 400, headers: { 'Content-Type': 'application/json' } }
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

        // Create config object
        const newConfig: MonitorConfig = {
            monitoredCollections,
            siteId,
            lastUpdated: new Date().toISOString()
        };

        // Save config
        const success = await saveConfig(bucket, newConfig);

        if (!success) {
            return new Response(
                JSON.stringify({ success: false, error: 'Failed to save config to R2' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } }
            );
        }

        return new Response(
            JSON.stringify({
                success: true,
                config: newConfig,
                message: `Monitoring ${monitoredCollections.length} collection(s)`
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
    } catch (error: any) {
        console.error('Error saving config:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
};
