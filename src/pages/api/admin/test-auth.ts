import type { APIRoute } from 'astro';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request, locals }) => {
    // This endpoint is purely for testing middleware authentication
    
    console.log('=== AUTH TEST ENDPOINT ===');
    console.log('Request URL:', request.url);
    console.log('Locals keys:', Object.keys(locals || {}));
    console.log('Has locals.user:', !!locals?.user);
    console.log('locals.isAuthenticated:', locals?.isAuthenticated);
    console.log('Cookie header:', request.headers.get('cookie')?.substring(0, 100));
    
    const response = {
        success: true,
        middleware: {
            hasUser: !!locals?.user,
            isAuthenticated: locals?.isAuthenticated,
            userEmail: locals?.user?.userEmail || 'not available',
            sessionId: locals?.user?.sessionId || 'not available'
        },
        request: {
            hasCookieHeader: !!request.headers.get('cookie'),
            cookieLength: request.headers.get('cookie')?.length || 0,
            cookiePreview: request.headers.get('cookie')?.substring(0, 50) + '...'
        },
        timestamp: new Date().toISOString()
    };
    
    return new Response(
        JSON.stringify(response, null, 2),
        {
            status: 200,
            headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-cache"
            }
        }
    );
};