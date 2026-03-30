import type { APIRoute } from 'astro';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request, locals }) => {
    try {
        const env = locals?.runtime?.env;
        if (!env) {
            return new Response(
                JSON.stringify({ error: 'Runtime environment not available' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // Debug: Check what the middleware provided
        console.log('Middleware locals:', {
            hasUser: !!locals.user,
            isAuthenticated: locals.isAuthenticated,
            userKeys: locals.user ? Object.keys(locals.user) : 'no user'
        });

        // The middleware already validates authentication and sets locals.user
        // So we can trust that if we reach this point, the user is authenticated
        const authSession = locals.user;
        
        if (!authSession) {
            // Debug: Let's also try direct cookie parsing
            const cookieHeader = request.headers.get('cookie');
            console.log('Raw cookie header:', cookieHeader);
            
            return new Response(
                JSON.stringify({ 
                    error: 'Authentication required',
                    debug: {
                        hasLocalsUser: !!locals.user,
                        isAuthenticated: locals.isAuthenticated,
                        hasCookieHeader: !!cookieHeader,
                        cookieHeader: cookieHeader?.substring(0, 100) + '...'
                    }
                }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get Webflow credentials from environment
        const clientId = env.WEBFLOW_CLIENT_ID;
        const clientSecret = env.WEBFLOW_CLIENT_SECRET;
        
        if (!clientId || !clientSecret) {
            return new Response(
                JSON.stringify({ error: 'Webflow credentials not configured' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // For this endpoint, we need to create a Webflow client
        // Since we don't store access tokens in cookies for security,
        // we'll need to use the user's session to get a fresh token or use app-level access
        
        // Import WebflowClient dynamically to avoid import issues
        const { WebflowClient } = await import('webflow-api');
        
        // Since we have a valid session but may not have the access token in memory,
        // we'll need to handle this differently. For listing sites, we can use 
        // the app-level API or implement token refresh
        
        // For now, let's return the user's available information and suggest manual site ID entry
        console.log('User has valid session, but access token may not be available in memory');
        
        // Return what we can determine from the session
        const mockSites = [
            {
                id: 'manual-entry',
                displayName: 'Enter Site ID Manually',
                shortName: 'manual',
                defaultDomain: '',
                lastUpdated: new Date().toISOString(),
                createdOn: new Date().toISOString(),
                isCurrentSite: false
            }
        ];

        // Get site ID from environment variable
        const siteId = env.WEBFLOW_SITE_ID;
        
        if (!siteId) {
            return new Response(
                JSON.stringify({ 
                    error: 'WEBFLOW_SITE_ID environment variable not configured',
                    code: 'SITE_ID_NOT_CONFIGURED'
                }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // Create site info from environment variable
        const currentSite = {
            id: siteId,
            displayName: `Webflow Site`,
            shortName: 'current',
            defaultDomain: '',
            lastUpdated: new Date().toISOString(),
            createdOn: new Date().toISOString()
        };

        const sites = [currentSite];

        return new Response(
            JSON.stringify({
                success: true,
                detectedSiteId: siteId,
                currentSite,
                allSites: sites.map(site => ({
                    id: site.id,
                    displayName: site.displayName,
                    shortName: site.shortName,
                    customDomains: [],
                    defaultDomain: site.defaultDomain,
                    lastUpdated: site.lastUpdated,
                    createdOn: site.createdOn,
                    isCurrentSite: true
                })),
                detectionMethod: 'environment-variable',
                environment: {
                    host: request.headers.get('host'),
                    origin: request.headers.get('origin'),
                    hasWebflowSiteId: true,
                    siteId: siteId
                }
            }),
            {
                status: 200,
                headers: {
                    "Content-Type": "application/json",
                    "Cache-Control": "no-cache"
                }
            }
        );

    } catch (error: any) {
        console.error('Failed to detect current site:', error);
        
        return new Response(
            JSON.stringify({
                error: error.message || 'Failed to detect current site',
                context: 'siteDetection'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};