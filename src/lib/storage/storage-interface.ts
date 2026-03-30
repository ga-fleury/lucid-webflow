/**
 * Lucid Storage Provider Interface
 *
 * Unified interface for bundle storage providers (R2, Vercel Blob, etc.)
 */

export interface StorageResult {
  success: boolean;
  url?: string;
  key: string;
  size?: number;
  error?: string;
}

export interface StorageObject {
  key: string;
  size: number;
  lastModified?: Date;
  etag?: string;
  metadata?: Record<string, string>;
}

export interface UploadOptions {
  /** Content type (default: application/javascript; charset=utf-8) */
  contentType?: string;
  /** Cache control header */
  cacheControl?: string;
  /** Custom metadata */
  metadata?: Record<string, string>;
  /** Skip upload if file already exists */
  skipIfExists?: boolean;
}

export interface ListOptions {
  /** Filter by key prefix */
  prefix?: string;
  /** Maximum number of results */
  limit?: number;
  /** Pagination cursor */
  cursor?: string;
}

export interface ListResult {
  objects: StorageObject[];
  truncated: boolean;
  cursor?: string;
}

/**
 * Storage provider interface
 * Implementations must provide these methods for bundle storage operations
 */
export interface StorageProvider {
  /** Provider name for logging/debugging */
  readonly name: string;

  /**
   * Upload content to storage
   * @param key - Storage key/path
   * @param content - Content to upload (string or buffer)
   * @param options - Upload options
   */
  upload(key: string, content: string | Uint8Array, options?: UploadOptions): Promise<StorageResult>;

  /**
   * Download content from storage
   * @param key - Storage key/path
   * @returns Content as string, or null if not found
   */
  download(key: string): Promise<string | null>;

  /**
   * Delete a file from storage
   * @param key - Storage key/path
   * @returns true if deleted or didn't exist
   */
  delete(key: string): Promise<boolean>;

  /**
   * List objects in storage
   * @param options - List options (prefix, limit, cursor)
   */
  list(options?: ListOptions): Promise<ListResult>;

  /**
   * Check if a file exists
   * @param key - Storage key/path
   */
  exists(key: string): Promise<boolean>;

  /**
   * Get the public URL for a stored file
   * @param key - Storage key/path
   */
  getPublicUrl(key: string): string;
}

/**
 * Configuration for storage providers
 */
export interface StorageConfig {
  provider: 'r2' | 'vercel-blob';
  r2?: {
    bucket: any; // R2Bucket type from Cloudflare
    publicUrl: string;
  };
  vercelBlob?: {
    token: string;
    basePath?: string;
  };
}
