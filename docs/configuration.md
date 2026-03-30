# Configuration Guide

Lucid Framework can be configured through the `lucid.config.json` file and environment variables.

## lucid.config.json

This is the primary configuration file. It supports JSON schema validation for IDE autocompletion.

```json
{
  "$schema": "./lucid.schema.json",
  "framework": {
    "basePath": "/lucid",
    "version": "2.0.0",
    "debug": false,
    "devPort": 4321
  },
  "storage": {
    "provider": "r2",
    "r2": {
      "bucketName": "lucid-scripts",
      "publicUrl": "https://your-r2-domain.com"
    }
  },
  "domains": {
    "production": ["example.com", "www.example.com"],
    "staging": ["staging.example.webflow.io"],
    "local": ["localhost", "127.0.0.1"]
  },
  "modules": {
    "paths": ["./src/modules"],
    "exclude": ["testModule"]
  },
  "collections": {
    "testimonials": "testimonials",
    "blogPosts": "blog-posts"
  }
}
```

## Configuration Options

### Framework Settings

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `framework.basePath` | string | `/lucid` | URL path prefix for all framework routes |
| `framework.version` | string | `2.0.0` | Framework version |
| `framework.debug` | boolean | `false` | Enable debug logging |
| `framework.devPort` | number | `4321` | Development server port |

### Storage Settings

| Option | Type | Description |
|--------|------|-------------|
| `storage.provider` | `"r2"` \| `"vercel-blob"` | Storage provider to use |
| `storage.r2.bucketName` | string | Cloudflare R2 bucket name |
| `storage.r2.publicUrl` | string | Public URL for R2 bucket |
| `storage.vercelBlob.token` | string | Vercel Blob token (use `${ENV_VAR}` syntax) |
| `storage.vercelBlob.basePath` | string | Base path within Vercel Blob storage |

### Domain Settings

| Option | Type | Description |
|--------|------|-------------|
| `domains.production` | string[] | Production domain(s) for environment detection |
| `domains.staging` | string[] | Staging/preview domain(s) |
| `domains.local` | string[] | Local development domains |

### Module Settings

| Option | Type | Description |
|--------|------|-------------|
| `modules.paths` | string[] | Paths to scan for module files |
| `modules.exclude` | string[] | Module names to exclude from bundling |

### Collection Mappings

The `collections` object maps friendly names to Webflow CMS collection slugs:

```json
{
  "collections": {
    "testimonials": "customer-testimonials",
    "blogPosts": "blog-articles"
  }
}
```

Use these in your modules:
```typescript
const config = window.LucidConfig || {};
const collectionSlug = config.collections?.testimonials || 'testimonials';
```

## Environment Variables

Environment variables override configuration file values.

### Required Variables

| Variable | Description |
|----------|-------------|
| `WEBFLOW_CLIENT_ID` | Webflow OAuth app client ID |
| `WEBFLOW_CLIENT_SECRET` | Webflow OAuth app client secret |
| `WEBFLOW_SITE_URL` | Your Webflow site URL |

### Framework Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LUCID_BASE_PATH` | `/lucid` | Override framework base path |
| `LUCID_DEV_PORT` | `4321` | Development server port |
| `LUCID_DEBUG` | `false` | Enable debug mode |
| `LUCID_STORAGE_PROVIDER` | `r2` | Storage provider |

### Storage Variables

**Cloudflare R2:**
| Variable | Description |
|----------|-------------|
| `LUCID_R2_PUBLIC_URL` | Public URL for R2 bucket |
| `LUCID_R2_BUCKET` | R2 bucket name |

**Vercel Blob:**
| Variable | Description |
|----------|-------------|
| `VERCEL_BLOB_RW_TOKEN` | Vercel Blob read-write token |

### Security Variables

| Variable | Description |
|----------|-------------|
| `STATUS_CHECK_SECRET` | Secret for automated status checks |
| `LUCID_ALLOWED_COLLECTIONS` | Comma-separated list of allowed CMS collections |

## Priority Order

Configuration values are resolved in this order (highest priority first):

1. Environment variables
2. `lucid.config.json` file
3. Default values

## Client-Side Configuration

The framework injects a `window.LucidConfig` object on your Webflow pages:

```javascript
window.LucidConfig = {
  basePath: "/lucid",
  apiBasePath: "/lucid/api",
  manifestUrl: "https://storage.example.com/manifest.json",
  bundleBaseUrl: "https://storage.example.com/bundles",
  domains: {
    production: ["example.com"],
    staging: [],
    local: ["localhost"]
  },
  collections: {
    testimonials: "testimonials"
  },
  devPort: 4321,
  debug: false
};
```

Use this in your modules to access configuration:

```typescript
const config = window.LucidConfig || {};
const apiBase = config.apiBasePath || '/lucid/api';

// Fetch from CMS
const response = await fetch(`${apiBase}/CMS/collection/testimonials`);
```
