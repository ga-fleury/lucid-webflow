/**
 * Lucid Framework Configuration Types
 * These types define the structure of lucid.config.json
 */

export interface R2StorageConfig {
  bucketName: string;
  publicUrl: string;
  /** Optional: Custom endpoint for R2-compatible storage */
  endpoint?: string;
}

export interface VercelBlobConfig {
  /** Vercel Blob read-write token (use env var reference: "${VERCEL_BLOB_RW_TOKEN}") */
  token: string;
  basePath: string;
}

export interface StorageConfig {
  /** Active storage provider */
  provider: 'r2' | 'vercel-blob';
  r2?: R2StorageConfig;
  vercelBlob?: VercelBlobConfig;
}

export interface DomainsConfig {
  /** Production domains (e.g., ["example.com", "www.example.com"]) */
  production: string[];
  /** Staging domains (e.g., ["staging.example.webflow.io"]) */
  staging?: string[];
  /** Local development domains (defaults to ["localhost", "127.0.0.1"]) */
  local?: string[];
}

export interface ModulesConfig {
  /** Paths to scan for modules (relative to project root) */
  paths: string[];
  /** Optional: Modules to exclude from bundling */
  exclude?: string[];
}

export interface FrameworkConfig {
  /** Base URL path for Lucid admin (default: "/lucid") */
  basePath: string;
  /** Framework version */
  version: string;
  /** Enable debug mode */
  debug?: boolean;
  /** Development server port (default: 4321) */
  devPort?: number;
}

export interface CollectionsConfig {
  /** Map of collection aliases to Webflow collection slugs */
  [key: string]: string;
}

export interface LucidConfigFile {
  /** JSON Schema reference for IDE support */
  $schema?: string;
  framework: FrameworkConfig;
  storage: StorageConfig;
  domains: DomainsConfig;
  modules?: ModulesConfig;
  /** CMS collection name mappings */
  collections?: CollectionsConfig;
}

/**
 * Runtime configuration (loaded and processed)
 */
export interface LucidConfig {
  basePath: string;
  apiBasePath: string;
  version: string;
  debug: boolean;
  devPort: number;
  storage: {
    provider: 'r2' | 'vercel-blob';
    r2?: R2StorageConfig;
    vercelBlob?: VercelBlobConfig;
  };
  domains: {
    production: string[];
    staging: string[];
    local: string[];
  };
  modules: {
    paths: string[];
    exclude: string[];
  };
  collections: CollectionsConfig;
}

/**
 * Client-side config exposed via window.LucidConfig
 */
export interface LucidClientConfig {
  basePath: string;
  apiBasePath: string;
  manifestUrl?: string;
  bundleBaseUrl?: string;
  domains: DomainsConfig;
  collections?: CollectionsConfig;
  devPort?: number;
  debug?: boolean;
}
