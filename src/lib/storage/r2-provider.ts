/**
 * Cloudflare R2 Storage Provider
 *
 * Implementation of StorageProvider for Cloudflare R2 bucket storage.
 */

import type {
  StorageProvider,
  StorageResult,
  StorageObject,
  UploadOptions,
  ListOptions,
  ListResult,
} from './storage-interface';

interface R2ProviderConfig {
  bucket: any; // R2Bucket from Cloudflare Workers
  publicUrl: string;
}

export class R2StorageProvider implements StorageProvider {
  readonly name = 'r2';
  private bucket: any;
  private publicUrl: string;

  constructor(config: R2ProviderConfig) {
    if (!config.bucket) {
      throw new Error('R2 bucket binding is required');
    }
    if (!config.publicUrl) {
      throw new Error('R2 public URL is required');
    }
    this.bucket = config.bucket;
    this.publicUrl = config.publicUrl.replace(/\/$/, ''); // Remove trailing slash
  }

  async upload(key: string, content: string | Uint8Array, options: UploadOptions = {}): Promise<StorageResult> {
    const normalizedKey = key.replace(/^\/+/, '');

    try {
      // Check if file exists and skip if requested
      if (options.skipIfExists) {
        const existing = await this.bucket.head(normalizedKey);
        if (existing) {
          return {
            success: true,
            key: normalizedKey,
            url: this.getPublicUrl(normalizedKey),
            size: existing.size,
          };
        }
      }

      const body = typeof content === 'string' ? content : content;

      await this.bucket.put(normalizedKey, body, {
        httpMetadata: {
          contentType: options.contentType || 'application/javascript; charset=utf-8',
          cacheControl: options.cacheControl || 'public, max-age=31536000, immutable',
        },
        customMetadata: options.metadata,
      });

      const size = typeof content === 'string' ? new TextEncoder().encode(content).length : content.length;

      return {
        success: true,
        key: normalizedKey,
        url: this.getPublicUrl(normalizedKey),
        size,
      };
    } catch (error) {
      return {
        success: false,
        key: normalizedKey,
        error: `R2 upload failed: ${String(error)}`,
      };
    }
  }

  async download(key: string): Promise<string | null> {
    const normalizedKey = key.replace(/^\/+/, '');

    try {
      const object = await this.bucket.get(normalizedKey);
      if (!object) {
        return null;
      }
      return await object.text();
    } catch (error) {
      console.error(`[R2] Download failed for ${normalizedKey}:`, error);
      return null;
    }
  }

  async delete(key: string): Promise<boolean> {
    const normalizedKey = key.replace(/^\/+/, '');

    try {
      await this.bucket.delete(normalizedKey);
      return true;
    } catch (error) {
      console.error(`[R2] Delete failed for ${normalizedKey}:`, error);
      return false;
    }
  }

  async list(options: ListOptions = {}): Promise<ListResult> {
    try {
      const listOptions: any = {};
      if (options.prefix) listOptions.prefix = options.prefix;
      if (options.limit) listOptions.limit = options.limit;
      if (options.cursor) listOptions.cursor = options.cursor;

      const result = await this.bucket.list(listOptions);

      const objects: StorageObject[] = (result.objects || []).map((obj: any) => ({
        key: obj.key,
        size: obj.size,
        lastModified: obj.uploaded ? new Date(obj.uploaded) : undefined,
        etag: obj.etag,
        metadata: obj.customMetadata,
      }));

      return {
        objects,
        truncated: result.truncated || false,
        cursor: result.cursor,
      };
    } catch (error) {
      console.error('[R2] List failed:', error);
      return {
        objects: [],
        truncated: false,
      };
    }
  }

  async exists(key: string): Promise<boolean> {
    const normalizedKey = key.replace(/^\/+/, '');

    try {
      const head = await this.bucket.head(normalizedKey);
      return head !== null;
    } catch {
      return false;
    }
  }

  getPublicUrl(key: string): string {
    const normalizedKey = key.replace(/^\/+/, '');
    return `${this.publicUrl}/${normalizedKey}`;
  }
}

/**
 * Create an R2 storage provider
 */
export function createR2Provider(config: R2ProviderConfig): StorageProvider {
  return new R2StorageProvider(config);
}
