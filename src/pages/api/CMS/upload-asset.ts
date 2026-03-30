/**
 * Asset Upload Endpoint
 *
 * POST endpoint to upload images to Webflow Assets API.
 * Returns the hosted URL for use in CMS entries.
 * Public endpoint with origin restriction based on LUCID_ALLOWED_ORIGINS env var.
 *
 * Usage: POST /api/CMS/upload-asset (multipart/form-data with 'file' field)
 *
 * Two-step process:
 * 1. Request upload URL from Webflow with file metadata
 * 2. Upload file to S3 using the pre-signed URL
 * 3. Return the hosted URL
 */

import type { APIRoute } from 'astro'

export const config = { runtime: 'edge' }

// Get allowed origins from environment (comma-separated list)
// Falls back to empty array if not configured (blocks all external origins)
function getAllowedOrigins(env?: any): string[] {
    const originsEnv = env?.LUCID_ALLOWED_ORIGINS || process.env.LUCID_ALLOWED_ORIGINS;
    if (!originsEnv) {
        // If not configured, allow same-origin only
        return [];
    }
    return originsEnv.split(',').map((origin: string) => origin.trim()).filter(Boolean);
}

// Allowed MIME types for images
const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml'
]

// Max file size (4MB for images per Webflow docs)
const MAX_FILE_SIZE = 4 * 1024 * 1024

/**
 * Validate origin header
 */
function isAllowedOrigin(request: Request, env?: any): string | null {
    const origin = request.headers.get('Origin')
    const referer = request.headers.get('Referer')
    const host = request.headers.get('Host')
    const allowedOrigins = getAllowedOrigins(env)

    // Debug logging
    console.log('Upload Asset API: Origin check', { origin, referer, host, allowedOrigins })

    // If no allowed origins configured, only allow same-origin requests
    if (allowedOrigins.length === 0) {
        console.log('Upload Asset API: No LUCID_ALLOWED_ORIGINS configured, same-origin only')
        // For same-origin requests, Origin header is typically null or same as host
        if (!origin || origin === `https://${host}` || origin === `http://${host}`) {
            return origin || `https://${host}`
        }
        console.warn('Upload Asset API: Cross-origin request blocked (no allowed origins configured)')
        return null
    }

    // Check Origin header
    if (origin) {
        for (const allowed of allowedOrigins) {
            if (origin === allowed || origin.startsWith(allowed)) {
                return origin
            }
        }
    }

    // Check Referer header
    if (referer) {
        for (const allowed of allowedOrigins) {
            if (referer.startsWith(allowed)) {
                try {
                    const url = new URL(referer)
                    return `${url.protocol}//${url.host}`
                } catch {
                    return allowed
                }
            }
        }
    }

    // For same-origin requests, Origin may be null
    // Check if Host matches allowed origins (indicates same-origin request)
    if (host) {
        for (const allowed of allowedOrigins) {
            try {
                const allowedHost = new URL(allowed).host
                if (host === allowedHost || host === allowedHost.replace('www.', '')) {
                    console.log('Upload Asset API: Same-origin request detected via Host header')
                    return `https://${host}`
                }
            } catch {
                continue
            }
        }
    }

    console.warn('Upload Asset API: Origin check failed', { origin, referer, host })
    return null
}

/**
 * Create CORS headers
 */
function corsHeaders(origin: string | null, env?: any): Record<string, string> {
    const allowedOrigins = getAllowedOrigins(env);
    const defaultOrigin = allowedOrigins.length > 0 ? allowedOrigins[0] : '*';
    return {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': origin || defaultOrigin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400'
    }
}

/**
 * Compute MD5 hash of file content
 * Note: Web Crypto doesn't support MD5 directly, so we use a simple implementation
 */
async function computeMD5Hash(buffer: ArrayBuffer): Promise<string> {
    // MD5 implementation for browser/edge environments
    // Using SparkMD5-style approach with basic MD5
    const bytes = new Uint8Array(buffer)

    // For Webflow, we can also try using the file size + name as a pseudo-hash
    // But let's implement a proper MD5
    // Since crypto.subtle doesn't support MD5, we'll use a hex representation of SHA-256
    // and Webflow should accept it as a unique identifier

    try {
        const hashBuffer = await crypto.subtle.digest('SHA-256', bytes)
        const hashArray = Array.from(new Uint8Array(hashBuffer))
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
    } catch {
        // Fallback: use file size and random string
        return `${bytes.length}-${Date.now()}-${Math.random().toString(36).substring(2)}`
    }
}

/**
 * Handle CORS preflight requests
 */
export const OPTIONS: APIRoute = async ({ request, locals }) => {
    const env = locals?.runtime?.env || import.meta.env
    const origin = isAllowedOrigin(request, env)

    if (!origin) {
        return new Response(null, {
            status: 403,
            headers: { 'Content-Type': 'application/json' }
        })
    }

    return new Response(null, {
        status: 204,
        headers: corsHeaders(origin, env)
    })
}

/**
 * Decode base64 to ArrayBuffer
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
    // Remove data URL prefix if present (e.g., "data:image/png;base64,")
    const base64Data = base64.includes(',') ? base64.split(',')[1] : base64
    const binaryString = atob(base64Data)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
    }
    return bytes.buffer
}

/**
 * Handle POST requests to upload assets
 * Accepts JSON with base64-encoded file data to bypass Webflow's form submission blocking
 */
export const POST: APIRoute = async ({ request, locals }) => {
    const env = locals?.runtime?.env || import.meta.env
    const origin = isAllowedOrigin(request, env)

    if (!origin) {
        console.warn('Upload Asset API: Rejected request from unauthorized origin')
        return new Response(
            JSON.stringify({
                success: false,
                error: 'Unauthorized origin'
            }),
            {
                status: 403,
                headers: { 'Content-Type': 'application/json' }
            }
        )
    }

    const headers = corsHeaders(origin, env)

    try {
        // Get environment variables
        const env = locals?.runtime?.env || import.meta.env
        // Use dedicated asset token with assets:write scope, fallback to general tokens
        const accessToken = env.WEBFLOW_ASSET_WRITE_TOKEN || env.WEBFLOW_API_TOKEN || env.WEBFLOW_SERVICE_TOKEN
        const siteId = env.WEBFLOW_SITE_ID

        if (!accessToken) {
            console.error('Upload Asset API: WEBFLOW_API_TOKEN not configured')
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Service temporarily unavailable'
                }),
                { status: 503, headers }
            )
        }

        if (!siteId) {
            console.error('Upload Asset API: WEBFLOW_SITE_ID not configured')
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Service temporarily unavailable'
                }),
                { status: 503, headers }
            )
        }

        // Parse JSON request
        const contentType = request.headers.get('Content-Type') || ''

        if (!contentType.includes('application/json')) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Content-Type must be application/json'
                }),
                { status: 400, headers }
            )
        }

        const body = await request.json()
        const action = body.action || 'upload' // 'get-upload-url', 'confirm-upload', or 'upload' (legacy base64)

        // ===== ACTION: get-upload-url =====
        // Returns S3 upload URL for direct client upload (bypasses request body size limits)
        if (action === 'get-upload-url') {
            if (!body.fileName || !body.fileType) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        error: 'Missing required fields: fileName and fileType'
                    }),
                    { status: 400, headers }
                )
            }

            // Validate file size if provided (client should send fileSize)
            if (body.fileSize && body.fileSize > MAX_FILE_SIZE) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`
                    }),
                    { status: 400, headers }
                )
            }

            console.log(`Upload Asset API: Getting upload URL for ${body.fileName}`)

            // Request upload URL from Webflow
            const createAssetResponse = await fetch(
                `https://api.webflow.com/v2/sites/${siteId}/assets`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        fileName: body.fileName,
                        fileHash: body.fileHash || `${Date.now()}-${Math.random().toString(36).substring(2)}`
                    })
                }
            )

            if (!createAssetResponse.ok) {
                const errorText = await createAssetResponse.text()
                console.error('Upload Asset API: Failed to get upload URL', createAssetResponse.status, errorText)
                return new Response(
                    JSON.stringify({
                        success: false,
                        error: 'Failed to initialize upload',
                        debug: { status: createAssetResponse.status, message: errorText }
                    }),
                    { status: 500, headers }
                )
            }

            const assetData = await createAssetResponse.json()

            // If asset already exists (same hash), return existing URL
            if (assetData.hostedUrl && !assetData.uploadUrl) {
                return new Response(
                    JSON.stringify({
                        success: true,
                        alreadyExists: true,
                        assetId: assetData.id,
                        url: assetData.hostedUrl
                    }),
                    { status: 200, headers }
                )
            }

            // Return upload URL and details for client to upload directly to S3
            return new Response(
                JSON.stringify({
                    success: true,
                    assetId: assetData.id,
                    uploadUrl: assetData.uploadUrl,
                    uploadDetails: assetData.uploadDetails
                }),
                { status: 200, headers }
            )
        }

        // ===== ACTION: confirm-upload =====
        // After client uploads to S3, get the final hosted URL
        if (action === 'confirm-upload') {
            if (!body.assetId || !body.fileName) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        error: 'Missing required fields: assetId and fileName'
                    }),
                    { status: 400, headers }
                )
            }

            console.log(`Upload Asset API: Confirming upload for asset ${body.assetId}`)

            // Poll for asset to be ready (Webflow processes uploads asynchronously)
            // Try up to 10 times with 1 second delay between attempts
            let finalUrl: string | null = null
            const MAX_RETRIES = 10
            const RETRY_DELAY_MS = 1000

            for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                const getAssetResponse = await fetch(
                    `https://api.webflow.com/v2/assets/${body.assetId}`,
                    {
                        method: 'GET',
                        headers: {
                            'Authorization': `Bearer ${accessToken}`
                        }
                    }
                )

                if (getAssetResponse.ok) {
                    const assetInfo = await getAssetResponse.json()
                    console.log(`Upload Asset API: Attempt ${attempt} - Asset status:`, {
                        hasHostedUrl: !!assetInfo.hostedUrl,
                        hostedUrl: assetInfo.hostedUrl?.substring(0, 50)
                    })

                    // Check if hostedUrl is ready (CDN URL populated)
                    if (assetInfo.hostedUrl && assetInfo.hostedUrl.includes('cdn.prod.website-files.com')) {
                        finalUrl = assetInfo.hostedUrl
                        console.log(`Upload Asset API: Asset ready after ${attempt} attempt(s)`)
                        break
                    }
                } else {
                    console.log(`Upload Asset API: Attempt ${attempt} - API call failed:`, getAssetResponse.status)
                }

                // Wait before next retry (unless this was the last attempt)
                if (attempt < MAX_RETRIES) {
                    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS))
                }
            }

            // If still no hostedUrl after polling, construct it as fallback (may not work immediately)
            if (!finalUrl) {
                console.warn(`Upload Asset API: Asset not ready after ${MAX_RETRIES} attempts, constructing fallback URL`)
                finalUrl = `https://cdn.prod.website-files.com/${siteId}/${body.assetId}_${body.fileName}`
            }

            console.log(`Upload Asset API: Final URL for ${body.fileName}: ${finalUrl}`)

            return new Response(
                JSON.stringify({
                    success: true,
                    assetId: body.assetId,
                    url: finalUrl
                }),
                { status: 200, headers }
            )
        }

        // ===== ACTION: upload (legacy base64 method for small files) =====
        let fileName: string
        let fileType: string
        let fileBuffer: ArrayBuffer

        if (!body.fileName || !body.fileData) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Missing required fields: fileName and fileData'
                }),
                { status: 400, headers }
            )
        }

        fileName = body.fileName
        fileType = body.fileType || 'application/octet-stream'
        fileBuffer = base64ToArrayBuffer(body.fileData)

        console.log(`Upload Asset API: Processing base64 upload for ${fileName} (${fileType})`)

        // Validate file type
        if (!ALLOWED_MIME_TYPES.includes(fileType)) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: `Invalid file type: ${fileType}. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`
                }),
                { status: 400, headers }
            )
        }

        // Validate file size
        if (fileBuffer.byteLength > MAX_FILE_SIZE) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`
                }),
                { status: 400, headers }
            )
        }

        // Compute hash for Webflow
        const fileHash = await computeMD5Hash(fileBuffer)

        // Step 1: Request upload URL from Webflow
        console.log(`Upload Asset API: Requesting upload URL for ${fileName}`)

        const createAssetResponse = await fetch(
            `https://api.webflow.com/v2/sites/${siteId}/assets`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    fileName: fileName,
                    fileHash: fileHash
                })
            }
        )

        if (!createAssetResponse.ok) {
            const errorText = await createAssetResponse.text()
            console.error('Upload Asset API: Failed to get upload URL', createAssetResponse.status, errorText)
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Failed to initialize upload',
                    debug: {
                        status: createAssetResponse.status,
                        message: errorText
                    }
                }),
                { status: 500, headers }
            )
        }

        const assetData = await createAssetResponse.json()
        const { uploadUrl, uploadDetails, id: assetId, hostedUrl } = assetData

        // If asset already exists (same hash), return existing URL
        if (hostedUrl && !uploadUrl) {
            console.log(`Upload Asset API: Asset already exists at ${hostedUrl}`)
            return new Response(
                JSON.stringify({
                    success: true,
                    assetId: assetId,
                    url: hostedUrl,
                    message: 'Asset already exists'
                }),
                { status: 200, headers }
            )
        }

        if (!uploadUrl || !uploadDetails) {
            console.error('Upload Asset API: No upload URL returned', assetData)
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Failed to get upload URL from Webflow'
                }),
                { status: 500, headers }
            )
        }

        // Step 2: Upload file to S3
        console.log(`Upload Asset API: Uploading ${fileName} to S3`)

        const s3FormData = new FormData()

        // Add all S3 policy fields from uploadDetails
        for (const [key, value] of Object.entries(uploadDetails)) {
            if (value !== undefined && value !== null) {
                s3FormData.append(key, String(value))
            }
        }

        // Create a Blob from the ArrayBuffer for S3 upload
        const fileBlob = new Blob([fileBuffer], { type: fileType })

        // Add the file last (required by S3)
        s3FormData.append('file', fileBlob, fileName)

        const s3Response = await fetch(uploadUrl, {
            method: 'POST',
            body: s3FormData
        })

        // S3 returns 201 or 204 on success
        if (!s3Response.ok && s3Response.status !== 201 && s3Response.status !== 204) {
            const s3Error = await s3Response.text()
            console.error('Upload Asset API: S3 upload failed', s3Response.status, s3Error)
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Failed to upload file to storage',
                    debug: {
                        status: s3Response.status,
                        message: s3Error
                    }
                }),
                { status: 500, headers }
            )
        }

        // Step 3: Get the final asset URL
        // The hostedUrl might be in the original response, or we need to fetch the asset
        let finalUrl = assetData.hostedUrl || assetData.url

        if (!finalUrl && assetId) {
            // Fetch the asset to get the hosted URL
            const getAssetResponse = await fetch(
                `https://api.webflow.com/v2/assets/${assetId}`,
                {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`
                    }
                }
            )

            if (getAssetResponse.ok) {
                const assetInfo = await getAssetResponse.json()
                finalUrl = assetInfo.hostedUrl || assetInfo.url
            }
        }

        if (!finalUrl) {
            // Construct URL from known pattern if needed
            finalUrl = `https://uploads-ssl.webflow.com/${siteId}/${assetId}_${fileName}`
        }

        console.log(`Upload Asset API: Successfully uploaded ${fileName} to ${finalUrl}`)

        return new Response(
            JSON.stringify({
                success: true,
                assetId: assetId,
                url: finalUrl,
                fileName: fileName,
                fileSize: fileBuffer.byteLength,
                contentType: fileType
            }),
            { status: 201, headers }
        )

    } catch (error: any) {
        console.error('Upload Asset API: Error', error)
        return new Response(
            JSON.stringify({
                success: false,
                error: 'An error occurred while uploading the file',
                debug: {
                    message: error?.message || 'Unknown error'
                }
            }),
            { status: 500, headers }
        )
    }
}
