/**
 * Lucid Framework Configuration Loader
 * Loads configuration from lucid.config.json and environment variables
 */

import type { LucidConfig, LucidConfigFile, LucidClientConfig } from './types/config-types';

let cachedConfig: LucidConfig | null = null;

/**
 * Resolve environment variable references in config values
 * Supports ${ENV_VAR_NAME} syntax
 */
function resolveEnvVars(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, envVar) => {
    return process.env[envVar] || '';
  });
}

/**
 * Load and parse the configuration
 * Priority: Environment variables > lucid.config.json > defaults
 */
export function loadConfig(): LucidConfig {
  if (cachedConfig) return cachedConfig;

  // Default configuration
  const defaults: LucidConfig = {
    basePath: '/lucid',
    apiBasePath: '/lucid/api',
    version: '2.0.0',
    debug: false,
    devPort: 4321,
    storage: {
      provider: 'r2',
    },
    domains: {
      production: [],
      staging: [],
      local: ['localhost', '127.0.0.1', '::1'],
    },
    modules: {
      paths: ['./src/modules'],
      exclude: [],
    },
    collections: {},
  };

  // Try to load from lucid.config.json (at build time this would be imported)
  let fileConfig: LucidConfigFile | null = null;

  // In server context, try to read the config file
  // Note: In Astro, this would typically be handled via import
  try {
    // This will be replaced with actual file loading in the build process
    // For now, we rely on environment variables
  } catch {
    // Config file not found, using defaults + env vars
  }

  // Environment variable overrides
  const basePath = process.env.LUCID_BASE_PATH || fileConfig?.framework?.basePath || defaults.basePath;
  const storageProvider = (process.env.LUCID_STORAGE_PROVIDER || fileConfig?.storage?.provider || defaults.storage.provider) as 'r2' | 'vercel-blob';

  cachedConfig = {
    basePath,
    apiBasePath: `${basePath}/api`,
    version: fileConfig?.framework?.version || defaults.version,
    debug: process.env.LUCID_DEBUG === 'true' || fileConfig?.framework?.debug || defaults.debug,
    devPort: parseInt(process.env.LUCID_DEV_PORT || '') || fileConfig?.framework?.devPort || defaults.devPort,
    storage: {
      provider: storageProvider,
      r2: fileConfig?.storage?.r2 ? {
        bucketName: process.env.LUCID_R2_BUCKET || fileConfig.storage.r2.bucketName,
        publicUrl: process.env.LUCID_R2_PUBLIC_URL || fileConfig.storage.r2.publicUrl,
        endpoint: fileConfig.storage.r2.endpoint,
      } : undefined,
      vercelBlob: fileConfig?.storage?.vercelBlob ? {
        token: resolveEnvVars(fileConfig.storage.vercelBlob.token),
        basePath: fileConfig.storage.vercelBlob.basePath,
      } : undefined,
    },
    domains: {
      production: fileConfig?.domains?.production || defaults.domains.production,
      staging: fileConfig?.domains?.staging || defaults.domains.staging,
      local: fileConfig?.domains?.local || defaults.domains.local,
    },
    modules: {
      paths: fileConfig?.modules?.paths || defaults.modules.paths,
      exclude: fileConfig?.modules?.exclude || defaults.modules.exclude,
    },
    collections: fileConfig?.collections || defaults.collections,
  };

  return cachedConfig;
}

/**
 * Get configuration (alias for loadConfig)
 */
export function getConfig(): LucidConfig {
  return loadConfig();
}

/**
 * Get a collection slug by its alias
 * Returns the alias itself if no mapping exists
 */
export function getCollection(key: string): string {
  const config = loadConfig();
  return config.collections[key] || key;
}

/**
 * Get the API base path
 */
export function getApiBasePath(): string {
  return loadConfig().apiBasePath;
}

/**
 * Get the framework base path
 */
export function getBasePath(): string {
  return loadConfig().basePath;
}

/**
 * Check if debug mode is enabled
 */
export function isDebugMode(): boolean {
  return loadConfig().debug;
}

/**
 * Generate client-side configuration for window.LucidConfig
 * This is a subset of the full config safe to expose to the browser
 */
export function getClientConfig(manifestUrl?: string, bundleBaseUrl?: string): LucidClientConfig {
  const config = loadConfig();
  return {
    basePath: config.basePath,
    apiBasePath: config.apiBasePath,
    manifestUrl,
    bundleBaseUrl,
    domains: config.domains,
    collections: config.collections,
    devPort: config.devPort,
    debug: config.debug,
  };
}

/**
 * Clear cached config (useful for testing)
 */
export function clearConfigCache(): void {
  cachedConfig = null;
}
