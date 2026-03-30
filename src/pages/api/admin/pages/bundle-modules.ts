/**
 * Bundle Modules API
 * 
 * This endpoint bundles requested modules and registers them as a Webflow script.
 * It uses pre-compiled bundles from the bundle registry (loaded at build time).
 */

import type { APIRoute } from 'astro';
import type { R2Bucket } from '@cloudflare/workers-types';
import { validateSessionFromRequest } from '../../../../lib/auth-simple.ts';
import { getBundledModuleSource, getAvailableBundles, hasBundledModule } from '../../../../lib/bundle-registry.ts';

// Required for Webflow Cloud edge runtime
export const config = {
    runtime: "edge",
};

// Maximum size for a single Webflow script (with safety margin)
const MAX_SCRIPT_SIZE = 45000; // 45KB to be safe (Webflow limit is 50KB)
// Removed LucidModuleLoader - modules now have self-contained initialization

// Helper function to create valid display name (alphanumeric only, max 50 chars)
function createValidDisplayName(pageName: string): string {
    const cleanPageName = pageName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 42);
    return `${cleanPageName}modules`;
}

// Helper function to sanitize page name for use in URLs
function sanitizePageNameForUrl(pageName: string): string {
    // Remove special characters and spaces, convert to lowercase for clean URLs
    // e.g., "Home Page" -> "homepage", "About Us!" -> "aboutus"
    return pageName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

// Helper function to increment version number
function incrementVersion(version: string): string {
    const parts = version.split('.');
    const patch = parseInt(parts[2] || '0') + 1;
    return `${parts[0] || '1'}.${parts[1] || '0'}.${patch}`;
}

// Helper function to get existing scripts
async function getExistingScripts(accessToken: string, siteId: string) {
    try {
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });
        
        if (!response.ok) {
            console.error("Error fetching existing scripts:", response.status, response.statusText);
            return [];
        }
        
        const data = await response.json();
        return data.registeredScripts || [];
    } catch (error) {
        console.error("Error getting existing scripts:", error);
        return [];
    }
}

// Helper function to delete a registered script
async function deleteRegisteredScript(accessToken: string, siteId: string, scriptId: string) {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/${scriptId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/json'
        }
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to delete script: ${response.status} ${response.statusText} - ${errorText}`);
    }

    return { success: true };
}

// Split bundles into groups that fit within size limit
function splitBundlesIntoGroups(bundles: { name: string; code: string }[]): Array<{ name: string; code: string }[]> {
    const groups: Array<{ name: string; code: string }[]> = [];
    let currentGroup: { name: string; code: string }[] = [];
    let currentGroupSize = 0; // No loader overhead anymore

    // Sort bundles by size (largest first) to optimize packing
    const sortedBundles = [...bundles].sort((a, b) => b.code.length - a.code.length);

    for (const bundle of sortedBundles) {
        const bundleSize = bundle.code.length;

        // If this single bundle exceeds the limit, we have a problem
        if (bundleSize > MAX_SCRIPT_SIZE) {
            console.error(`❌ Module ${bundle.name} is too large even alone: ${bundleSize} characters`);
            // Still try to include it, but it will likely fail
            groups.push([bundle]);
            continue;
        }

        // Check if adding this bundle would exceed the limit
        if (currentGroupSize + bundleSize > MAX_SCRIPT_SIZE && currentGroup.length > 0) {
            // Current group is full, start a new one
            groups.push(currentGroup);
            currentGroup = [];
            currentGroupSize = 0; // Reset size
        }

        // Add bundle to current group
        currentGroup.push(bundle);
        currentGroupSize += bundleSize;
    }

    // Add the last group if not empty
    if (currentGroup.length > 0) {
        groups.push(currentGroup);
    }

    return groups;
}

// Generate bundle content for CDN (same as CDN endpoint would generate)
function generateCDNBundleContent(
    modules: { name: string; code: string }[],
    pageName: string,
    version: string = '1.0.0'
): string {
    // Build the bundle content exactly as the CDN endpoint would
    let bundleContent = '';

    // Add header comment
    bundleContent += `/**
 * Lucid Framework Bundle: ${pageName}
 * Modules: ${modules.map(m => m.name).join(', ')}
 * Version: ${version}
 * Generated: ${new Date().toISOString()}
 */\n\n`;

    // No longer adding LucidModuleLoader - modules have self-contained initialization

    // Add all module contents
    const moduleContents = modules.map(module =>
        `// Module: ${module.name}\n${module.code}`
    );
    bundleContent += moduleContents.join('\n\n');

    // Add footer with initialization log
    bundleContent += `\n\n// Bundle loaded: ${pageName} (${modules.length} modules)`;
    bundleContent += `\nconsole.log('[Lucid Bundle CDN] Loaded ${pageName}: ${modules.map(m => m.name).join(', ')}');`;

    return bundleContent;
}

// Combine bundled modules with proper wrapper
function combineBundles(bundles: { name: string; code: string }[]): string {
    // Combine all module code
    const combinedCode = bundles.map(bundle => {
        // Each bundle already has its own IIFE wrapper and initialization
        // Just concatenate them with comments
        return `// Module: ${bundle.name}\n${bundle.code}`;
    }).join('\n\n');

    // Return just the combined code (no loader needed)
    return combinedCode;
}


// Register the bundled script with Webflow using inline script API
async function registerModuleScript(
    accessToken: string,
    siteId: string,
    pageId: string,
    scriptName: string,  // Now this is the actual script name, not page name
    modules: string[],
    bundledCode: string,
    replaceExisting: boolean = true
): Promise<{ success: boolean; error?: string; scriptId?: string; version?: string }> {
    try {
        // Use the provided script name directly (already validated)
        const displayName = scriptName;
        
        // Get existing scripts to check for duplicates
        const existingScripts = await getExistingScripts(accessToken, siteId);
        const existingScript = existingScripts.find((script: any) => {
            return script.displayName === displayName;
        });
        
        let version = "1.0.0";
        
        // Handle existing script
        if (existingScript && replaceExisting) {
            try {
                console.log(`Found existing script: ${existingScript.displayName} (ID: ${existingScript.id}), deleting...`);
                await deleteRegisteredScript(accessToken, siteId, existingScript.id);
                version = incrementVersion(existingScript.version || "1.0.0");
                console.log(`Will register new version: ${version}`);
            } catch (deleteError: any) {
                console.log(`Could not delete existing script, will increment version: ${deleteError.message}`);
                version = incrementVersion(existingScript.version || "1.0.0");
            }
        } else if (existingScript) {
            version = incrementVersion(existingScript.version || "1.0.0");
        }
        
        console.log(`Registering inline script '${displayName}' version ${version} with ${modules.length} module(s)...`);
        console.log(`Script content length: ${bundledCode.length} characters`);

        // Ensure the script doesn't exceed the limit
        if (bundledCode.length > 50000) {
            console.error(`❌ Script '${displayName}' exceeds 50KB limit: ${bundledCode.length} characters`);
            throw new Error(`Script exceeds 50KB limit: ${bundledCode.length} characters`);
        }

        // Register inline script using the correct endpoint
        const registerResponse = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/inline`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                displayName: displayName,
                version: version,
                sourceCode: bundledCode,
                canCopy: true  // Allow script to be copied when site is duplicated
            })
        });

        if (!registerResponse.ok) {
            const errorText = await registerResponse.text();
            console.error(`Script registration failed with status ${registerResponse.status}:`);
            console.error(`Error response: ${errorText}`);
            console.error(`Script size: ${bundledCode.length} characters`);
            console.error(`Script name: ${displayName}`);

            // Parse error if it's JSON
            try {
                const errorData = JSON.parse(errorText);
                if (errorData.message) {
                    throw new Error(`Failed to register inline script: ${errorData.message}`);
                }
            } catch (e) {
                // Not JSON, use raw text
            }

            throw new Error(`Failed to register inline script: ${registerResponse.status} ${registerResponse.statusText} - ${errorText}`);
        }
        
        const scriptData = await registerResponse.json();
        const scriptId = scriptData.id || scriptData._id;
        
        console.log(`Script registered successfully with ID: ${scriptId}`);
        
        // Now apply the script to the page's custom code
        // First, get existing custom code
        const customCodeResponse = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });
        
        let pageScripts = [];
        if (customCodeResponse.ok) {
            const customCodeData = await customCodeResponse.json();
            pageScripts = customCodeData.scripts || [];
        }
        
        // Add our script reference to the footer
        const scriptReference = {
            id: scriptId,
            location: 'footer',
            version: version,
            attributes: {}
        };
        
        // If replacing, remove old module scripts first
        if (replaceExisting) {
            pageScripts = pageScripts.filter((script: any) => 
                !script.id || script.id !== scriptId
            );
        }
        
        pageScripts.push(scriptReference);
        
        // Update the page's custom code with the script reference
        const updateResponse = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                scripts: pageScripts
            })
        });
        
        if (!updateResponse.ok) {
            const errorText = await updateResponse.text();
            console.warn(`Failed to apply script to page custom code: ${errorText}`);
            // Return success anyway since script was registered
        }
        
        console.log(`Script '${displayName}' version ${version} registered and applied successfully`);
        return { success: true, scriptId, version };
        
    } catch (error: any) {
        return {
            success: false,
            error: error.message
        };
    }
}

export const POST: APIRoute = async ({ request, url, locals }) => {
    try {
        // Parse request body
        const { siteId, pageId, modules, scriptName, replaceExisting = true } = await request.json();

        if (!siteId || !pageId || !modules || !Array.isArray(modules) || modules.length === 0) {
            return new Response(
                JSON.stringify({ success: false, error: 'siteId, pageId, and modules array are required' }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Validate session and get access token
        const session = validateSessionFromRequest(request);
        if (!session) {
            return new Response(
                JSON.stringify({ success: false, error: 'Authentication required' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get access token from session
        const accessToken = session.accessToken;
        if (!accessToken) {
            return new Response(
                JSON.stringify({ success: false, error: 'No access token available' }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Get page information using direct API call
        const pageResponse = await fetch(`https://api.webflow.com/v2/pages/${pageId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!pageResponse.ok) {
            const errorText = await pageResponse.text();
            return new Response(
                JSON.stringify({ success: false, error: `Failed to fetch page: ${errorText}` }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        const page = await pageResponse.json();
        const pageName = page.title || 'untitled';

        // Log available bundles for debugging
        console.log('Available bundles:', getAvailableBundles());
        console.log('Requested modules:', modules);

        // Read pre-bundled modules from the registry
        const bundles: { name: string; code: string }[] = [];
        const moduleResults = [];
        
        for (const moduleName of modules) {
            // Check if bundled module exists
            if (hasBundledModule(moduleName)) {
                const bundledCode = getBundledModuleSource(moduleName);
                
                if (bundledCode) {
                    bundles.push({
                        name: moduleName,
                        code: bundledCode
                    });
                    
                    moduleResults.push({
                        moduleName,
                        found: true,
                        size: bundledCode.length,
                        source: 'bundle-registry'
                    });
                } else {
                    // This shouldn't happen if hasBundledModule returned true
                    moduleResults.push({
                        moduleName,
                        found: false,
                        error: `Bundle exists but could not be loaded for '${moduleName}'`
                    });
                }
            } else {
                moduleResults.push({
                    moduleName,
                    found: false,
                    error: `Pre-bundled module '${moduleName}' not found. Available: ${getAvailableBundles().join(', ')}`
                });
            }
        }
        
        if (bundles.length === 0) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'No pre-bundled modules found',
                    moduleResults,
                    availableBundles: getAvailableBundles()
                }),
                { status: 404, headers: { "Content-Type": "application/json" } }
            );
        }

        // Always use R2 storage strategy (no size limits)
        console.log(`📦 Using R2 storage strategy for ${modules.length} modules`);
        console.log(`📄 Original page name: "${pageName}"`);

        // Sanitize page name for storage key
        const sanitizedPageName = sanitizePageNameForUrl(pageName);
        console.log(`🔧 Sanitized page name: "${sanitizedPageName}"`);

        // Generate version from timestamp for uniqueness
        const version = new Date().toISOString().replace(/[^0-9]/g, '').substring(0, 12); // YYYYMMDDHHMMSS format
        const storageKey = `${sanitizedPageName}-${version}.bundle.js`;
        console.log(`🗂️ Storage key: ${storageKey}`);

        // Generate the complete bundle content
        const bundleContent = generateCDNBundleContent(bundles, sanitizedPageName, version);
        console.log(`📦 Bundle size: ${bundleContent.length} bytes (${(bundleContent.length/1024).toFixed(1)}KB)`);

        // Store bundle in R2 directly using bucket access
        console.log(`☁️ Storing bundle in R2 directly: ${storageKey}`);

        // Get R2 bucket from environment
        const env = (locals as any).runtime?.env;
        if (!env || !env.WEBFLOW_SCRIPTS) {
            console.error('R2 bucket not configured in environment');
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'R2 storage not configured',
                    moduleResults
                }),
                { status: 503, headers: { "Content-Type": "application/json" } }
            );
        }

        const bucket = env.WEBFLOW_SCRIPTS as R2Bucket;

        // Store the bundle in R2 with metadata
        const r2Result = await bucket.put(storageKey, bundleContent, {
            httpMetadata: {
                contentType: 'application/javascript'
            },
            customMetadata: {
                version: version,
                uploadedAt: new Date().toISOString(),
                uploadedBy: session.userEmail || 'unknown',
                size: String(bundleContent.length),
                modules: modules.join(','),
                pageName: sanitizedPageName
            }
        });

        if (!r2Result) {
            console.error('R2 storage failed - no result returned');
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Failed to store bundle in R2 - upload failed',
                    moduleResults
                }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        console.log(`✅ Bundle stored in R2: ${r2Result.key}, size: ${r2Result.size}, etag: ${r2Result.etag}`);

        // Generate lightweight loader script
        const loaderScript = `(function() {
    // Check if development mode is active
    const urlParams = new URLSearchParams(window.location.search);
    const isDevMode = ['dev', 'development', 'local'].some(param =>
        urlParams.has(param) && urlParams.get(param) !== 'false'
    );

    if (isDevMode) {
        console.log('[Lucid] Development mode detected, skipping R2 module loading');
        return;
    }

    // Get configured base path from window.LucidConfig
    const config = window.LucidConfig || {};
    const apiBasePath = config.apiBasePath || (config.basePath ? config.basePath + '/api' : '/lucid/api');

    var script = document.createElement('script');
    script.src = apiBasePath + '/script-bucket?scriptName=${encodeURIComponent(storageKey)}';
    script.async = true;
    script.onerror = function() {
        console.error('[Lucid] Failed to load modules from R2 storage');
    };
    script.onload = function() {
        console.log('[Lucid] Modules loaded from R2 storage');
    };
    document.head.appendChild(script);
})();`;

        console.log(`🔗 Generated loader script (${loaderScript.length} bytes)`);

        // Inject the lightweight loader as inline script
        const scriptResult = await registerModuleScript(
            accessToken,
            siteId,
            pageId,
            createValidDisplayName(pageName), // Use existing function for valid script name
            modules,
            loaderScript, // Inject the loader instead of the full bundle
            replaceExisting
        );

        if (!scriptResult.success) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: `Failed to inject loader script: ${scriptResult.error}`,
                    moduleResults,
                    storageKey
                }),
                { status: 500, headers: { "Content-Type": "application/json" } }
            );
        }

        return new Response(
            JSON.stringify({
                success: true,
                message: `Successfully stored ${modules.length} module(s) in R2 and injected loader`,
                scriptType: 'r2-storage',
                storageKey: storageKey,
                bundleSize: bundleContent.length,
                bundleSizeKB: (bundleContent.length/1024).toFixed(1),
                loaderSize: loaderScript.length,
                scriptId: scriptResult.scriptId,
                version: scriptResult.version,
                moduleResults,
                totalSize: bundles.reduce((sum, b) => sum + b.code.length, 0),
                scriptRegistered: true,
                // R2 storage details
                r2Details: {
                    key: r2Result.key,
                    size: r2Result.size,
                    etag: r2Result.etag,
                    uploaded: r2Result.uploaded
                }
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
        );

    } catch (error: any) {
        console.error('Bundle modules error:', error);
        return new Response(
            JSON.stringify({ success: false, error: error.message }),
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
};
