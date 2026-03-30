import type { R2Bucket } from '@cloudflare/workers-types';
import type { BundleManifest } from './types/bundle-types.ts';

const MANIFEST_PREFIX = 'manifests/';
const MANIFEST_VERSION_PREFIX = `${MANIFEST_PREFIX}manifest-v`;
const MANIFEST_SUFFIX = '.json';
const LATEST_MANIFEST_KEY = `${MANIFEST_PREFIX}latest.json`;

export async function saveManifest(manifest: BundleManifest, bucket: R2Bucket): Promise<void> {
    assertBucket(bucket);

    const manifestToSave = await withPreviousVersion(manifest, bucket);
    const manifestKey = buildManifestKey(manifestToSave.version);
    const manifestBody = JSON.stringify(manifestToSave, null, 2);

    const existing = await bucket.head(manifestKey);
    if (existing) {
        throw new Error(`Manifest version ${manifestToSave.version} already exists in R2`);
    }

    await bucket.put(manifestKey, manifestBody, {
        httpMetadata: {
            contentType: 'application/json',
            cacheControl: 'public, max-age=31536000, immutable',
        },
    });

    await bucket.put(LATEST_MANIFEST_KEY, manifestBody, {
        httpMetadata: {
            contentType: 'application/json',
            cacheControl: 'no-cache',
        },
    });
}

export async function getManifest(version: string, bucket: R2Bucket): Promise<BundleManifest> {
    assertBucket(bucket);
    const manifestKey = buildManifestKey(version);
    const object = await bucket.get(manifestKey);

    if (!object) {
        throw new Error(`Manifest version ${version} not found`);
    }

    return parseManifest(await object.text());
}

export async function getLatestManifest(bucket: R2Bucket): Promise<BundleManifest> {
    assertBucket(bucket);
    const object = await bucket.get(LATEST_MANIFEST_KEY);

    if (!object) {
        throw new Error('Latest manifest not found');
    }

    return parseManifest(await object.text());
}

export async function listManifestVersions(bucket: R2Bucket): Promise<string[]> {
    assertBucket(bucket);
    const listResult = await bucket.list({ prefix: MANIFEST_VERSION_PREFIX });

    const versions =
        listResult?.objects
            ?.map((object) => extractVersionFromKey(object.key))
            .filter((version): version is string => Boolean(version)) ?? [];

    return Array.from(new Set(versions)).sort(sortByVersionDesc);
}

export async function setLatestManifest(manifest: BundleManifest, bucket: R2Bucket): Promise<void> {
    assertBucket(bucket);
    const payload = JSON.stringify(manifest, null, 2);

    await bucket.put(LATEST_MANIFEST_KEY, payload, {
        httpMetadata: {
            contentType: 'application/json',
            cacheControl: 'no-cache',
        },
    });
}

function buildManifestKey(version: string): string {
    return `${MANIFEST_VERSION_PREFIX}${version}${MANIFEST_SUFFIX}`;
}

function parseManifest(payload: string): BundleManifest {
    try {
        return JSON.parse(payload) as BundleManifest;
    } catch (error) {
        throw new Error(`Failed to parse manifest JSON: ${String(error)}`);
    }
}

async function withPreviousVersion(
    manifest: BundleManifest,
    bucket: R2Bucket
): Promise<BundleManifest> {
    if (manifest.previousVersion) {
        return manifest;
    }

    try {
        const latest = await getLatestManifest(bucket);
        return {
            ...manifest,
            previousVersion: latest.version,
        };
    } catch {
        return manifest;
    }
}

function extractVersionFromKey(key: string): string | null {
    const match = key.match(/manifest-v(.+)\.json$/);
    return match ? match[1] : null;
}

function sortByVersionDesc(a: string, b: string): number {
    if (a === b) return 0;

    // Attempt semantic version comparison; fallback to lexicographical
    const semverA = parseSemver(a);
    const semverB = parseSemver(b);

    if (semverA && semverB) {
        for (let i = 0; i < 3; i += 1) {
            if (semverA[i] !== semverB[i]) {
                return semverB[i] - semverA[i];
            }
        }
    }

    return a < b ? 1 : -1;
}

function parseSemver(version: string): [number, number, number] | null {
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) return null;
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function assertBucket(bucket: R2Bucket | undefined | null): asserts bucket is R2Bucket {
    if (!bucket) {
        throw new Error('R2 bucket binding WEBFLOW_SCRIPTS is required but not available');
    }
}
