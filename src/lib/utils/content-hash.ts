const DEFAULT_ALGORITHM = 'SHA-256';

export async function computeContentHash(
    input: string,
    algorithm: AlgorithmIdentifier = DEFAULT_ALGORITHM
): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto?.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(input);
        const digest = await crypto.subtle.digest(algorithm, data);
        return bufferToHex(digest);
    }

    try {
        const { createHash } = await import('node:crypto');
        return createHash(normalizeAlgorithm(algorithm)).update(input).digest('hex');
    } catch (error) {
        throw new Error(
            `Unable to compute content hash. Neither Web Crypto API nor node:crypto is available. Original error: ${String(
                error
            )}`
        );
    }
}

function bufferToHex(buffer: ArrayBuffer): string {
    return Array.from(new Uint8Array(buffer))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

function normalizeAlgorithm(algorithm: AlgorithmIdentifier): string {
    if (typeof algorithm === 'string') {
        return algorithm.toLowerCase().replace('-', '');
    }
    return 'sha256';
}
