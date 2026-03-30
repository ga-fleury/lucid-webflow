import type { APIRoute } from 'astro';
import { WebflowClient } from 'webflow-api';
import { validateSessionFromRequest } from '../../../lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        // Validate session
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        const accessToken = session.accessToken;
        if (!accessToken) {
            return new Response(
                JSON.stringify({ success: false, error: 'No access token available' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get environment variables
        const env = locals?.runtime?.env;
        if (!env) {
            return new Response(
                JSON.stringify({ success: false, error: 'Runtime environment not available' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get request body
        const { siteId } = await request.json();
        if (!siteId) {
            return new Response(
                JSON.stringify({ success: false, error: 'Site ID is required' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Initialize Webflow client
        const webflow = new WebflowClient({ accessToken });
        let searchIndex = [];
        let progress = 0;
        const progressUpdates = [];
        let retryCount = 0;
        let totalApiCalls = 0;
        let rateLimitHits = 0;

        // Rate limiting configuration
        const RATE_LIMIT_DELAY = 1000; // 1 second between API calls
        const MAX_RETRIES = 3;
        const RETRY_DELAYS = [5000, 10000, 20000]; // 5s, 10s, 20s exponential backoff

        // Helper function to send progress update
        const updateProgress = (percentage, message, details) => {
            progress = percentage;
            progressUpdates.push({ percentage, message, details, timestamp: Date.now() });
        };

        // Helper function to add delay between API calls
        const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

        // Helper function to handle rate-limited API calls with retry logic
        const apiCallWithRetry = async (apiCall, context = '', maxRetries = MAX_RETRIES) => {
            for (let attempt = 0; attempt <= maxRetries; attempt++) {
                try {
                    totalApiCalls++;
                    
                    // Add delay before API call (except first call)
                    if (totalApiCalls > 1) {
                        await delay(RATE_LIMIT_DELAY);
                    }
                    
                    const result = await apiCall();
                    return result;
                    
                } catch (error) {
                    const isRateLimit = error.message.toLowerCase().includes('too many requests') || 
                                      error.message.toLowerCase().includes('rate limit') ||
                                      error.status === 429;
                    
                    if (isRateLimit && attempt < maxRetries) {
                        rateLimitHits++;
                        const delayMs = RETRY_DELAYS[attempt] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
                        
                        updateProgress(
                            progress,
                            `Rate limit hit - waiting ${delayMs/1000}s...`,
                            `${context} - Retry ${attempt + 1}/${maxRetries}`
                        );
                        
                        await delay(delayMs);
                        continue;
                    }
                    
                    // If not rate limit error, or max retries exceeded, throw error
                    throw error;
                }
            }
        };

        try {
            updateProgress(10, 'Initializing...', 'Starting crawl process');

            // --- Step 1: Fetch and process CMS Content ---
            updateProgress(20, 'Fetching CMS collections...', 'Loading collection data from Webflow');
            
            const collectionsResponse = await apiCallWithRetry(
                () => webflow.collections.list(siteId),
                'Fetching collections'
            );
            const collections = collectionsResponse?.collections || collectionsResponse || [];
            
            if (Array.isArray(collections)) {
                const totalCollections = collections.length;
                
                for (let i = 0; i < collections.length; i++) {
                    const collection = collections[i];
                    const collectionProgress = 20 + (30 * (i / totalCollections));
                    
                    updateProgress(
                        Math.round(collectionProgress),
                        `Processing collection: ${collection.displayName}`,
                        `${i + 1} of ${totalCollections} collections`
                    );
                    
                    const items = await fetchAllCollectionItems(webflow, collection.id, apiCallWithRetry);
                    
                    for (const item of items) {
                        if (item.isDraft || item.isArchived) continue;
                        
                        // Extract content (simplified version)
                        const contentFields = [
                            'body', 'rich-text', 'description', 'content', 'text',
                            'post-body', 'post-content', 'article-body', 'main-content',
                            'summary', 'excerpt', 'intro', 'details', 'copy'
                        ];
                        let contentBlock = '';
                        
                        for (const field of contentFields) {
                            if (item.fieldData[field]) {
                                const fieldContent = sanitizeHtml(item.fieldData[field]);
                                if (fieldContent.length > 0) {
                                    contentBlock += fieldContent + ' ';
                                }
                            }
                        }
                        
                        // Generate URL
                        const itemSlug = item.slug || item.fieldData?.slug || item.fieldData?.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || item.id;
                        const collectionSlug = collection.slug || collection.displayName?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'items';
                        
                        let itemUrl;
                        if (collection.parentFolder && collection.parentFolder.slug) {
                            itemUrl = `/${collection.parentFolder.slug}/${collectionSlug}/${itemSlug}`;
                        } else {
                            itemUrl = `/${collectionSlug}/${itemSlug}`;
                        }
                        
                        const finalContent = contentBlock.trim() || `${collection.displayName}: ${item.fieldData.name}`;
                        
                        searchIndex.push({
                            id: item.id,
                            title: item.fieldData.name || 'Untitled',
                            url: itemUrl,
                            type: collection.displayName,
                            content: finalContent,
                            summary: sanitizeHtml(item.fieldData.summary || item.fieldData.description || '').substring(0, 150) || `${collection.displayName} item: ${item.fieldData.name}`,
                            image: item.fieldData.main_image ? item.fieldData.main_image.url : null
                        });
                    }
                }
            }

            // --- Step 2: Fetch and process Static Pages ---
            updateProgress(60, 'Fetching static pages...', 'Loading page data from Webflow');
            
            const pagesResponse = await apiCallWithRetry(
                () => webflow.pages.list(siteId),
                'Fetching pages'
            );
            const pages = pagesResponse?.pages || pagesResponse || [];
            
            if (Array.isArray(pages)) {
                const staticPages = pages.filter(page => {
                    const isStaticPage = !page.pageType || page.pageType === 'static' || page.pageType === 'page';
                    const isProtected = page.isPasswordProtected === true;
                    return isStaticPage && !isProtected;
                });
                
                const totalPages = staticPages.length;
                
                for (let i = 0; i < staticPages.length; i++) {
                    const page = staticPages[i];
                    const pageProgress = 60 + (35 * (i / totalPages));
                    
                    updateProgress(
                        Math.round(pageProgress),
                        `Processing page: ${page.title}`,
                        `${i + 1} of ${totalPages} pages`
                    );
                    
                    try {
                        const pageDom = await apiCallWithRetry(
                            () => webflow.pages.getContent(page.id),
                            `Fetching content for page: ${page.title}`
                        );
                        let pageContent = '';
                        
                        if (pageDom) {
                            pageContent = extractContentFromDom(pageDom);
                        }
                        
                        // Generate URL
                        const pageSlug = page.slug || page.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || page.id;
                        
                        let pageUrl;
                        if (pageSlug === 'home' || page.title?.toLowerCase() === 'home') {
                            pageUrl = '/';
                        } else if (page.parentFolder && page.parentFolder.slug) {
                            pageUrl = `/${page.parentFolder.slug}/${pageSlug}`;
                        } else {
                            pageUrl = `/${pageSlug}`;
                        }
                        
                        if (pageContent.trim().length > 0 || page.title) {
                            const pageEntry = {
                                id: page.id,
                                title: page.title,
                                url: pageUrl,
                                type: 'Page',
                                content: pageContent.trim() || `Page: ${page.title}`,
                                summary: page.seoDescription ? page.seoDescription.substring(0, 150) : `Static page: ${page.title}`,
                                image: page.openGraphImage ? page.openGraphImage.url : null
                            };
                            searchIndex.push(pageEntry);
                        }
                    } catch (domError) {
                        console.error(`Could not fetch DOM for page ${page.title}:`, domError.message);
                    }
                }
            }

            updateProgress(100, 'Crawl complete!', `Generated ${searchIndex.length} search index items`);
            
            return new Response(
                JSON.stringify({
                    success: true,
                    searchIndex,
                    progressUpdates,
                    summary: {
                        totalItems: searchIndex.length,
                        cmsItems: searchIndex.filter(item => item.type !== 'Page').length,
                        pageItems: searchIndex.filter(item => item.type === 'Page').length,
                        contentTypes: [...new Set(searchIndex.map(item => item.type))].length
                    },
                    rateLimitingStats: {
                        totalApiCalls,
                        rateLimitHits,
                        successRate: ((totalApiCalls - rateLimitHits) / totalApiCalls * 100).toFixed(1) + '%'
                    }
                }),
                { status: 200, headers: { "Content-Type": "application/json" } }
            );

        } catch (crawlError) {
            console.error('Error during crawling:', crawlError);
            return new Response(
                JSON.stringify({
                    success: false,
                    error: crawlError.message,
                    progressUpdates
                }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

    } catch (error) {
        console.error('API error:', error);
        return new Response(
            JSON.stringify({
                success: false,
                error: 'Internal server error'
            }),
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
};

// Helper functions
async function fetchAllCollectionItems(webflow, collectionId, apiCallWithRetry) {
    let allItems = [];
    let offset = 0;
    const limit = 100;
    let hasMore = true;

    while (hasMore) {
        try {
            const response = await apiCallWithRetry(
                () => webflow.collections.items.listItems(collectionId, { offset, limit }),
                `Fetching collection items (offset: ${offset})`
            );
            const items = response?.items || response || [];
            const pagination = response?.pagination || { total: 0 };
            
            if (Array.isArray(items) && items.length > 0) {
                allItems = allItems.concat(items);
                offset += items.length;
                hasMore = offset < (pagination.total || 0);
            } else {
                hasMore = false;
            }
        } catch (error) {
            console.error(`Error fetching items for collection ${collectionId}:`, error);
            hasMore = false;
        }
    }
    return allItems;
}

function extractContentFromDom(dom) {
    let content = '';
    
    if (!dom) return '';
    
    if (dom.nodes && Array.isArray(dom.nodes)) {
        content += extractFromNodes(dom.nodes);
    }
    
    if (Array.isArray(dom)) {
        content += extractFromNodes(dom);
    }
    
    if (dom.body && dom.body.nodes) {
        content += extractFromNodes(dom.body.nodes);
    }
    
    return content.trim();
}

function extractFromNodes(nodes) {
    let content = '';
    
    if (!Array.isArray(nodes)) return '';
    
    for (const node of nodes) {
        if (!node) continue;
        
        if (node.text) {
            if (typeof node.text === 'string') {
                content += node.text + ' ';
            } else if (node.text.text) {
                content += node.text.text + ' ';
                if (node.text.html && node.text.html !== node.text.text) {
                    const richContent = sanitizeHtml(node.text.html);
                    if (richContent.length > node.text.text.length) {
                        content += richContent + ' ';
                    }
                }
            } else if (node.text.html) {
                content += sanitizeHtml(node.text.html) + ' ';
            }
        }
        
        if (node.innerHTML) {
            content += sanitizeHtml(node.innerHTML) + ' ';
        }
        
        if (node.content && typeof node.content === 'string') {
            content += sanitizeHtml(node.content) + ' ';
        }
        
        if (node.children && Array.isArray(node.children)) {
            content += extractFromNodes(node.children);
        }
        
        if (node.nodes && Array.isArray(node.nodes)) {
            content += extractFromNodes(node.nodes);
        }
    }
    
    return content;
}

function sanitizeHtml(htmlString) {
    if (!htmlString) return '';
    return htmlString.replace(/<[^>]*>/g, ' ').replace(/\s\s+/g, ' ').trim();
}