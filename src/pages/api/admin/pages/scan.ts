import type { APIRoute } from 'astro';
import { validateSession, getWebflowClient } from '@/lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        const env = locals?.runtime?.env;
        if (!env) {
            return new Response(
                JSON.stringify({ error: 'Runtime environment not available' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        // Parse request body
        const body = await request.json();
        const { siteId } = body;

        if (!siteId) {
            return new Response(
                JSON.stringify({ error: 'Missing required parameter: siteId' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // The middleware already validates authentication and sets locals.user
        const authSession = locals.user;
        
        if (!authSession) {
            return new Response(
                JSON.stringify({ error: 'Authentication required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // For now, return mock pages since we don't have persistent access tokens
        // In a production environment, you'd implement token refresh or persistent storage
        
        console.log(`Scanning pages for site: ${siteId}`);
        
        // Create mock pages response for demonstration
        const mockPages = [
            {
                id: 'home-page',
                displayName: 'Home',
                slug: '',
                title: 'Home Page',
                description: 'Main landing page',
                openGraphSettings: {},
                customCode: {
                    head: '',
                    footer: ''
                },
                isHome: true,
                lastModified: new Date().toISOString(),
                createdOn: new Date().toISOString()
            },
            {
                id: 'about-page',
                displayName: 'About',
                slug: 'about',
                title: 'About Us',
                description: 'About page',
                openGraphSettings: {},
                customCode: {
                    head: '',
                    footer: ''
                },
                isHome: false,
                lastModified: new Date().toISOString(),
                createdOn: new Date().toISOString()
            }
        ];

        // Use mock pages for now (replace with real API call when access tokens are available)
        const pages = mockPages;

        return new Response(
            JSON.stringify({
                success: true,
                siteId,
                pages,
                totalPages: pages.length,
                scannedAt: new Date().toISOString()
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
        console.error('Failed to scan pages:', error);
        
        return new Response(
            JSON.stringify({
                error: error.message || 'Failed to scan pages',
                context: 'pageScan'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};