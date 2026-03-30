/**
 * Public CMS Collection API
 *
 * This endpoint provides public access to Webflow CMS collections.
 * Uses server-side service token authentication - no client authentication required.
 *
 * Usage: GET /api/CMS/collection?collection={collectionSlug}&limit={limit}&offset={offset}
 *
 * Collection whitelist can be configured via LUCID_ALLOWED_COLLECTIONS env var (comma-separated)
 * or left empty to allow all collections.
 */

import type { APIRoute } from 'astro'
import { WebflowClient } from 'webflow-api'

export const config = { runtime: 'edge' }

// Cache configuration
const CACHE_TTL = 3600 * 24 // 24 hour in seconds
const STALE_WHILE_REVALIDATE = 86400 * 2 // 48 hours in seconds

// Rate limiting configuration
const RATE_LIMIT_MAX_REQUESTS = 30 // Maximum requests per window
const RATE_LIMIT_WINDOW_MS = 60000 // 1 minute window

interface CacheEntry {
    data: any
    timestamp: number
    etag?: string
}

interface RateLimitEntry {
    count: number
    resetAt: number
}

/**
 * Get allowed collections from environment or config
 * Returns null if all collections are allowed
 */
function getAllowedCollections(env: any): string[] | null {
    const allowedStr = env?.LUCID_ALLOWED_COLLECTIONS || import.meta.env.LUCID_ALLOWED_COLLECTIONS
    if (!allowedStr) return null // Allow all
    return allowedStr.split(',').map((s: string) => s.trim()).filter(Boolean)
}

export const GET: APIRoute = async ({ request, locals }) => {
    try {
        // Get client IP for rate limiting
        const clientIP =
            request.headers.get('CF-Connecting-IP') ||
            request.headers.get('X-Forwarded-For')?.split(',')[0] ||
            request.headers.get('X-Real-IP') ||
            'unknown'

        // Get environment variables with fallback for local development
        const env = locals?.runtime?.env || import.meta.env

        // Check rate limiting using KV storage
        if (env?.CMS_CACHE && clientIP !== 'unknown') {
            const rateLimitKey = `ratelimit:${clientIP}`
            try {
                const rateLimitData = (await env.CMS_CACHE.get(rateLimitKey, { type: 'json' })) as RateLimitEntry
                const now = Date.now()

                if (rateLimitData) {
                    // Check if window has expired
                    if (now < rateLimitData.resetAt) {
                        // Still within window
                        if (rateLimitData.count >= RATE_LIMIT_MAX_REQUESTS) {
                            const retryAfter = Math.ceil((rateLimitData.resetAt - now) / 1000)
                            return new Response(
                                JSON.stringify({
                                    success: false,
                                    error: 'Rate limit exceeded',
                                    message: `Too many requests. Please try again in ${retryAfter} seconds.`,
                                    retryAfter,
                                }),
                                {
                                    status: 429,
                                    headers: {
                                        'Content-Type': 'application/json',
                                        'Access-Control-Allow-Origin': '*',
                                        'Retry-After': retryAfter.toString(),
                                        'X-RateLimit-Limit': RATE_LIMIT_MAX_REQUESTS.toString(),
                                        'X-RateLimit-Remaining': '0',
                                        'X-RateLimit-Reset': new Date(rateLimitData.resetAt).toISOString(),
                                    },
                                }
                            )
                        }

                        // Increment counter
                        await env.CMS_CACHE.put(
                            rateLimitKey,
                            JSON.stringify({
                                count: rateLimitData.count + 1,
                                resetAt: rateLimitData.resetAt,
                            }),
                            { expirationTtl: Math.ceil((rateLimitData.resetAt - now) / 1000) }
                        )
                    } else {
                        // Window expired, reset counter
                        await env.CMS_CACHE.put(
                            rateLimitKey,
                            JSON.stringify({
                                count: 1,
                                resetAt: now + RATE_LIMIT_WINDOW_MS,
                            }),
                            { expirationTtl: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000) }
                        )
                    }
                } else {
                    // First request from this IP
                    await env.CMS_CACHE.put(
                        rateLimitKey,
                        JSON.stringify({
                            count: 1,
                            resetAt: now + RATE_LIMIT_WINDOW_MS,
                        }),
                        { expirationTtl: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000) }
                    )
                }
            } catch (rateLimitError) {
                console.warn('Rate limiting error:', rateLimitError)
                // Continue without rate limiting on error
            }
        }

        // Get query parameters
        const url = new URL(request.url)
        const collectionSlug = url.searchParams.get('collection')
        const offset = parseInt(url.searchParams.get('offset') || '0')
        const limit = parseInt(url.searchParams.get('limit') || '100')
        const fetchAll = url.searchParams.get('all')
        const forceRefresh = url.searchParams.get('refresh')
        const itemSlug = url.searchParams.get('slug')
        const debugParam = url.searchParams.get('debug')
        const debug = debugParam === 'true' || debugParam === '1' || debugParam === ''

        // Validate collection parameter
        if (!collectionSlug) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Collection parameter is required',
                }),
                {
                    status: 400,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Check if collection is allowed (if whitelist is configured)
        const allowedCollections = getAllowedCollections(env)
        if (allowedCollections && !allowedCollections.includes(collectionSlug)) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Collection not allowed for public access',
                }),
                {
                    status: 403,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Environment check
        if (!env) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Runtime environment not available',
                }),
                {
                    status: 500,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Get site ID from environment or query parameter (for local dev)
        const siteId = env.WEBFLOW_SITE_ID || url.searchParams.get('site_id')
        if (!siteId) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Site ID not configured. For local development, pass ?site_id=YOUR_SITE_ID',
                }),
                {
                    status: 500,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Access KV storage for caching
        const kv = env.CMS_CACHE
        const cacheKey = itemSlug
            ? `cms:${siteId}:${collectionSlug}:slug:${itemSlug}`
            : fetchAll
              ? `cms:${siteId}:${collectionSlug}:all`
              : `cms:${siteId}:${collectionSlug}:${offset}:${limit}`

        // Check cache first (unless force refresh or debug mode)
        if (!forceRefresh && !debug && kv) {
            try {
                const cached = (await kv.get(cacheKey, { type: 'json' })) as CacheEntry
                if (cached && cached.data) {
                    const cacheAge = Date.now() - cached.timestamp
                    const isStale = cacheAge > CACHE_TTL * 1000

                    // Return cached data if fresh
                    if (!isStale) {
                        return new Response(
                            JSON.stringify({
                                success: true,
                                collection: collectionSlug,
                                items: cached.data.items,
                                pagination: cached.data.pagination,
                                cached: true,
                                cacheAge: Math.floor(cacheAge / 1000),
                            }),
                            {
                                status: 200,
                                headers: {
                                    'Content-Type': 'application/json',
                                    'Access-Control-Allow-Origin': '*',
                                    'Cache-Control': `public, max-age=${CACHE_TTL}, stale-while-revalidate=${STALE_WHILE_REVALIDATE}`,
                                },
                            }
                        )
                    }
                }
            } catch (cacheError) {
                console.warn('Cache read error:', cacheError)
            }
        }

        // Get Webflow service token from environment
        const accessToken = env.WEBFLOW_API_TOKEN || env.WEBFLOW_SERVICE_TOKEN

        if (!accessToken) {
            console.error('CMS Collection API: WEBFLOW_API_TOKEN not configured')
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Service temporarily unavailable',
                }),
                {
                    status: 503,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Initialize Webflow client
        const webflow = new WebflowClient({ accessToken })

        // Get all collections to find the one we need
        const collectionsResponse = await webflow.collections.list(siteId)
        const collections = collectionsResponse?.collections || []

        // Find the collection by slug
        const collection = collections.find(
            (c) =>
                c.slug === collectionSlug || c.displayName?.toLowerCase().replace(/[^a-z0-9]+/g, '-') === collectionSlug
        )

        if (!collection) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: `Collection '${collectionSlug}' not found`,
                }),
                {
                    status: 404,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Debug mode: return raw items for field inspection
        if (debug) {
            const debugResponse = await webflow.collections.items.listItems(collection.id, { offset: 0, limit: 100 })
            const debugItems = debugResponse?.items || []

            if (debugItems.length === 0) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        debug: true,
                        error: 'No items found in collection',
                    }),
                    {
                        status: 404,
                        headers: {
                            'Content-Type': 'application/json',
                            'Access-Control-Allow-Origin': '*',
                        },
                    }
                )
            }

            // Get collection schema
            const collectionDetails = await webflow.collections.get(collection.id)

            return new Response(
                JSON.stringify(
                    {
                        success: true,
                        debug: true,
                        collection: collectionSlug,
                        collectionId: collection.id,
                        schema: {
                            displayName: collectionDetails.displayName,
                            singularName: collectionDetails.singularName,
                            fields:
                                collectionDetails.fields?.map((f) => ({
                                    slug: f.slug,
                                    displayName: f.displayName,
                                    type: f.type,
                                    required: f.isRequired,
                                })) || [],
                        },
                        items: debugItems.slice(0, 5).map((item) => ({
                            id: item.id,
                            slug: item.slug,
                            isDraft: item.isDraft,
                            isArchived: item.isArchived,
                            fieldData: item.fieldData,
                        })),
                        totalItemsInCollection: debugResponse?.pagination?.total || 0,
                    },
                    null,
                    2
                ),
                {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json',
                        'Access-Control-Allow-Origin': '*',
                    },
                }
            )
        }

        // Fetch collection items
        let items: any[] = []
        let pagination = { total: 0, offset: 0, limit: 100 }

        if (fetchAll) {
            // Fetch ALL items using pagination
            let currentOffset = 0
            const pageLimit = 100
            let hasMore = true

            while (hasMore) {
                const pageResponse = await webflow.collections.items.listItems(collection.id, {
                    offset: currentOffset,
                    limit: pageLimit,
                })

                const pageItems = pageResponse?.items || []
                items = items.concat(pageItems)

                const pagePagination = pageResponse?.pagination || { total: 0 }
                pagination.total = pagePagination.total || 0

                currentOffset += pageItems.length
                hasMore = currentOffset < pagination.total && pageItems.length === pageLimit

                // Safety check to prevent infinite loops
                if (currentOffset > 10000) {
                    console.warn('Safety limit reached: stopping at 10000 items')
                    break
                }
            }

            pagination.offset = 0
            pagination.limit = items.length
        } else {
            // Regular paginated fetch
            const itemsResponse = await webflow.collections.items.listItems(collection.id, { offset, limit })

            items = itemsResponse?.items || []
            pagination = itemsResponse?.pagination || { total: 0, offset, limit }
        }

        // Process and filter items
        // After Webflow's July 2025 API changes:
        // - isDraft: true + lastPublished: null = true draft (exclude)
        // - isDraft: true + lastPublished: timestamp = published with changes (INCLUDE)
        // - isDraft: false = published (include)
        const processedItems = items
            .filter((item) => {
                if (item.isArchived) return false
                if (item.lastPublished) return true
                return false
            })
            .map((item) => ({
                id: item.id || item.itemId,
                name: item.fieldData?.name || 'Untitled',
                slug: item.slug || item.fieldData?.slug,
                ...item.fieldData,
            }))

        // Prepare response data
        const responseData = {
            items: processedItems,
            pagination: {
                offset: pagination.offset || offset,
                limit: pagination.limit || limit,
                total: pagination.total || 0,
                hasMore: pagination.offset + processedItems.length < pagination.total,
            },
        }

        // Cache the response
        if (kv) {
            try {
                const cacheEntry: CacheEntry = {
                    data: responseData,
                    timestamp: Date.now(),
                }

                await kv.put(cacheKey, JSON.stringify(cacheEntry), {
                    expirationTtl: CACHE_TTL + STALE_WHILE_REVALIDATE,
                })
            } catch (cacheError) {
                console.error('Cache write error:', cacheError)
            }
        }

        // Return fresh data
        return new Response(
            JSON.stringify({
                success: true,
                collection: collectionSlug,
                ...responseData,
                cached: false,
            }),
            {
                status: 200,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                    'Cache-Control': `public, max-age=${CACHE_TTL}, stale-while-revalidate=${STALE_WHILE_REVALIDATE}`,
                },
            }
        )
    } catch (error: any) {
        console.error('Collection API error:', error)

        // Try to return stale cache on error if available
        const url = new URL(request.url)
        const collectionSlug = url.searchParams.get('collection')
        const offset = parseInt(url.searchParams.get('offset') || '0')
        const limit = parseInt(url.searchParams.get('limit') || '100')
        const fetchAll = url.searchParams.get('all') === 'true'
        const itemSlug = url.searchParams.get('slug')

        const env = locals?.runtime?.env
        if (env && env.CMS_CACHE && env.WEBFLOW_SITE_ID && collectionSlug) {
            const cacheKey = itemSlug
                ? `cms:${env.WEBFLOW_SITE_ID}:${collectionSlug}:slug:${itemSlug}`
                : fetchAll
                  ? `cms:${env.WEBFLOW_SITE_ID}:${collectionSlug}:all`
                  : `cms:${env.WEBFLOW_SITE_ID}:${collectionSlug}:${offset}:${limit}`
            try {
                const cached = (await env.CMS_CACHE.get(cacheKey, { type: 'json' })) as CacheEntry
                if (cached && cached.data) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            collection: collectionSlug,
                            items: cached.data.items,
                            pagination: cached.data.pagination,
                            cached: true,
                            cacheAge: Math.floor((Date.now() - cached.timestamp) / 1000),
                            warning: 'Serving stale cache due to API error',
                        }),
                        {
                            status: 200,
                            headers: {
                                'Content-Type': 'application/json',
                                'Access-Control-Allow-Origin': '*',
                                'Cache-Control': 'no-cache',
                            },
                        }
                    )
                }
            } catch (staleCacheError) {
                console.error('Stale cache read error:', staleCacheError)
            }
        }

        return new Response(
            JSON.stringify({
                success: false,
                error: 'Service temporarily unavailable',
            }),
            {
                status: 503,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                },
            }
        )
    }
}

// Handle preflight requests for CORS
export const OPTIONS: APIRoute = async () => {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
        },
    })
}
