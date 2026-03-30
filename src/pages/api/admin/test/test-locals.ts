/**
 * Test endpoint to debug locals parameter in Webflow Cloud
 */

// Required for Webflow Cloud edge runtime
export const config = {
    runtime: "edge",
};

export async function GET(request: Request) {
    try {
        console.log('Test locals endpoint called');
        
        // Test different environment access patterns
        const hasProcessEnv = typeof process !== 'undefined' && !!process.env;
        const processEnvKeys = hasProcessEnv ? Object.keys(process.env) : [];
        
        const response = {
            status: 'ok',
            timestamp: new Date().toISOString(),
            debug: {
                localsPattern: 'REMOVED - causes 500 errors in Webflow Cloud',
                processEnv: {
                    available: hasProcessEnv,
                    keysCount: processEnvKeys.length,
                    keys: processEnvKeys.slice(0, 10) // First 10 keys only
                },
                webflowCredentials: {
                    clientId: {
                        available: !!process.env?.WEBFLOW_CLIENT_ID,
                        type: typeof process.env?.WEBFLOW_CLIENT_ID
                    },
                    clientSecret: {
                        available: !!process.env?.WEBFLOW_CLIENT_SECRET,
                        type: typeof process.env?.WEBFLOW_CLIENT_SECRET
                    }
                }
            }
        };
        
        return new Response(JSON.stringify(response, null, 2), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-cache'
            }
        });
        
    } catch (error: any) {
        console.error('Test locals endpoint error:', error);
        
        return new Response(JSON.stringify({
            error: 'Test locals endpoint failed',
            message: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json'
            }
        });
    }
}