import type { R2Bucket } from '@cloudflare/workers-types';

const ALLOWED_BUCKET_BINDINGS = ['TESTIMONIAL_VIDEOS', 'VIDEO'] as const;

type BucketBinding = typeof ALLOWED_BUCKET_BINDINGS[number];

function isAllowedBucket(value: string | undefined | null): value is BucketBinding {
    if (!value) return false;
    return (ALLOWED_BUCKET_BINDINGS as readonly string[]).includes(value.toUpperCase());
}

export function resolveBucket(env: Record<string, unknown> | undefined, requested: string | null | undefined) {
    const normalized = (requested || '').toUpperCase();
    const binding: BucketBinding = isAllowedBucket(normalized)
        ? (normalized as BucketBinding)
        : 'TESTIMONIAL_VIDEOS';

    const bucket = env?.[binding] as R2Bucket | undefined;

    return { bucket, binding };
}

export const availableBucketBindings: readonly BucketBinding[] = ALLOWED_BUCKET_BINDINGS;

