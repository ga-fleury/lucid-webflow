import type { APIRoute } from 'astro';
import { extractSessionData } from '@/lib/auth-simple.ts';
import { getBasePath } from '@/lib/config.ts';

export const config = { runtime: "edge" };

export const GET: APIRoute = async ({ request }) => {
    const basePath = getBasePath();

    try {
        // Extract session data to get sessionId for cleanup
        const sessionData = extractSessionData(request);

        if (sessionData?.sessionId) {
            // Import cleanup function
            const { cleanupSession } = await import('@/lib/auth-simple.ts');

            // Clean up the session from memory storage
            cleanupSession(sessionData.sessionId);

            console.log(`Session ${sessionData.sessionId} logged out and cleaned up`);
        }

        // Clear the session cookie and redirect
        return new Response(null, {
            status: 302,
            headers: {
                'Location': `${basePath}/`,
                'Set-Cookie': 'webflow_session_data=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'
            }
        });

    } catch (error: any) {
        console.error('Logout error:', error);

        // Even if cleanup fails, clear the cookie and redirect
        return new Response(null, {
            status: 302,
            headers: {
                'Location': `${basePath}/`,
                'Set-Cookie': 'webflow_session_data=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'
            }
        });
    }
};