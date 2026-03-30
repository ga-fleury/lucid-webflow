/**
 * Lucid Framework Development Mode Loader v2
 *
 * Smart detection for multiple development server options:
 * - ngrok tunnel (HTTPS)
 * - Local HTTPS server
 * - Local HTTP server
 *
 * Add this script to your Webflow site's custom code (in the footer)
 */

;(function ()
{
    'use strict'

    // Configuration
    const DEV_PARAMS = ['dev', 'development', 'local']
    const RETRY_ATTEMPTS = 3
    const RETRY_DELAY = 500

    // Helper function to get URL parameter
    function getUrlParameter(name)
    {
        const params = new URLSearchParams(window.location.search)
        const value = params.get(name)
        // Decode the URL if it exists (handles encoded special characters)
        return value ? decodeURIComponent(value) : null
    }

    // Development server endpoints to try (in order of preference)
    const DEV_ENDPOINTS = [
        // 1. Check for ngrok_url parameter in URL (highest priority)
        () => {
            const urlParam = getUrlParameter('ngrok_url') || getUrlParameter('dev_url')
            if (!urlParam) return null
            // Add https:// if no protocol is specified (common for ngrok URLs)
            if (!urlParam.startsWith('http://') && !urlParam.startsWith('https://')) {
                return `https://${urlParam}`
            }
            return urlParam
        },

        // 2. Check for ngrok URL in window object (set by ngrok snippet)
        () => window.LUCID_DEV_URL,

        // 3. Check localStorage for saved dev URL
        () => localStorage.getItem('lucid_dev_url'),

        // 4. Try HTTPS localhost
        () => (window.location.protocol === 'https:' ? 'https://localhost:3000' : null),

        // 5. Try HTTP localhost (for non-HTTPS sites)
        () => (window.location.protocol === 'http:' ? 'http://localhost:3000' : null),

        // 6. Always try HTTP as last resort
        () => 'http://localhost:3000',
    ]

    // Check if development mode is enabled
    function isDevMode()
    {
        const params = new URLSearchParams(window.location.search)
        return DEV_PARAMS.some((param) => params.has(param) && params.get(param) !== 'false')
    }

    // Check if a dev server URL is available
    async function checkDevServer(url)
    {
        if (!url) return false

        // For ngrok URLs passed as parameters, skip health check and trust them
        // (ngrok free tier can have CORS/interstitial issues with health checks)
        const isNgrokUrl = url.includes('ngrok')
        const rawUrlParam = getUrlParameter('ngrok_url') || getUrlParameter('dev_url')
        const isExplicitUrl = rawUrlParam && (
            url === rawUrlParam ||
            url === `https://${rawUrlParam}` ||
            url === `http://${rawUrlParam}`
        )

        if (isNgrokUrl && isExplicitUrl)
        {
            console.log(`  ✓ Trusting explicit ngrok URL: ${url}`)
            console.log(`  ℹ️ Note: If scripts fail to load, ensure ngrok tunnel is running and serving on port 3000`)
            return true
        }

        try
        {
            const controller = new AbortController()
            const timeoutId = setTimeout(() => controller.abort(), 3000) // 3 second timeout

            // Add ngrok-specific headers if it's an ngrok URL
            const headers = isNgrokUrl
                ? {
                      'ngrok-skip-browser-warning': 'true',
                  }
                : {}

            const response = await fetch(`${url}/health`, {
                mode: 'cors',
                method: 'GET',
                signal: controller.signal,
                headers: headers,
            })

            clearTimeout(timeoutId)

            const data = await response.json()
            return data.status === 'ok'
        }
        catch (error)
        {
            // Log error for debugging but don't break the flow
            console.log(`  ✗ Health check failed for ${url}:`, error.message)
            return false
        }
    }

    // Find working dev server URL
    async function findDevServer()
    {
        console.log('🔍 Searching for development server...')

        for (const getUrl of DEV_ENDPOINTS)
        {
            const url = getUrl()
            if (!url) continue

            console.log(`  Trying: ${url}`)

            if (await checkDevServer(url))
            {
                console.log(`  ✓ Found working server at: ${url}`)

                // Save to localStorage for next time
                if (!url.includes('window.LUCID_DEV_URL'))
                {
                    localStorage.setItem('lucid_dev_url', url)
                }

                return url
            }
        }

        return null
    }

    // Load a module bundle from dev server
    async function loadDevModule(serverUrl, moduleName, attempt = 1)
    {
        const scriptUrl = `${serverUrl}/modules/${moduleName}.bundle.js`
        const isNgrokUrl = serverUrl.includes('ngrok')

        // For ngrok URLs, use fetch with headers to bypass warning page
        if (isNgrokUrl)
        {
            return loadModuleViaFetch(scriptUrl, moduleName, attempt)
        }

        // For non-ngrok URLs, use traditional script tag approach
        return loadModuleViaScript(scriptUrl, moduleName, attempt)
    }

    // Load module using fetch + Blob URL (for ngrok)
    async function loadModuleViaFetch(scriptUrl, moduleName, attempt = 1)
    {
        try
        {
            console.log(`📥 [Dev Mode] Fetching module via fetch: ${moduleName}`)

            const response = await fetch(scriptUrl, {
                method: 'GET',
                headers: {
                    'ngrok-skip-browser-warning': 'true',
                },
            })

            if (!response.ok)
            {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`)
            }

            let scriptContent = await response.text()

            // Check if we got HTML instead of JavaScript (ngrok warning page)
            if (scriptContent.trim().startsWith('<!DOCTYPE') || scriptContent.trim().startsWith('<html'))
            {
                throw new Error('Received HTML instead of JavaScript - ngrok tunnel may be down or misconfigured')
            }

            // Modify the script to ensure proper initialization when loaded dynamically
            // 1. Make module globally available by adding window assignment
            // 2. Replace DOMContentLoaded with immediate execution since DOM is already ready
            scriptContent = scriptContent.replace(/var\s+(\w+)\s*=\s*function\(\)/, 'window.$1 = function()')

            // Replace DOMContentLoaded listener with immediate execution
            scriptContent = scriptContent.replace(
                /"undefined"!=typeof document&&document\.addEventListener\("DOMContentLoaded",function\(\){/,
                '"undefined"!=typeof document&&(function(){'
            )

            // Also handle non-minified version
            scriptContent = scriptContent.replace(
                /if \(typeof document !== ['"]undefined['"]\) {\s*document\.addEventListener\(['"]DOMContentLoaded['"]/,
                'if (typeof document !== "undefined") { (function()'
            )

            console.log(`🔧 [Dev Mode] Modified script for immediate initialization`)

            // Create a Blob URL and execute the script
            const blob = new Blob([scriptContent], { type: 'application/javascript' })
            const blobUrl = URL.createObjectURL(blob)

            return new Promise((resolve, reject) =>
            {
                const script = document.createElement('script')
                script.src = blobUrl
                script.async = true

                script.onload = () =>
                {
                    // Clean up the Blob URL to prevent memory leaks
                    URL.revokeObjectURL(blobUrl)
                    console.log(`✅ [Dev Mode] Loaded module via fetch: ${moduleName}`)

                    // Module bundles already include their own initialization code
                    // that runs automatically when the script is loaded.
                    // Manual initialization has been removed to prevent double initialization.
                    // The bundles handle finding [data-module] elements and creating instances.

                    resolve(true)
                }

                script.onerror = (error) =>
                {
                    URL.revokeObjectURL(blobUrl)
                    console.error(`❌ [Dev Mode] Failed to execute fetched module: ${moduleName}`, error)
                    reject(new Error(`Failed to execute ${moduleName}`))
                }

                document.body.appendChild(script)
            })
        }
        catch (error)
        {
            console.error(`❌ [Dev Mode] Fetch failed for ${moduleName}:`, error.message)

            if (attempt < RETRY_ATTEMPTS)
            {
                console.log(`⚠️ [Dev Mode] Retrying ${moduleName} (attempt ${attempt + 1}/${RETRY_ATTEMPTS})`)
                await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY))
                return loadModuleViaFetch(scriptUrl, moduleName, attempt + 1)
            }
            else
            {
                throw new Error(`Failed to load ${moduleName} after ${RETRY_ATTEMPTS} attempts: ${error.message}`)
            }
        }
    }

    // Load module using traditional script tag (for non-ngrok)
    async function loadModuleViaScript(scriptUrl, moduleName, attempt = 1)
    {
        return new Promise((resolve, reject) =>
        {
            const script = document.createElement('script')
            script.src = scriptUrl
            script.async = true
            script.crossOrigin = 'anonymous'

            script.onload = () =>
            {
                console.log(`✅ [Dev Mode] Loaded module: ${moduleName}`)
                resolve(true)
            }

            script.onerror = (error) =>
            {
                console.log(`❌ [Dev Mode] Script load error for ${moduleName}:`, error)

                if (attempt < RETRY_ATTEMPTS)
                {
                    console.log(`⚠️ [Dev Mode] Retrying ${moduleName} (attempt ${attempt + 1}/${RETRY_ATTEMPTS})`)
                    setTimeout(() =>
                    {
                        loadModuleViaScript(scriptUrl, moduleName, attempt + 1)
                            .then(resolve)
                            .catch(reject)
                    }, RETRY_DELAY)
                }
                else
                {
                    console.error(`❌ [Dev Mode] Failed to load module: ${moduleName}`)
                    reject(new Error(`Failed to load ${moduleName} after ${RETRY_ATTEMPTS} attempts`))
                }
            }

            document.body.appendChild(script)
        })
    }

    // Extract unique module names from all data-module attributes
    function getRequiredModules()
    {
        const modules = new Set()
        const elements = document.querySelectorAll('[data-module]')

        elements.forEach((element) =>
        {
            const moduleAttr = element.getAttribute('data-module')
            if (moduleAttr)
            {
                moduleAttr.split(' ').forEach((name) =>
                {
                    if (name.trim())
                    {
                        modules.add(name.trim())
                    }
                })
            }
        })

        return Array.from(modules)
    }

    // Show development mode indicator
    function showDevIndicator(serverUrl, serverType)
    {
        const indicator = document.createElement('div')
        indicator.id = 'lucid-dev-indicator'
        indicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: ${serverUrl ? '#4CAF50' : '#ff9800'};
            color: white;
            padding: 10px 15px;
            border-radius: 5px;
            font-family: monospace;
            font-size: 12px;
            z-index: 99999;
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
            cursor: pointer;
            transition: opacity 0.3s;
            max-width: 300px;
            word-break: break-all;
        `

        if (serverUrl)
        {
            const urlDisplay = serverUrl.replace(/^https?:\/\//, '')
            indicator.innerHTML = `🚀 Dev Mode: Active<br><small>${serverType}: ${urlDisplay}</small>`
        }
        else
        {
            indicator.innerHTML = `⚠️ Dev Mode: No Server<br><small>Run: npm run dev:ngrok</small>`
        }

        // Click to toggle visibility
        indicator.addEventListener('click', function ()
        {
            this.style.opacity = this.style.opacity === '0.2' ? '1' : '0.2'
        })

        // Double click to change server URL
        indicator.addEventListener('dblclick', function ()
        {
            const newUrl = prompt('Enter dev server URL:', serverUrl || 'http://localhost:3000')
            if (newUrl)
            {
                localStorage.setItem('lucid_dev_url', newUrl)
                location.reload()
            }
        })

        document.body.appendChild(indicator)

        // Auto-fade after 5 seconds
        setTimeout(() =>
        {
            if (indicator.parentNode)
            {
                indicator.style.opacity = '0.2'
            }
        }, 5000)
    }

    // Initialize development mode
    async function initDevMode()
    {
        console.log('🔧 Lucid Framework: Development mode v2 detected')

        // Check if R2 scripts are already loaded and remove them
        const existingScripts = document.querySelectorAll('script[src*="script-bucket"]')
        if (existingScripts.length > 0)
        {
            console.warn('⚠️ R2 scripts detected, removing them for development mode')
            existingScripts.forEach(script => script.remove())
        }

        // Find working dev server
        const serverUrl = await findDevServer()

        if (serverUrl)
        {
            // Determine server type for display
            let serverType = 'Local'
            if (serverUrl.includes('ngrok'))
            {
                serverType = 'ngrok'
            }
            else if (serverUrl.includes('https://localhost'))
            {
                serverType = 'HTTPS'
            }
            else if (window.LUCID_DEV_URL === serverUrl)
            {
                serverType = 'Custom'
            }

            console.log(`✅ Connected to dev server: ${serverUrl} (${serverType})`)

            // Get all required modules
            const modules = getRequiredModules()

            if (modules.length === 0)
            {
                console.log('ℹ️ No modules found on this page')
                showDevIndicator(serverUrl, serverType)
                return
            }

            console.log(`📦 Loading ${modules.length} module(s) from dev server:`, modules)

            // Load all modules
            const loadPromises = modules.map((moduleName) =>
                loadDevModule(serverUrl, moduleName).catch((error) =>
                {
                    console.error(`Failed to load ${moduleName}:`, error)
                    return false
                })
            )

            const results = await Promise.all(loadPromises)
            const successCount = results.filter((r) => r === true).length

            console.log(`✨ Development mode ready: ${successCount}/${modules.length} modules loaded`)

            // Load live reload client
            const liveReloadScript = document.createElement('script')
            liveReloadScript.src = `${serverUrl}/live-reload.js`
            liveReloadScript.async = true
            liveReloadScript.onerror = () => {
                console.warn('[Live Reload] Failed to load live reload client')
            }
            document.head.appendChild(liveReloadScript)
            
            // Store server URL for live reload client
            window.lucidDevServerUrl = serverUrl.replace(/^https?:\/\//, '')

            // Initialize Lucid Framework now that modules are loaded
            if (window.Lucid && typeof window.Lucid.init === 'function') {
                console.log('🚀 Initializing Lucid Framework with dev modules...')
                window.Lucid.init()
            }

            // Show indicator
            showDevIndicator(serverUrl, serverType)

            // Log instructions
            console.log('%c📝 Development Mode Active', 'font-weight: bold; color: #4CAF50; font-size: 14px;')
            console.log(`Server: ${serverUrl}`)
            console.log('Double-click indicator to change server URL')
            console.log('Remove ?dev=true to use production modules')
        }
        else
        {
            console.warn('⚠️ No development server found')
            console.log('📌 Falling back to production modules')
            console.log('')
            console.log('%c💡 Start a dev server with one of these:', 'font-weight: bold;')
            console.log('  npm run dev:ngrok        (recommended for HTTPS sites)')
            console.log('  npm run dev-server:https (local HTTPS with self-signed cert)')
            console.log('  npm run dev-server       (HTTP only)')
            console.log('')
            console.log('Or double-click the indicator to set a custom server URL')

            // Show warning indicator
            showDevIndicator(null, null)
        }
    }

    // Check and initialize on DOM ready
    if (isDevMode())
    {
        // Add visual loading state
        const style = document.createElement('style')
        style.id = 'lucid-dev-loading'
        style.textContent = `
            [data-module] {
                position: relative;
                min-height: 50px;
            }
            [data-module]::after {
                content: '🔄 Loading from dev server...';
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(76, 175, 80, 0.95);
                color: white;
                padding: 4px 12px;
                font-size: 11px;
                font-family: monospace;
                border-radius: 4px;
                z-index: 9999;
                animation: devPulse 1s infinite;
                pointer-events: none;
            }
            @keyframes devPulse {
                0%, 100% { opacity: 0.8; }
                50% { opacity: 1; }
            }
        `
        document.head.appendChild(style)

        // Initialize when DOM is ready
        if (document.readyState === 'loading')
        {
            document.addEventListener('DOMContentLoaded', async function ()
            {
                await initDevMode()
                // Remove loading indicators
                setTimeout(() =>
                {
                    const loadingStyle = document.getElementById('lucid-dev-loading')
                    if (loadingStyle) loadingStyle.remove()
                }, 1000)
            })
        }
        else
        {
            initDevMode().then(() =>
            {
                setTimeout(() =>
                {
                    const loadingStyle = document.getElementById('lucid-dev-loading')
                    if (loadingStyle) loadingStyle.remove()
                }, 1000)
            })
        }
    }
})()
