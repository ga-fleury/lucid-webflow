/**
 * Webflow API Helper Functions
 * Used directly in Astro pages that have access to environment variables
 */

import { WebflowClient } from 'webflow-api';

/**
 * Create Webflow client from environment variables
 * Use this in Astro pages where locals.runtime.env is available
 */
export function createWebflowClient(env: any): WebflowClient | null {
    const clientId = env.WEBFLOW_CLIENT_ID;
    const clientSecret = env.WEBFLOW_CLIENT_SECRET;
    
    if (!clientId || !clientSecret) {
        console.error('Webflow credentials not available in environment');
        return null;
    }
    
    return new WebflowClient({
        clientId,
        clientSecret
    });
}

/**
 * Get site information from environment
 */
export function getSiteConfig(env: any) {
    const siteId = env.WEBFLOW_SITE_ID;
    const clientId = env.WEBFLOW_CLIENT_ID;
    const clientSecret = env.WEBFLOW_CLIENT_SECRET;
    
    return {
        siteId,
        hasCredentials: !!(clientId && clientSecret),
        hasSiteId: !!siteId
    };
}

/**
 * Get site information from Webflow API
 */
export async function getSiteInfo(siteId: string, accessToken?: string) {
    if (!accessToken) {
        return {
            id: siteId,
            displayName: siteId,
            shortName: siteId
        };
    }
    
    try {
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            console.error(`Failed to fetch site info: ${response.status} ${response.statusText}`);
            return {
                id: siteId,
                displayName: siteId,
                shortName: siteId
            };
        }

        const siteData = await response.json();
        return {
            id: siteData.id || siteId,
            displayName: siteData.displayName || siteData.name || siteId,
            shortName: siteData.shortName || siteData.displayName || siteData.name || siteId,
            customDomain: siteData.customDomain,
            defaultDomain: siteData.defaultDomain,
            createdOn: siteData.createdOn,
            lastUpdated: siteData.lastUpdated
        };
        
    } catch (error) {
        console.error('Error fetching site info:', error);
        return {
            id: siteId,
            displayName: siteId,
            shortName: siteId
        };
    }
}

/**
 * Scan pages for a site using access token
 */
export async function scanSitePages(siteId: string, accessToken?: string) {
    console.log(`Scanning pages for site: ${siteId}`);
    
    if (!accessToken) {
        // Return mock pages if no access token provided
        console.warn('No access token provided, returning mock data');
        return getMockPages();
    }
    
    try {
        // Use real Webflow API to fetch pages
        const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/pages`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`Webflow API error: ${response.status} ${response.statusText} - ${errorText}`);
            // Fallback to mock data on API error
            return getMockPages();
        }

        const data = await response.json();
        const pages = data.pages || [];
        
        return {
            success: true,
            pages: pages.map(page => ({
                id: page.id,
                displayName: page.displayName || page.title,
                slug: page.slug || '',
                title: page.title || '',
                description: page.seo?.description || '',
                openGraphSettings: page.seo?.openGraph || {},
                customCode: page.customCode || { head: '', footer: '' },
                isHome: page.slug === '' || page.slug === null,
                lastModified: page.lastUpdated || page.createdOn,
                createdOn: page.createdOn
            })),
            totalPages: pages.length,
            scannedAt: new Date().toISOString()
        };
        
    } catch (error) {
        console.error('Error scanning pages:', error);
        // Fallback to mock data on any error
        return getMockPages();
    }
}

/**
 * Get mock pages for fallback/demo purposes
 */
function getMockPages() {
    const mockPages = [
        {
            id: 'home-page',
            displayName: 'Mock Page 1',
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
            displayName: 'Mock page 2',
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
        },
        {
            id: 'contact-page',
            displayName: 'Mock page 3',
            slug: 'contact',
            title: 'Contact Us',
            description: 'Contact page',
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
    
    return {
        success: true,
        pages: mockPages,
        totalPages: mockPages.length,
        scannedAt: new Date().toISOString(),
        note: 'Using mock data - replace with real API call when OAuth tokens persist'
    };
}

/**
 * Bundle and minify JavaScript code
 */
export function bundleCode(code: string, options: any = {}) {
    // Simple JavaScript minifier (basic implementation for edge runtime compatibility)
    function minifyJavaScript(code: string): string {
        return code
            // Remove comments
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\/\/.*$/gm, '')
            // Remove unnecessary whitespace
            .replace(/\s+/g, ' ')
            .replace(/;\s*}/g, '}')
            .replace(/{\s*/g, '{')
            .replace(/}\s*/g, '}')
            .replace(/,\s*/g, ',')
            .replace(/:\s*/g, ':')
            .replace(/;\s*/g, ';')
            // Remove spaces around operators
            .replace(/\s*([=+\-*/%<>!&|^~?:;,{}()[\]])\s*/g, '$1')
            .trim();
    }

    // Extract and process script tags and imports
    function processCodeContent(rawCode: string) {
        const imports: string[] = [];
        const scripts: string[] = [];
        
        // Extract import statements
        const importRegex = /import\s+(?:.*?\s+from\s+)?['"`]([^'"`]+)['"`]\s*;?/g;
        let importMatch;
        while ((importMatch = importRegex.exec(rawCode)) !== null) {
            imports.push(importMatch[0]);
        }
        
        // Extract script tags
        const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
        let scriptMatch;
        while ((scriptMatch = scriptRegex.exec(rawCode)) !== null) {
            scripts.push(scriptMatch[1]);
        }
        
        // Remove import statements and script tags from the raw code
        let processedCode = rawCode
            .replace(importRegex, '')
            .replace(scriptRegex, '');
        
        // If we have scripts, add them to the processed code
        if (scripts.length > 0) {
            processedCode = scripts.join('\n') + '\n' + processedCode;
        }
        
        return {
            processedCode: processedCode.trim(),
            imports,
            scripts,
            hasImports: imports.length > 0,
            hasInlineScripts: scripts.length > 0
        };
    }

    const processed = processCodeContent(code);
    
    // Bundle options
    const bundleOptions = {
        minify: options.minify !== false, // Default to true
        uglify: options.uglify !== false, // Default to true
        preserveImports: options.preserveImports === true, // Default to false
        wrapInIIFE: options.wrapInIIFE !== false, // Default to true
        ...options
    };

    let bundledCode = processed.processedCode;

    // Handle imports if present
    if (processed.hasImports && bundleOptions.preserveImports) {
        // Add import statements back if preserveImports is true
        bundledCode = processed.imports.join('\n') + '\n' + bundledCode;
    } else if (processed.hasImports) {
        // Convert imports to dynamic imports or script tags
        const importTags = processed.imports.map(imp => {
            const urlMatch = imp.match(/['"`]([^'"`]+)['"`]/);
            if (urlMatch) {
                return `<script src="${urlMatch[1]}"></script>`;
            }
            return `<!-- ${imp} -->`;
        }).join('\n');
        
        bundledCode = importTags + '\n<script>\n' + bundledCode + '\n</script>';
    }

    // Minify if requested
    if (bundleOptions.minify && bundledCode) {
        bundledCode = minifyJavaScript(bundledCode);
    }

    // Wrap in IIFE if requested and not already wrapped in script tags
    if (bundleOptions.wrapInIIFE && !bundledCode.includes('<script')) {
        bundledCode = `(function(){${bundledCode}})();`;
    }

    // Generate bundle metadata
    const metadata = {
        originalSize: code.length,
        bundledSize: bundledCode.length,
        compressionRatio: ((code.length - bundledCode.length) / code.length * 100).toFixed(2),
        hasImports: processed.hasImports,
        hasInlineScripts: processed.hasInlineScripts,
        importsCount: processed.imports.length,
        scriptsCount: processed.scripts.length,
        bundledAt: new Date().toISOString()
    };

    return {
        success: true,
        originalCode: code,
        bundledCode,
        metadata,
        processed,
        options: bundleOptions
    };
}

/**
 * Simulate code injection (for demo purposes)
 * In production, this would make actual Webflow API calls
 */
export async function injectCode(
    siteId: string,
    pageId: string,
    code: string,
    location: 'header' | 'footer' = 'footer',
    action: 'append' | 'prepend' | 'replace' = 'append',
    webflowClient?: WebflowClient
) {
    console.log('Code injection simulation:', {
        siteId,
        pageId,
        location,
        action,
        codeLength: code.length
    });

    // Simulate the injection process
    const mockPage = {
        id: pageId,
        displayName: pageId === 'home-page' ? 'Home' : 
                    pageId === 'about-page' ? 'About' : 
                    pageId === 'contact-page' ? 'Contact' : 'Unknown Page'
    };

    // In production, you would:
    // 1. Get current page: const page = await webflowClient.pages.get(pageId);
    // 2. Update custom code: await webflowClient.pages.update(pageId, { customCode: ... });
    // 3. Publish site: await webflowClient.sites.publish(siteId);

    const injectionSummary = {
        pageId,
        siteId,
        location,
        action,
        codeLength: code.length,
        injectedAt: new Date().toISOString(),
        simulated: true
    };

    return {
        success: true,
        summary: injectionSummary,
        message: `Code successfully simulated for injection into page "${mockPage.displayName}"`,
        note: 'This is a simulation - replace with real API calls when OAuth tokens persist'
    };
}