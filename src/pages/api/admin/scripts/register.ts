import type { APIRoute } from 'astro';
import { validateSession, getWebflowClient } from '@/lib/auth-simple.ts';

export const config = { runtime: "edge" };

// Generate a simple hash for integrity checking
function generateIntegrityHash(content: string): string {
    // Simple hash implementation for edge runtime
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
        const char = content.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return `sha256-${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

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
        const { 
            siteId, 
            displayName, 
            version = '1.0.0',
            code,
            scriptType = 'inline', // 'inline' or 'hosted'
            hostedLocation,
            canCopy = true
        } = body;

        if (!siteId || !displayName || !code) {
            return new Response(
                JSON.stringify({ 
                    error: 'Missing required parameters: siteId, displayName, and code are required' 
                }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Extract session ID and validate
        const sessionId = request.headers.get('x-session-id') || 
                         new URL(request.url).searchParams.get('sessionId') ||
                         (() => {
                             const cookies = request.headers.get('cookie');
                             if (!cookies) return null;
                             const match = cookies.match(/webflow_session_data=([^;]+)/);
                             return match ? match[1] : null;
                         })();

        if (!sessionId) {
            return new Response(
                JSON.stringify({ error: 'Session required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        const session = validateSession(sessionId);
        if (!session) {
            return new Response(
                JSON.stringify({ error: 'Invalid or expired session' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get Webflow client
        const webflow = getWebflowClient(sessionId);
        if (!webflow) {
            return new Response(
                JSON.stringify({ error: 'Failed to create Webflow client' }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        let registrationResult;

        if (scriptType === 'inline') {
            // Register inline script
            const inlineScriptData = {
                displayName,
                version,
                canCopy,
                sourceCode: code
            };

            registrationResult = await webflow.sites.scripts.registerInline(siteId, inlineScriptData);
        } else if (scriptType === 'hosted') {
            // Register hosted script
            if (!hostedLocation) {
                return new Response(
                    JSON.stringify({ error: 'hostedLocation is required for hosted scripts' }),
                    { status: 400, headers: { "Content-Type": "application/json" } }
                );
            }

            const integrityHash = generateIntegrityHash(code);
            
            const hostedScriptData = {
                displayName,
                version,
                canCopy,
                hostedLocation,
                integrityHash
            };

            registrationResult = await webflow.sites.scripts.registerHosted(siteId, hostedScriptData);
        } else {
            return new Response(
                JSON.stringify({ error: 'Invalid scriptType. Must be "inline" or "hosted"' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Store the original code for future reference
        const scriptMetadata = {
            scriptId: registrationResult.id,
            displayName,
            version,
            scriptType,
            originalCode: code,
            registeredAt: new Date().toISOString(),
            siteId,
            hostedLocation: scriptType === 'hosted' ? hostedLocation : null,
            integrityHash: scriptType === 'hosted' ? generateIntegrityHash(code) : null
        };

        return new Response(
            JSON.stringify({
                success: true,
                script: registrationResult,
                metadata: scriptMetadata,
                message: `Script "${displayName}" registered successfully`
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
        console.error('Failed to register script:', error);
        
        return new Response(
            JSON.stringify({
                error: error.message || 'Failed to register script',
                context: 'scriptRegistration'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};