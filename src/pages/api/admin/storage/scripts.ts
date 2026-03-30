import type { APIRoute } from 'astro';
import { validateSession } from '@/lib/auth-simple.ts';

export const config = { runtime: "edge" };

// In-memory storage for script metadata (in production, use a database)
const scriptStorage = new Map<string, {
    id: string;
    siteId: string;
    pageId?: string;
    displayName: string;
    originalCode: string;
    bundledCode: string;
    metadata: any;
    createdAt: string;
    updatedAt: string;
    version: string;
    webflowScriptId?: string;
}>();

// Generate unique ID
function generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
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
        const { action } = body;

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

        switch (action) {
            case 'save':
                return await saveScript(body);
            case 'get':
                return await getScript(body);
            case 'list':
                return await listScripts(body);
            case 'update':
                return await updateScript(body);
            case 'delete':
                return await deleteScript(body);
            default:
                return new Response(
                    JSON.stringify({ error: 'Invalid action' }),
                    { status: 400, headers: { "Content-Type": "application/json" } }
                );
        }

    } catch (error: any) {
        console.error('Storage operation failed:', error);
        
        return new Response(
            JSON.stringify({
                error: error.message || 'Storage operation failed',
                context: 'scriptStorage'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};

async function saveScript(body: any) {
    const { 
        siteId, 
        pageId,
        displayName, 
        originalCode, 
        bundledCode, 
        metadata = {},
        version = '1.0.0',
        webflowScriptId
    } = body;

    if (!siteId || !displayName || !originalCode) {
        return new Response(
            JSON.stringify({ 
                error: 'Missing required fields: siteId, displayName, originalCode' 
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
        );
    }

    const id = generateId();
    const now = new Date().toISOString();
    
    const scriptData = {
        id,
        siteId,
        pageId,
        displayName,
        originalCode,
        bundledCode: bundledCode || originalCode,
        metadata,
        createdAt: now,
        updatedAt: now,
        version,
        webflowScriptId
    };

    scriptStorage.set(id, scriptData);

    return new Response(
        JSON.stringify({
            success: true,
            script: scriptData,
            message: 'Script saved successfully'
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json" }
        }
    );
}

async function getScript(body: any) {
    const { id } = body;
    
    if (!id) {
        return new Response(
            JSON.stringify({ error: 'Script ID required' }),
            { status: 400, headers: { "Content-Type": "application/json" } }
        );
    }

    const script = scriptStorage.get(id);
    
    if (!script) {
        return new Response(
            JSON.stringify({ error: 'Script not found' }),
            { status: 404, headers: { "Content-Type": "application/json" } }
        );
    }

    return new Response(
        JSON.stringify({
            success: true,
            script
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json" }
        }
    );
}

async function listScripts(body: any) {
    const { siteId, pageId } = body;
    
    let scripts = Array.from(scriptStorage.values());
    
    if (siteId) {
        scripts = scripts.filter(script => script.siteId === siteId);
    }
    
    if (pageId) {
        scripts = scripts.filter(script => script.pageId === pageId);
    }
    
    // Sort by creation date (newest first)
    scripts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return new Response(
        JSON.stringify({
            success: true,
            scripts,
            totalCount: scripts.length
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json" }
        }
    );
}

async function updateScript(body: any) {
    const { 
        id,
        displayName, 
        originalCode, 
        bundledCode, 
        metadata,
        version,
        webflowScriptId
    } = body;

    if (!id) {
        return new Response(
            JSON.stringify({ error: 'Script ID required' }),
            { status: 400, headers: { "Content-Type": "application/json" } }
        );
    }

    const existingScript = scriptStorage.get(id);
    
    if (!existingScript) {
        return new Response(
            JSON.stringify({ error: 'Script not found' }),
            { status: 404, headers: { "Content-Type": "application/json" } }
        );
    }

    const updatedScript = {
        ...existingScript,
        ...(displayName && { displayName }),
        ...(originalCode && { originalCode }),
        ...(bundledCode && { bundledCode }),
        ...(metadata && { metadata: { ...existingScript.metadata, ...metadata } }),
        ...(version && { version }),
        ...(webflowScriptId && { webflowScriptId }),
        updatedAt: new Date().toISOString()
    };

    scriptStorage.set(id, updatedScript);

    return new Response(
        JSON.stringify({
            success: true,
            script: updatedScript,
            message: 'Script updated successfully'
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json" }
        }
    );
}

async function deleteScript(body: any) {
    const { id } = body;
    
    if (!id) {
        return new Response(
            JSON.stringify({ error: 'Script ID required' }),
            { status: 400, headers: { "Content-Type": "application/json" } }
        );
    }

    const script = scriptStorage.get(id);
    
    if (!script) {
        return new Response(
            JSON.stringify({ error: 'Script not found' }),
            { status: 404, headers: { "Content-Type": "application/json" } }
        );
    }

    scriptStorage.delete(id);

    return new Response(
        JSON.stringify({
            success: true,
            message: 'Script deleted successfully',
            deletedScript: script
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json" }
        }
    );
}

// GET method for listing scripts
export const GET: APIRoute = async ({ request, locals }) => {
    try {
        const url = new URL(request.url);
        const siteId = url.searchParams.get('siteId');
        const pageId = url.searchParams.get('pageId');

        // Session validation
        const sessionId = request.headers.get('x-session-id') || 
                         url.searchParams.get('sessionId') ||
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

        return await listScripts({ siteId, pageId });

    } catch (error: any) {
        return new Response(
            JSON.stringify({
                error: error.message || 'Failed to list scripts',
                context: 'scriptListing'
            }),
            {
                status: error.status || 500,
                headers: { "Content-Type": "application/json" }
            }
        );
    }
};