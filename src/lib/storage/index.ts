/**
 * Lucid Storage Module
 *
 * Unified storage abstraction for R2 and Vercel Blob providers.
 * Use getStorageProvider() to get a configured provider based on your config.
 */

export type {
  StorageProvider,
  StorageResult,
  StorageObject,
  UploadOptions,
  ListOptions,
  ListResult,
  StorageConfig,
} from './storage-interface';

export { R2StorageProvider, createR2Provider } from './r2-provider';
export { VercelBlobStorageProvider, createVercelBlobProvider } from './vercel-blob-provider';

import type { StorageProvider, StorageConfig } from './storage-interface';
import { createR2Provider } from './r2-provider';
import { createVercelBlobProvider } from './vercel-blob-provider';

/**
 * Get a storage provider based on configuration
 *
 * @example
 * // From environment/config
 * const storage = getStorageProvider({
 *   provider: 'r2',
 *   r2: {
 *     bucket: env.WEBFLOW_SCRIPTS,
 *     publicUrl: 'https://scripts.example.com'
 *   }
 * });
 *
 * // Upload a bundle
 * const result = await storage.upload('bundles/page-home.js', bundleContent);
 */
export function getStorageProvider(config: StorageConfig): StorageProvider {
  switch (config.provider) {
    case 'r2':
      if (!config.r2) {
        throw new Error('R2 configuration is required when provider is "r2"');
      }
      return createR2Provider({
        bucket: config.r2.bucket,
        publicUrl: config.r2.publicUrl,
      });

    case 'vercel-blob':
      if (!config.vercelBlob) {
        throw new Error('Vercel Blob configuration is required when provider is "vercel-blob"');
      }
      return createVercelBlobProvider({
        token: config.vercelBlob.token,
        basePath: config.vercelBlob.basePath,
      });

    default:
      throw new Error(`Unknown storage provider: ${config.provider}`);
  }
}

/**
 * Get a storage provider from Astro/Cloudflare environment
 *
 * @example
 * // In an API route
 * const storage = getStorageFromEnv(locals.runtime?.env);
 * await storage.upload('key', content);
 */
export function getStorageFromEnv(env: any): StorageProvider {
  // Determine provider from environment
  const provider = env?.LUCID_STORAGE_PROVIDER || 'r2';

  if (provider === 'vercel-blob') {
    const token = env?.VERCEL_BLOB_RW_TOKEN;
    if (!token) {
      throw new Error('VERCEL_BLOB_RW_TOKEN is required for Vercel Blob storage');
    }
    return createVercelBlobProvider({
      token,
      basePath: env?.LUCID_BLOB_BASE_PATH || 'lucid/scripts',
    });
  }

  // Default to R2
  const bucket = env?.WEBFLOW_SCRIPTS;
  const publicUrl = env?.LUCID_R2_PUBLIC_URL;

  if (!bucket) {
    throw new Error('WEBFLOW_SCRIPTS R2 bucket binding is required');
  }
  if (!publicUrl) {
    throw new Error('LUCID_R2_PUBLIC_URL is required for R2 storage');
  }

  return createR2Provider({
    bucket,
    publicUrl,
  });
}
