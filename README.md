# Lucid Framework

A modular code injection and bundling framework for Webflow sites. Lucid enables you to create reusable JavaScript modules that can be automatically bundled and deployed to your Webflow pages.

## Features

- **Modular Architecture**: Write self-contained modules with dependencies
- **Automatic Bundling**: Scan pages and create optimized bundles
- **Smart Code Splitting**: Global modules for shared code, page-specific bundles for unique functionality
- **Multiple Storage Options**: Deploy to Cloudflare R2 or Vercel Blob
- **Webflow Integration**: OAuth authentication and automatic code injection
- **Development Mode**: Hot-reload support for local development

## Quick Start

### 1. Clone and Install

```bash
git clone https://github.com/your-org/lucid-framework.git
cd lucid-framework
npm install
```

### 2. Configure Environment

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Required environment variables:
- `WEBFLOW_CLIENT_ID` - Your Webflow OAuth app client ID
- `WEBFLOW_CLIENT_SECRET` - Your Webflow OAuth app client secret
- `WEBFLOW_SITE_URL` - Your Webflow site URL (e.g., `https://your-site.webflow.io`)

### 3. Configure Storage

Edit `lucid.config.json` to configure your storage provider:

**For Cloudflare R2:**
```json
{
  "storage": {
    "provider": "r2",
    "r2": {
      "bucketName": "your-bucket-name",
      "publicUrl": "https://your-r2-domain.com"
    }
  }
}
```

**For Vercel Blob:**
```json
{
  "storage": {
    "provider": "vercel-blob",
    "vercelBlob": {
      "token": "${VERCEL_BLOB_RW_TOKEN}",
      "basePath": "lucid/scripts"
    }
  }
}
```

### 4. Run Development Server

```bash
npm run dev
```

Visit `http://localhost:4321/lucid/admin` to access the admin interface.

## Creating Modules

Modules are self-contained JavaScript/TypeScript files that export a `register` function:

```typescript
// src/modules/myModule.ts
import { Module } from '../lib/types';

const myModule: Module = {
  name: 'myModule',
  version: '1.0.0',

  register() {
    // Initialize your module
    console.log('My module loaded!');
  },

  unregister() {
    // Cleanup when module is removed
  }
};

export default myModule;
```

Use modules in your Webflow pages by adding the `data-module` attribute:

```html
<div data-module="myModule"></div>
```

## Configuration

### lucid.config.json

| Field | Description |
|-------|-------------|
| `framework.basePath` | URL path prefix for the framework (default: `/lucid`) |
| `framework.version` | Framework version |
| `framework.debug` | Enable debug logging |
| `framework.devPort` | Development server port (default: `4321`) |
| `storage.provider` | Storage provider: `r2` or `vercel-blob` |
| `domains.production` | Production domain(s) for environment detection |
| `domains.staging` | Staging domain(s) |
| `modules.paths` | Paths to scan for modules |
| `collections` | CMS collection slug mappings |

### Environment Variables

| Variable | Description |
|----------|-------------|
| `LUCID_BASE_PATH` | Override the base path (default: `/lucid`) |
| `LUCID_STORAGE_PROVIDER` | Override storage provider |
| `LUCID_R2_PUBLIC_URL` | R2 public URL |
| `LUCID_DEBUG` | Enable debug mode (`true`/`false`) |
| `WEBFLOW_CLIENT_ID` | Webflow OAuth client ID |
| `WEBFLOW_CLIENT_SECRET` | Webflow OAuth client secret |
| `WEBFLOW_SITE_URL` | Your Webflow site URL |
| `VERCEL_BLOB_RW_TOKEN` | Vercel Blob read-write token |

## Deployment

### Cloudflare Workers (Recommended)

1. Configure `wrangler.jsonc` with your R2 bucket bindings
2. Deploy with: `npm run deploy`

### Vercel

1. Set `VERCEL_BLOB_RW_TOKEN` in your environment
2. Configure `lucid.config.json` with `provider: "vercel-blob"`
3. Deploy with Vercel CLI or Git integration

## Architecture

```
lucid-framework/
├── src/
│   ├── lib/              # Core libraries
│   │   ├── config.ts     # Configuration loader
│   │   ├── storage/      # Storage abstraction
│   │   └── auth-*.ts     # Authentication
│   ├── modules/          # Your modules
│   ├── pages/            # Astro pages & API routes
│   └── scripts/          # Client-side scripts
├── public/
│   ├── lucid-core.js     # Framework core (injected into pages)
│   └── lucid-loader.js   # Development loader
├── lucid.config.json     # Framework configuration
└── wrangler.jsonc        # Cloudflare Workers config
```

## Admin Interface

Access the admin interface at `/{basePath}/admin` after authentication:

- **Scan Pages**: Detect modules used on your Webflow pages
- **Build Bundles**: Create optimized bundles for production
- **Deploy**: Upload bundles to your storage provider
- **Inject Code**: Automatically add bundle loaders to your pages

## Development

### Local Development with Hot Reload

```bash
npm run dev
```

Add `?dev=true` to any page URL to enable development mode, which loads modules from the local dev server instead of production bundles.

### Building for Production

```bash
npm run build
```

### Running Tests

```bash
npm run test
```

## License

MIT License - see [LICENSE](LICENSE) for details.
