/**
 * Vercel Blob Storage Provider
 *
 * Implementation of StorageProvider for Vercel Blob storage.
 */

import type {
  StorageProvider,
  StorageResult,
  StorageObject,
  UploadOptions,
  ListOptions,
  ListResult,
} from './storage-interface';

const BLOB_BASE_URL = 'https://blob.vercel-storage.com';
const MAX_RETRIES = 3;

interface VercelBlobConfig {
  token: string;
  basePath?: string;
}

export class VercelBlobStorageProvider implements StorageProvider {
  readonly name = 'vercel-blob';
  private token: string;
  private basePath: string;
  private publicBaseUrl: string | null = null;

  constructor(config: VercelBlobConfig) {
    if (!config.token) {
      throw new Error('Vercel Blob token is required');
    }
    this.token = config.token;
    this.basePath = config.basePath?.replace(/^\/+|\/+$/g, '') || '';
  }

  private getFullPath(key: string): string {
    const normalizedKey = key.replace(/^\/+/, '');
    return this.basePath ? `${this.basePath}/${normalizedKey}` : normalizedKey;
  }

  async upload(key: string, content: string | Uint8Array, options: UploadOptions = {}): Promise<StorageResult> {
    const fullPath = this.getFullPath(key);
    const targetUrl = `${BLOB_BASE_URL}/${encodeURI(fullPath)}`;

    const body = typeof content === 'string' ? new TextEncoder().encode(content) : content;

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[vercel-blob] Upload attempt ${attempt}/${MAX_RETRIES} for ${fullPath}`);

        const response = await fetch(targetUrl, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${this.token}`,
            'Content-Type': options.contentType || 'application/javascript; charset=utf-8',
            'Content-Length': String(body.byteLength),
            'x-add-random-suffix': 'false',
            'User-Agent': 'Lucid-Framework/2.0',
          },
          body,
        });

        if (!response.ok) {
          const message = await this.safeReadText(response);
          throw new Error(
            `Vercel Blob upload failed (${response.status} ${response.statusText}): ${message}`
          );
        }

        const result = (await response.json()) as { url?: string; pathname?: string; size?: number };

        if (!result?.url) {
          throw new Error('Vercel Blob upload succeeded but no URL was returned.');
        }

        // Store the public base URL for future getPublicUrl calls
        if (!this.publicBaseUrl) {
          const urlObj = new URL(result.url);
          this.publicBaseUrl = `${urlObj.protocol}//${urlObj.host}`;
        }

        console.log(`[vercel-blob] Upload successful: ${result.url}`);

        return {
          success: true,
          key: fullPath,
          url: result.url,
          size: result.size ?? body.byteLength,
        };
      } catch (error) {
        lastError = error as Error;
        console.error(`[vercel-blob] Upload attempt ${attempt} failed:`, error);

        // Don't retry on authentication errors
        if (error instanceof Error && error.message.includes('401')) {
          return {
            success: false,
            key: fullPath,
            error: 'Authentication failed - check VERCEL_BLOB_RW_TOKEN',
          };
        }

        // Wait before retrying (exponential backoff)
        if (attempt < MAX_RETRIES) {
          const delay = Math.pow(2, attempt) * 1000;
          console.log(`[vercel-blob] Retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    return {
      success: false,
      key: fullPath,
      error: `Upload failed after ${MAX_RETRIES} attempts: ${lastError?.message}`,
    };
  }

  async download(key: string): Promise<string | null> {
    const fullPath = this.getFullPath(key);
    const url = this.getPublicUrl(key);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        if (response.status === 404) {
          return null;
        }
        throw new Error(`Download failed: ${response.status} ${response.statusText}`);
      }
      return await response.text();
    } catch (error) {
      console.error(`[vercel-blob] Download failed for ${fullPath}:`, error);
      return null;
    }
  }

  async delete(key: string): Promise<boolean> {
    const fullPath = this.getFullPath(key);
    const targetUrl = `${BLOB_BASE_URL}/${encodeURI(fullPath)}`;

    try {
      const response = await fetch(targetUrl, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      });

      // Return true if deleted or if file didn't exist (404)
      return response.ok || response.status === 404;
    } catch (error) {
      console.error(`[vercel-blob] Delete failed for ${fullPath}:`, error);
      return false;
    }
  }

  async list(options: ListOptions = {}): Promise<ListResult> {
    // Vercel Blob doesn't have a native list API in the same way
    // This is a placeholder - in practice you'd track uploaded files separately
    console.warn('[vercel-blob] List operation not fully supported');
    return {
      objects: [],
      truncated: false,
    };
  }

  async exists(key: string): Promise<boolean> {
    const url = this.getPublicUrl(key);

    try {
      const response = await fetch(url, { method: 'HEAD' });
      return response.ok;
    } catch {
      return false;
    }
  }

  getPublicUrl(key: string): string {
    const fullPath = this.getFullPath(key);
    // If we have a stored public base URL, use it
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl}/${fullPath}`;
    }
    // Otherwise, construct from blob base URL (this may not work for public access)
    return `${BLOB_BASE_URL}/${fullPath}`;
  }

  private async safeReadText(response: Response): Promise<string> {
    try {
      return await response.text();
    } catch {
      return '';
    }
  }
}

/**
 * Create a Vercel Blob storage provider
 */
export function createVercelBlobProvider(config: VercelBlobConfig): StorageProvider {
  return new VercelBlobStorageProvider(config);
}
