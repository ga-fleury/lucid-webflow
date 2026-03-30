import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    console.log('[scan-modules] API endpoint called');
    console.log('[scan-modules] Request method:', request.method);
    console.log('[scan-modules] Request URL:', request.url);

    try {
        console.log('[scan-modules] Checking runtime environment...');
        const env = locals?.runtime?.env;
        if (!env) {
            console.error('[scan-modules] Runtime environment not available');
            return new Response(
                JSON.stringify({ success: false, error: 'Runtime environment not available' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }
        console.log('[scan-modules] Runtime environment available');

        // Parse request body
        console.log('[scan-modules] Parsing request body...');
        let siteId, pageId;
        try {
            const body = await request.json();
            console.log('[scan-modules] Request body:', body);
            siteId = body.siteId;
            pageId = body.pageId;
        } catch (parseError) {
            console.error('[scan-modules] Failed to parse request body:', parseError);
            return new Response(
                JSON.stringify({ success: false, error: 'Invalid JSON in request body' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        console.log('[scan-modules] Site ID:', siteId);
        console.log('[scan-modules] Page ID:', pageId);

        if (!siteId || !pageId) {
            console.error('[scan-modules] Missing required parameters');
            console.error('[scan-modules] siteId present:', !!siteId);
            console.error('[scan-modules] pageId present:', !!pageId);
            return new Response(
                JSON.stringify({ success: false, error: 'siteId and pageId are required' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Validate session and get access token
        console.log('[scan-modules] Validating session...');
        const session = validateSessionFromRequest(request);
        console.log('[scan-modules] Session validation result:', session ? 'valid' : 'invalid');
        if (!session) {
            console.error('[scan-modules] No valid session found');
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }
        console.log('[scan-modules] Session validated, user:', session.userEmail);

        // Get access token from session
        const accessToken = session.accessToken;
        console.log('[scan-modules] Access token present:', !!accessToken);
        if (!accessToken) {
            console.error('[scan-modules] No access token in session');
            return new Response(
                JSON.stringify({ success: false, error: 'No access token available' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }
        console.log('[scan-modules] Access token obtained');

        // Get site information to determine the published URL using direct API call
        console.log('[scan-modules] Fetching site information...');
        const siteUrl = `https://api.webflow.com/v2/sites/${siteId}`;
        console.log('[scan-modules] Site API URL:', siteUrl);

        const siteResponse = await fetch(siteUrl, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        console.log('[scan-modules] Site response status:', siteResponse.status);
        if (!siteResponse.ok) {
            const errorText = await siteResponse.text();
            console.error('[scan-modules] Site fetch failed:', errorText);
            return new Response(
                JSON.stringify({ success: false, error: `Failed to fetch site information: ${siteResponse.status}` }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        const site = await siteResponse.json();
        console.log('[scan-modules] Site data received:', {
            id: site.id,
            displayName: site.displayName,
            customDomains: site.customDomains?.length,
            subdomain: site.subdomain,
            shortName: site.shortName
        });
        let baseUrl = null;

        console.log('[scan-modules] Determining base URL...');
        console.log('[scan-modules] Custom domains:', site.customDomains);
        console.log('[scan-modules] Subdomain:', site.subdomain);
        console.log('[scan-modules] Short name:', site.shortName);

        // Check for custom domains first
        if (site.customDomains && site.customDomains.length > 0) {
            baseUrl = `https://${site.customDomains[0].url || site.customDomains[0]}`;
            console.log('[scan-modules] Using custom domain:', baseUrl);
        }
        // Check for Webflow subdomain
        else if (site.subdomain) {
            baseUrl = `https://${site.subdomain}.webflow.io`;
            console.log('[scan-modules] Using subdomain:', baseUrl);
        }
        // Check for shortName (fallback for Webflow subdomain)
        else if (site.shortName) {
            baseUrl = `https://${site.shortName}.webflow.io`;
            console.log('[scan-modules] Using short name:', baseUrl);
        }

        if (!baseUrl) {
            console.error('[scan-modules] No published URL found for site');
            return new Response(
                JSON.stringify({ success: false, error: 'Site must be published to scan for modules. No published URL found.' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get page metadata to find the correct URL using direct API call
        const pageResponse = await fetch(`https://api.webflow.com/v2/pages/${pageId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!pageResponse.ok) {
            return new Response(
                JSON.stringify({ success: false, error: 'Failed to fetch page metadata' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        const page = await pageResponse.json();
        console.log('[scan-modules] Page data:', {
            id: page.id,
            title: page.title,
            slug: page.slug,
            publishedPath: page.publishedPath
        });

        let pageUrl;

        if (page.publishedPath) {
            pageUrl = `${baseUrl}${page.publishedPath}`;
            console.log('[scan-modules] Using publishedPath:', pageUrl);
        } else if (page.slug === 'index' || page.slug === '' || page.slug === '/' || !page.slug) {
            pageUrl = baseUrl;
            console.log('[scan-modules] Using base URL for index/home:', pageUrl);
        } else {
            pageUrl = `${baseUrl}/${page.slug}`;
            console.log('[scan-modules] Using slug:', pageUrl);
        }

        // Fetch the page HTML
        console.log('[scan-modules] Fetching page HTML from:', pageUrl);
        const htmlResponse = await fetch(pageUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; LucidFramework/1.0)',
                'Accept': 'text/html,application/xhtml+xml'
            }
        });

        console.log('[scan-modules] HTML fetch response status:', htmlResponse.status);
        console.log('[scan-modules] HTML fetch response headers:', Object.fromEntries(htmlResponse.headers.entries()));

        if (!htmlResponse.ok) {
            const errorBody = await htmlResponse.text();
            console.error('[scan-modules] HTML fetch failed. Response body:', errorBody.substring(0, 500));
            return new Response(
                JSON.stringify({
                    success: false,
                    error: `Failed to fetch page: ${htmlResponse.status} ${htmlResponse.statusText}`,
                    pageUrl: pageUrl,
                    details: 'The published site may be password protected, unpublished, or have access restrictions.'
                }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        const html = await htmlResponse.text();

        // Use regex to find elements with data-module attribute
        const dataModuleRegex = /data-module=["']([^"']+)["']/gi;
        const foundModules = new Set();
        let match;

        while ((match = dataModuleRegex.exec(html)) !== null) {
            // Split by spaces to handle multiple modules in one attribute
            const modules = match[1].trim().split(/\s+/);
            modules.forEach(module => {
                if (module.trim()) {
                    foundModules.add(module.trim());
                }
            });
        }

        const modules = Array.from(foundModules);

        return new Response(
            JSON.stringify({
                success: true,
                pageId: pageId,
                pageName: page.title,
                pageUrl: pageUrl,
                modules: modules,
                totalModules: modules.length
            }),
            { 
                status: 200, 
                headers: { "Content-Type": "application/json" }
            }
        );

    } catch (error: any) {
        console.error('[scan-modules] Module scan error:', error);
        console.error('[scan-modules] Error stack:', error.stack);
        console.error('[scan-modules] Error name:', error.name);
        console.error('[scan-modules] Error message:', error.message);
        return new Response(
            JSON.stringify({
                success: false,
                error: error.message,
                context: 'Module scanning failed',
                errorDetails: {
                    name: error.name,
                    message: error.message,
                    stack: error.stack?.split('\n').slice(0, 5)
                }
            }),
            {
                status: 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};