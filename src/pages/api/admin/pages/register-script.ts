/**
 * Register Script API - Registers custom scripts with Webflow
 * Based on https://developers.webflow.com/data/docs/custom-code
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        // Validate authentication
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(JSON.stringify({
                error: 'Authentication required'
            }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Parse request body
        const body = await request.json();
        const { siteId, scriptName, sourceCode, version = '1.0.0', canCopy = true } = body;
        
        console.log('Register script endpoint called', { siteId, scriptName, codeLength: sourceCode?.length });

        // Validate required parameters
        if (!siteId || !scriptName || !sourceCode) {
            return new Response(JSON.stringify({
                error: 'Missing required parameters: siteId, scriptName, sourceCode'
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Note: We don't need WEBFLOW_CLIENT_ID/SECRET here since we're using the access token from session

        // Get access token from session
        const accessToken = session.accessToken;
        
        if (!accessToken) {
            return new Response(JSON.stringify({
                error: 'No valid access token found. Please re-authenticate.'
            }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Validate script data format
        const scriptData = {
            displayName: scriptName,
            version: version,
            canCopy: canCopy,
            sourceCode: sourceCode
        };
        
        console.log('Script data to register:', { 
            ...scriptData, 
            sourceCode: sourceCode.substring(0, 100) + '...' // Truncate for logging
        });

        // Register script with Webflow API
        const script = await registerWebflowScript(accessToken, siteId, scriptData);

        console.log('Script registered successfully:', {
            scriptId: script.id,
            name: scriptName,
            codeLength: sourceCode.length
        });

        return new Response(JSON.stringify({
            success: true,
            script: script,
            message: `Script "${scriptName}" registered successfully`
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error: any) {
        console.error('Script registration error:', error);
        
        return new Response(JSON.stringify({
            error: 'Script registration failed',
            details: error.message
        }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
};

/**
 * Register script with Webflow API
 */
async function registerWebflowScript(
    accessToken: string,
    siteId: string,
    scriptData: {
        displayName: string;
        version: string;
        canCopy: boolean;
        sourceCode: string;
    }
) {
    try {
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/inline`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                displayName: scriptData.displayName,
                version: scriptData.version,
                canCopy: scriptData.canCopy,
                sourceCode: scriptData.sourceCode
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow API error details:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/sites/${siteId}/registered_scripts/inline`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        return await response.json();
        
    } catch (error) {
        console.error('Webflow script registration failed:', error);
        throw error;
    }
}

