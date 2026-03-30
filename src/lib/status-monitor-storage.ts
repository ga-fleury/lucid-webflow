/**
 * R2 Storage helpers for Status Monitor
 * Stores config, baseline, and history in WEBFLOW_SCRIPTS bucket under status-monitor/ prefix
 */

import type { R2Bucket } from '@cloudflare/workers-types';

// Storage keys
const STORAGE_PREFIX = 'status-monitor';
const CONFIG_KEY = `${STORAGE_PREFIX}/config.json`;
const BASELINE_KEY = `${STORAGE_PREFIX}/baseline.json`;
const HISTORY_KEY = `${STORAGE_PREFIX}/history.json`;

// Types

/**
 * Item status type that accounts for Webflow's July 2025 API changes
 * - 'published': Live with no pending changes
 * - 'draft': Never published (true draft)
 * - 'archived': Archived item
 * - 'published-with-changes': Published but has unpublished edits (still live!)
 */
export type ItemStatus = 'published' | 'draft' | 'archived' | 'published-with-changes';

export interface MonitorConfig {
    monitoredCollections: string[]; // Array of collection IDs to monitor
    siteId: string;
    lastUpdated: string;
}

export interface BaselineItem {
    itemId: string;
    name: string;
    slug: string;
    status: ItemStatus;
    lastPublished?: string;
}

export interface CollectionBaseline {
    collectionId: string;
    collectionName: string;
    collectionSlug: string;
    items: BaselineItem[];
    snapshotDate: string;
}

export interface Baseline {
    collections: CollectionBaseline[];
    lastUpdated: string;
}

export interface StatusChange {
    id: string;
    timestamp: string;
    collectionId: string;
    collectionName: string;
    itemId: string;
    itemName: string;
    itemSlug: string;
    previousStatus: ItemStatus;
    currentStatus: ItemStatus;
    changeType: 'regression' | 'improvement' | 'new';
}

export interface History {
    changes: StatusChange[];
    lastChecked: string;
}

/**
 * Get R2 bucket from environment
 */
export function getStatusBucket(env: Record<string, unknown> | undefined): R2Bucket | null {
    return env?.WEBFLOW_SCRIPTS as R2Bucket | undefined ?? null;
}

/**
 * Load config from R2
 */
export async function loadConfig(bucket: R2Bucket): Promise<MonitorConfig | null> {
    try {
        const object = await bucket.get(CONFIG_KEY);
        if (!object) return null;

        const text = await object.text();
        return JSON.parse(text) as MonitorConfig;
    } catch (error) {
        console.error('Error loading config from R2:', error);
        return null;
    }
}

/**
 * Save config to R2
 */
export async function saveConfig(bucket: R2Bucket, config: MonitorConfig): Promise<boolean> {
    try {
        await bucket.put(CONFIG_KEY, JSON.stringify(config, null, 2), {
            httpMetadata: {
                contentType: 'application/json',
            },
            customMetadata: {
                lastUpdated: config.lastUpdated,
            },
        });
        return true;
    } catch (error) {
        console.error('Error saving config to R2:', error);
        return false;
    }
}

/**
 * Load baseline from R2
 */
export async function loadBaseline(bucket: R2Bucket): Promise<Baseline | null> {
    try {
        const object = await bucket.get(BASELINE_KEY);
        if (!object) return null;

        const text = await object.text();
        return JSON.parse(text) as Baseline;
    } catch (error) {
        console.error('Error loading baseline from R2:', error);
        return null;
    }
}

/**
 * Save baseline to R2
 */
export async function saveBaseline(bucket: R2Bucket, baseline: Baseline): Promise<boolean> {
    try {
        await bucket.put(BASELINE_KEY, JSON.stringify(baseline, null, 2), {
            httpMetadata: {
                contentType: 'application/json',
            },
            customMetadata: {
                lastUpdated: baseline.lastUpdated,
            },
        });
        return true;
    } catch (error) {
        console.error('Error saving baseline to R2:', error);
        return false;
    }
}

/**
 * Load history from R2
 */
export async function loadHistory(bucket: R2Bucket): Promise<History | null> {
    try {
        const object = await bucket.get(HISTORY_KEY);
        if (!object) {
            // Return empty history if none exists
            return {
                changes: [],
                lastChecked: new Date().toISOString(),
            };
        }

        const text = await object.text();
        return JSON.parse(text) as History;
    } catch (error) {
        console.error('Error loading history from R2:', error);
        return null;
    }
}

/**
 * Save history to R2
 */
export async function saveHistory(bucket: R2Bucket, history: History): Promise<boolean> {
    try {
        await bucket.put(HISTORY_KEY, JSON.stringify(history, null, 2), {
            httpMetadata: {
                contentType: 'application/json',
            },
            customMetadata: {
                lastChecked: history.lastChecked,
            },
        });
        return true;
    } catch (error) {
        console.error('Error saving history to R2:', error);
        return false;
    }
}

/**
 * Append changes to history
 */
export async function appendToHistory(bucket: R2Bucket, newChanges: StatusChange[]): Promise<boolean> {
    try {
        const history = await loadHistory(bucket) || { changes: [], lastChecked: new Date().toISOString() };

        // Prepend new changes (most recent first)
        history.changes = [...newChanges, ...history.changes];
        history.lastChecked = new Date().toISOString();

        // Keep only last 1000 changes to prevent unbounded growth
        if (history.changes.length > 1000) {
            history.changes = history.changes.slice(0, 1000);
        }

        return await saveHistory(bucket, history);
    } catch (error) {
        console.error('Error appending to history:', error);
        return false;
    }
}

/**
 * Get paginated history
 */
export async function getPaginatedHistory(
    bucket: R2Bucket,
    page: number = 1,
    pageSize: number = 50
): Promise<{ changes: StatusChange[]; total: number; page: number; pageSize: number; totalPages: number }> {
    const history = await loadHistory(bucket);

    if (!history) {
        return { changes: [], total: 0, page: 1, pageSize, totalPages: 0 };
    }

    const total = history.changes.length;
    const totalPages = Math.ceil(total / pageSize);
    const startIndex = (page - 1) * pageSize;
    const changes = history.changes.slice(startIndex, startIndex + pageSize);

    return { changes, total, page, pageSize, totalPages };
}

/**
 * Update baseline for a specific collection
 */
export async function updateCollectionBaseline(
    bucket: R2Bucket,
    collectionBaseline: CollectionBaseline
): Promise<boolean> {
    try {
        const baseline = await loadBaseline(bucket) || {
            collections: [],
            lastUpdated: new Date().toISOString()
        };

        // Find and replace or add collection baseline
        const existingIndex = baseline.collections.findIndex(
            c => c.collectionId === collectionBaseline.collectionId
        );

        if (existingIndex >= 0) {
            baseline.collections[existingIndex] = collectionBaseline;
        } else {
            baseline.collections.push(collectionBaseline);
        }

        baseline.lastUpdated = new Date().toISOString();

        return await saveBaseline(bucket, baseline);
    } catch (error) {
        console.error('Error updating collection baseline:', error);
        return false;
    }
}

/**
 * Remove collection from baseline
 */
export async function removeCollectionFromBaseline(
    bucket: R2Bucket,
    collectionId: string
): Promise<boolean> {
    try {
        const baseline = await loadBaseline(bucket);
        if (!baseline) return true; // Nothing to remove

        baseline.collections = baseline.collections.filter(c => c.collectionId !== collectionId);
        baseline.lastUpdated = new Date().toISOString();

        return await saveBaseline(bucket, baseline);
    } catch (error) {
        console.error('Error removing collection from baseline:', error);
        return false;
    }
}

/**
 * Generate unique change ID
 */
export function generateChangeId(): string {
    return `chg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
