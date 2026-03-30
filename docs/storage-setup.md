# Storage Setup Guide

Lucid Framework supports two storage providers for hosting your bundled modules:

1. **Cloudflare R2** - Recommended for Cloudflare deployments
2. **Vercel Blob** - Recommended for Vercel deployments

## Cloudflare R2 Setup

### 1. Create an R2 Bucket

1. Log in to your Cloudflare dashboard
2. Go to **R2 Object Storage**
3. Click **Create bucket**
4. Name it (e.g., `lucid-scripts`)
5. Choose your preferred location

### 2. Configure Public Access

For bundles to be accessible from your Webflow site, you need to set up public access:

**Option A: Custom Domain (Recommended)**

1. In your R2 bucket settings, go to **Settings > Public access**
2. Click **Connect Domain**
3. Enter your custom domain (e.g., `scripts.yourdomain.com`)
4. Add the required DNS records

**Option B: R2.dev Subdomain**

1. In your R2 bucket settings, go to **Settings > Public access**
2. Enable **R2.dev subdomain**
3. Note the generated URL

### 3. Configure wrangler.jsonc

Add your R2 bucket binding to `wrangler.jsonc`:

```json
{
  "r2_buckets": [
    {
      "binding": "WEBFLOW_SCRIPTS",
      "bucket_name": "lucid-scripts"
    }
  ]
}
```

### 4. Configure Environment

Add to your `.env` file:

```bash
LUCID_STORAGE_PROVIDER=r2
LUCID_R2_PUBLIC_URL=https://scripts.yourdomain.com
```

### 5. Update lucid.config.json

```json
{
  "storage": {
    "provider": "r2",
    "r2": {
      "bucketName": "lucid-scripts",
      "publicUrl": "https://scripts.yourdomain.com"
    }
  }
}
```

## Vercel Blob Setup

### 1. Create a Blob Store

1. Go to your Vercel dashboard
2. Navigate to **Storage**
3. Click **Create Database** > **Blob**
4. Name your store
5. Connect it to your project

### 2. Get Your Token

1. In the Blob store settings, go to **Tokens**
2. Create a new token with read-write access
3. Copy the token value

### 3. Configure Environment

Add to your `.env` file:

```bash
LUCID_STORAGE_PROVIDER=vercel-blob
VERCEL_BLOB_RW_TOKEN=vercel_blob_rw_xxxxxxxxxxxxxx
```

### 4. Update lucid.config.json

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

Note: The `${VERCEL_BLOB_RW_TOKEN}` syntax reads from environment variables at runtime.

## Storage Structure

Regardless of provider, bundles are organized as follows:

```
/bundles/
  ├── {siteId}/
  │   ├── {version}/
  │   │   ├── manifest.json
  │   │   ├── vendor.js
  │   │   ├── global.js
  │   │   └── pages/
  │   │       ├── home.js
  │   │       ├── about.js
  │   │       └── ...
  │   └── latest/
  │       └── ... (symlink or copy of latest version)
```

## Migrating Between Providers

To migrate from one provider to another:

1. Update `lucid.config.json` with new provider settings
2. Update environment variables
3. Re-deploy your bundles using the admin interface
4. Update any hardcoded URLs in your Webflow custom code (if applicable)

## Troubleshooting

### R2: CORS Errors

If you see CORS errors, add CORS headers to your R2 bucket:

1. Go to R2 bucket **Settings**
2. Add CORS configuration:

```json
[
  {
    "AllowedOrigins": ["https://your-webflow-site.webflow.io", "https://yourdomain.com"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

### Vercel Blob: Token Errors

If uploads fail with authentication errors:

1. Verify your token has read-write permissions
2. Check that `VERCEL_BLOB_RW_TOKEN` is correctly set
3. Ensure the token is connected to the correct project

### General: Bundles Not Loading

1. Check browser console for specific errors
2. Verify the public URL is accessible
3. Check that bundles were deployed successfully in admin
4. Verify `window.LucidConfig.bundleBaseUrl` is set correctly
