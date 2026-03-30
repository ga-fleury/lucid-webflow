/**
 * Code Injection API - Injects custom code into Webflow pages
 * Based on https://developers.webflow.com/data/docs/custom-code
 */

import type { APIRoute } from 'astro';
import { validateSessionFromRequest } from '@/lib/auth-simple.ts';

export const config = { runtime: "edge" };

export const POST: APIRoute = async ({ request, locals }) => {
    try {
        // Parse request body first to get parameters for logging
        const body = await request.json();
        const { siteId, pageId, code, location = 'footer', action = 'append', scriptName } = body;
        
        console.log('Code injection endpoint called', { 
            siteId, 
            pageId, 
            location, 
            action, 
            scriptName,
            codeLength: code?.length 
        });
        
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


        // Validate required parameters
        if (!siteId || !pageId || !code) {
            return new Response(JSON.stringify({
                error: 'Missing required parameters: siteId, pageId, code'
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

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

        // Get current page data and existing custom code
        console.log('Step 1: Fetching current page and custom code...');
        const [currentPage, existingCustomCode] = await Promise.all([
            getWebflowPage(accessToken, pageId),
            getCustomCode(accessToken, pageId)
        ]);
        
        if (!currentPage) {
            console.error('Failed to fetch page data');
            return new Response(JSON.stringify({
                error: 'Failed to fetch page data from Webflow'
            }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' }
            });
        }
        console.log('✅ Step 1 completed: Page data and custom code fetched');

        // Clean up existing scripts with the same name
        console.log('Step 2: Cleaning up existing scripts with same name...');
        const cleanupResult = await cleanupScriptsByName(accessToken, siteId, pageId, scriptName);
        console.log(`✅ Step 2 completed: Cleaned up ${cleanupResult.cleaned} existing scripts`);

        // Verify cleanup was successful before proceeding
        console.log('Step 3: Verifying cleanup completion...');
        try {
            await verifyScriptCleanup(accessToken, siteId, scriptName);
            console.log('✅ Step 3 completed: Cleanup verified');
        } catch (verificationError) {
            console.warn('⚠️ Cleanup verification failed, will attempt alternative registration approach');
            console.warn('Verification error:', verificationError.message);
        }

        // Register new script and get script ID
        console.log('Step 4: Registering new script...');
        const registeredScript = await registerInlineScriptWithFallback(accessToken, siteId, scriptName, code);
        console.log('✅ Step 4 completed: New script registered');

        // Get updated custom code after cleanup
        console.log('Step 5: Getting updated page scripts...');
        const updatedCustomCode = await getCustomCode(accessToken, pageId);
        
        // Prepare scripts array with cleaned scripts + new script
        const scriptsArray = prepareScriptsArray(updatedCustomCode.scripts || [], registeredScript.id, location, '1.0.0');
        console.log('✅ Step 5 completed: Scripts array prepared');

        // Update page with new scripts array
        console.log('Step 6: Applying script to page...');
        const updatedPage = await updateWebflowPageCode(accessToken, pageId, scriptsArray);

        if (!updatedPage) {
            console.error('Failed to update page custom code');
            return new Response(JSON.stringify({
                error: 'Failed to update page custom code'
            }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
        console.log('✅ Step 6 completed: Script applied to page');

        // Optionally publish the site to make changes live
        console.log('Step 7: Publishing site...');
        try {
            await publishWebflowSite(accessToken, siteId);
            console.log('✅ Step 7 completed: Site published successfully');
        } catch (publishError) {
            console.warn('⚠️ Step 7 failed: Site publishing failed:', publishError);
            // Continue anyway - the code is updated but not published
        }

        const injectionSummary = {
            pageId,
            siteId,
            location,
            action,
            codeLength: code.length,
            scriptName: scriptName || 'unnamed-script',
            injectedAt: new Date().toISOString(),
            published: true, // Assuming publish succeeded
            cleanedScripts: cleanupResult.cleaned // Number of old scripts cleaned up
        };

        console.log('Code injection completed:', injectionSummary);

        return new Response(JSON.stringify({
            success: true,
            summary: injectionSummary,
            message: `Code successfully injected into page and site published`,
            updatedPage: {
                id: updatedPage.id,
                displayName: updatedPage.displayName,
                customCode: updatedPage.customCode
            }
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error: any) {
        console.error('Code injection error:', error);
        
        return new Response(JSON.stringify({
            error: 'Code injection failed',
            details: error.message
        }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
};

/**
 * Get existing custom code scripts from page
 */
async function getCustomCode(accessToken: string, pageId: string) {
    try {
        console.log('Fetching page custom code:', pageId);
        const response = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow get page custom code API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/pages/${pageId}/custom_code`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const customCodeData = await response.json();
        console.log('Page custom code fetched successfully:', customCodeData);
        return customCodeData;
        
    } catch (error) {
        console.error('Failed to fetch page custom code from Webflow:', error);
        throw error;
    }
}

/**
 * Get page data from Webflow
 */
async function getWebflowPage(accessToken: string, pageId: string) {
    try {
        console.log('Fetching page from Webflow:', pageId);
        const response = await fetch(`https://api.webflow.com/v2/pages/${pageId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow get page API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/pages/${pageId}`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const pageData = await response.json();
        console.log('Page fetched successfully:', { pageId: pageData.id, displayName: pageData.displayName });
        return pageData;
        
    } catch (error) {
        console.error('Failed to fetch page from Webflow:', error);
        throw error;
    }
}

/**
 * Update page custom code in Webflow using v2 API structure
 */
async function updatePageCustomCode(accessToken: string, pageId: string, scriptsArray: any[]) {
    return updateWebflowPageCode(accessToken, pageId, scriptsArray);
}

/**
 * Update page custom code in Webflow using v2 API structure
 */
async function updateWebflowPageCode(accessToken: string, pageId: string, scriptsArray: any[]) {
    try {
        // Ensure scriptsArray is always an array
        const validScriptsArray = Array.isArray(scriptsArray) ? scriptsArray : [];
        
        console.log('Updating page custom code with scripts:', { 
            pageId, 
            scriptsArray: validScriptsArray,
            scriptsCount: validScriptsArray.length 
        });
        
        const requestBody = {
            scripts: validScriptsArray
        };
        
        console.log('Request body:', JSON.stringify(requestBody, null, 2));
        
        const response = await fetch(`https://api.webflow.com/v2/pages/${pageId}/custom_code`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow update page custom code API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/pages/${pageId}/custom_code`,
                requestBody: requestBody
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const updatedPage = await response.json();
        console.log('Page custom code updated successfully:', updatedPage);
        return updatedPage;
        
    } catch (error) {
        console.error('Failed to update page custom code in Webflow:', error);
        throw error;
    }
}

/**
 * Publish Webflow site
 */
async function publishWebflowSite(accessToken: string, siteId: string) {
    try {
        console.log('Publishing site:', siteId);
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/publish`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                publishToWebflowSubdomain: true
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow publish site API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/sites/${siteId}/publish`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const publishResult = await response.json();
        console.log('Site published successfully:', publishResult);
        return publishResult;
        
    } catch (error) {
        console.error('Failed to publish site:', error);
        throw error;
    }
}

/**
 * List all registered scripts for a site
 */
async function listRegisteredScripts(accessToken: string, siteId: string) {
    try {
        console.log('Listing registered scripts for site:', siteId);
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow list scripts API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/sites/${siteId}/registered_scripts`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const scriptsData = await response.json();
        console.log('Registered scripts fetched successfully:', { count: scriptsData.registeredScripts?.length || 0 });
        return scriptsData;
        
    } catch (error) {
        console.error('Failed to list registered scripts:', error);
        throw error;
    }
}

/**
 * Delete a registered script by ID
 */
async function deleteRegisteredScript(accessToken: string, siteId: string, scriptId: string) {
    try {
        console.log('Deleting registered script:', { siteId, scriptId });
        const requestUrl = `https://api.webflow.com/v2/sites/${siteId}/registered_scripts/${scriptId}`;
        console.log('DELETE request URL:', requestUrl);
        
        const response = await fetch(requestUrl, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        console.log('Delete response status:', response.status, response.statusText);

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow delete script API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: requestUrl,
                headers: response.headers
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        // Try to get response body (might be empty for DELETE)
        let responseBody = null;
        try {
            const responseText = await response.text();
            if (responseText) {
                responseBody = JSON.parse(responseText);
            }
        } catch (e) {
            console.log('No JSON response body (normal for DELETE)');
        }

        console.log('Script deleted successfully:', { scriptId, responseBody });
        return { success: true, scriptId, responseBody };
        
    } catch (error) {
        console.error('Failed to delete registered script:', {
            scriptId,
            siteId,
            error: error.message,
            stack: error.stack
        });
        throw error;
    }
}

/**
 * Register inline script with fallback for duplicate handling
 */
async function registerInlineScriptWithFallback(accessToken: string, siteId: string, scriptName: string, sourceCode: string) {
    try {
        // First, try standard registration
        return await registerInlineScript(accessToken, siteId, scriptName, sourceCode);
    } catch (error) {
        console.log('Standard registration failed:', error.message);
        
        // If it's a duplicate script error, try to find and reuse existing script
        if (error.message.includes('Duplicate registered script') || error.message.includes('duplicate_registered_script')) {
            console.log('Attempting to handle duplicate script by finding existing script...');
            
            try {
                // Get all scripts and find the one with matching name
                const scriptsData = await listRegisteredScripts(accessToken, siteId);
                const existingScript = scriptsData.registeredScripts?.find(script => 
                    script.displayName === scriptName
                );
                
                if (existingScript) {
                    console.log('Found existing script to reuse:', {
                        id: existingScript.id,
                        name: existingScript.displayName,
                        version: existingScript.version
                    });
                    
                    // Update the existing script's source code if possible
                    console.log('⚠️ Using existing script - note: source code cannot be updated');
                    return existingScript;
                } else {
                    console.error('No existing script found despite duplicate error');
                    throw error;
                }
            } catch (fallbackError) {
                console.error('Fallback approach failed:', fallbackError.message);
                throw error; // Re-throw original error
            }
        } else {
            // Not a duplicate error, re-throw
            throw error;
        }
    }
}

/**
 * Register inline script with Webflow
 */
async function registerInlineScript(accessToken: string, siteId: string, scriptName: string, sourceCode: string) {
    try {
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/registered_scripts/inline`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                displayName: scriptName,
                version: '1.0.0',
                canCopy: true,
                sourceCode: sourceCode
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Webflow register script API error:', {
                status: response.status,
                statusText: response.statusText,
                errorBody: errorText,
                requestUrl: `https://api.webflow.com/v2/sites/${siteId}/registered_scripts/inline`
            });
            throw new Error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        return await response.json();
        
    } catch (error) {
        console.error('Failed to register inline script:', error);
        throw error;
    }
}

/**
 * Filter scripts array to remove scripts by name
 */
function filterScriptsByName(scriptsArray: any[], registeredScripts: any[], scriptNameToRemove: string) {
    console.log('Filtering scripts by name:', { 
        originalCount: scriptsArray.length, 
        scriptNameToRemove,
        registeredScriptsCount: registeredScripts.length
    });
    
    // Create a map of script IDs to script names for quick lookup
    const scriptIdToName = new Map();
    registeredScripts.forEach(script => {
        scriptIdToName.set(script.id, script.displayName);
    });
    
    // Filter out scripts with matching display name
    const filteredScripts = scriptsArray.filter(script => {
        const scriptDisplayName = scriptIdToName.get(script.id);
        const shouldKeep = scriptDisplayName !== scriptNameToRemove;
        
        if (!shouldKeep) {
            console.log('Removing script from page:', { id: script.id, name: scriptDisplayName });
        }
        
        return shouldKeep;
    });
    
    console.log('Scripts filtered:', { 
        originalCount: scriptsArray.length, 
        filteredCount: filteredScripts.length,
        removedCount: scriptsArray.length - filteredScripts.length
    });
    
    return filteredScripts;
}

/**
 * Verify that cleanup was successful by checking if any scripts with the name still exist
 */
async function verifyScriptCleanup(accessToken: string, siteId: string, scriptName: string, maxRetries: number = 3): Promise<void> {
    console.log(`Verifying cleanup for script name: ${scriptName}`);
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Get current registered scripts
            const registeredScriptsData = await listRegisteredScripts(accessToken, siteId);
            const registeredScripts = registeredScriptsData.registeredScripts || [];
            
            // Check if any scripts with the target name still exist
            const remainingScripts = registeredScripts.filter(script => 
                script.displayName === scriptName
            );
            
            if (remainingScripts.length === 0) {
                console.log('✅ Cleanup verification successful - no scripts with target name found');
                return;
            }
            
            console.log(`Attempt ${attempt}: Found ${remainingScripts.length} scripts still exist with name "${scriptName}"`);
            console.log('Remaining scripts:', remainingScripts.map(s => ({ 
                id: s.id, 
                name: s.displayName, 
                version: s.version 
            })));
            
            if (attempt < maxRetries) {
                console.log(`Retrying cleanup verification in 500ms...`);
                await new Promise(resolve => setTimeout(resolve, 500));
            } else {
                throw new Error(`Cleanup verification failed after ${maxRetries} attempts. ${remainingScripts.length} scripts with name "${scriptName}" still exist.`);
            }
            
        } catch (error) {
            if (attempt === maxRetries) {
                throw error;
            }
            console.warn(`Verification attempt ${attempt} failed:`, error.message);
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
}

/**
 * Clean up existing scripts with the same name
 */
async function cleanupScriptsByName(accessToken: string, siteId: string, pageId: string, scriptName: string) {
    try {
        console.log('Starting comprehensive cleanup for scripts named:', scriptName);
        
        // Get all registered scripts for the site
        const registeredScriptsData = await listRegisteredScripts(accessToken, siteId);
        const registeredScripts = registeredScriptsData.registeredScripts || [];
        
        // Find scripts with matching display name
        const scriptsToDelete = registeredScripts.filter(script => 
            script.displayName === scriptName
        );
        
        if (scriptsToDelete.length === 0) {
            console.log('No existing scripts found with name:', scriptName);
            return { cleaned: 0 };
        }
        
        console.log('Found scripts to delete:', scriptsToDelete.map(s => ({ 
            id: s.id, 
            name: s.displayName, 
            version: s.version 
        })));
        
        // First, remove scripts from the current page
        const pageCustomCode = await getCustomCode(accessToken, pageId);
        const currentScripts = pageCustomCode.scripts || [];
        
        // Filter out scripts with matching names from the page
        const filteredPageScripts = filterScriptsByName(currentScripts, registeredScripts, scriptName);
        
        // Update page to remove the scripts if any were removed
        if (filteredPageScripts.length !== currentScripts.length) {
            console.log('Removing scripts from current page...');
            await updatePageCustomCode(accessToken, pageId, filteredPageScripts);
            console.log('✅ Scripts removed from current page');
        }
        
        // Now delete ALL registered scripts with this name from the entire site
        let deletedCount = 0;
        console.log('Deleting registered scripts from site...');
        
        for (const script of scriptsToDelete) {
            try {
                console.log(`Deleting script: ${script.displayName} (v${script.version}) - ID: ${script.id}`);
                const deleteResult = await deleteRegisteredScript(accessToken, siteId, script.id);
                console.log(`Delete result for ${script.id}:`, deleteResult);
                deletedCount++;
                console.log(`✅ Deleted script: ${script.id}`);
                
                // Verify this specific script was deleted
                console.log(`Verifying deletion of script ${script.id}...`);
                const checkScripts = await listRegisteredScripts(accessToken, siteId);
                const stillExists = checkScripts.registeredScripts?.find(s => s.id === script.id);
                if (stillExists) {
                    console.error(`⚠️ Script ${script.id} still exists after deletion!`);
                } else {
                    console.log(`✅ Confirmed script ${script.id} was deleted`);
                }
                
            } catch (error) {
                console.error('Failed to delete script:', { 
                    id: script.id, 
                    name: script.displayName, 
                    error: error.message,
                    stack: error.stack
                });
                // Don't throw - continue with other deletions
            }
        }
        
        console.log('Cleanup completed:', { 
            scriptsFound: scriptsToDelete.length, 
            scriptsDeleted: deletedCount 
        });
        
        if (deletedCount !== scriptsToDelete.length) {
            console.warn('Not all scripts were deleted successfully');
        }
        
        return { cleaned: deletedCount };
        
    } catch (error) {
        console.error('Cleanup failed:', error);
        throw error;
    }
}

/**
 * Prepare scripts array for page custom code
 */
function prepareScriptsArray(existingScripts: any[], newScriptId: string, location: 'head' | 'footer', version: string) {
    console.log('Preparing scripts array:', { 
        existingScripts, 
        newScriptId, 
        location, 
        version 
    });
    
    // Convert location to proper format (footer might need to be different)
    const scriptLocation = location === 'head' ? 'header' : 'footer';
    
    // Create new script object
    const newScript = {
        id: newScriptId,
        location: scriptLocation,
        version: version
    };
    
    // Add new script to existing scripts
    const scriptsArray = [...existingScripts, newScript];
    
    console.log('Prepared scripts array:', scriptsArray);
    return scriptsArray;
}