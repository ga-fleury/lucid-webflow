/**
 * Lucid Framework Loader v2.1
 *
 * Automatically detects environment (production/stage/local) and loads the
 * appropriate Lucid Framework configuration. In development mode, connects to
 * local dev server with live reload support.
 *
 * Environments:
 * - Production: Vercel Blob Storage bundles
 * - Stage: Staging environment with fallback
 * - Local: Development server (localhost:3000, ngrok, custom URLs)
 *
 */

;(function ()
{
    'use strict'

    // Configuration is loaded from window.LucidConfig (set by the site's config)
    const _getLucidConfig = () => (typeof window !== 'undefined' && window.LucidConfig) || {}

    const LUCID_ENV_DOMAINS = (() => {
        const config = _getLucidConfig()
        return {
            production: config.domains?.production || [],
            stage: config.domains?.staging || config.domains?.stage || [],
            local: config.domains?.local || ['localhost', '127.0.0.1', '::1']
        }
    })()

    const ENVIRONMENT_PRESETS = (() => {
        const config = _getLucidConfig()
        return {
            production: {
                id: 'production',
                label: 'Production',
                coreUrl: config.coreUrl || null,
                manifestUrl: config.manifestUrl || null,
                bundleBaseUrl: config.bundleBaseUrl || null
            },
            stage: {
                id: 'stage',
                label: 'Stage',
                coreUrl: config.stageCoreUrl || config.coreUrl || null,
                manifestUrl: config.stageManifestUrl || config.manifestUrl || null,
                bundleBaseUrl: config.stageBundleBaseUrl || config.bundleBaseUrl || null
            },
            local: {
                id: 'local',
                label: 'Local Development',
                coreUrl: null,
                manifestUrl: null,
                bundleBaseUrl: null
            }
        }
    })()

    function trimTrailingSlash(value)
    {
        if (typeof value !== 'string') return value
        return value.endsWith('/') ? value.slice(0, -1) : value
    }

    function ensureTrailingSlash(value)
    {
        if (typeof value !== 'string' || !value.length) return value
        return value.endsWith('/') ? value : `${value}/`
    }

    function getForcedEnvironment()
    {
        const forcedFromParam = (getUrlParameter('lucid_env') || '').toLowerCase()
        if (forcedFromParam && ENVIRONMENT_PRESETS[forcedFromParam]) {
            return forcedFromParam
        }

        if (typeof window !== 'undefined') {
            const fromGlobal = window.__LUCID_ENV__ || (window.__LUCID_CONFIG__ && window.__LUCID_CONFIG__.environment)
            if (typeof fromGlobal === 'string' && ENVIRONMENT_PRESETS[fromGlobal]) {
                return fromGlobal
            }
        }

        return null
    }

    function detectHostEnvironment()
    {
        if (typeof window === 'undefined' || !window.location) {
            return 'production'
        }

        const hostname = window.location.hostname.toLowerCase()
        const matchesDomain = (list) => Array.isArray(list) && list.some(domain => domain && hostname === domain.toLowerCase())

        if (matchesDomain(LUCID_ENV_DOMAINS.local)) {
            return 'local'
        }

        if (matchesDomain(LUCID_ENV_DOMAINS.stage)) {
            return 'stage'
        }

        if (matchesDomain(LUCID_ENV_DOMAINS.production)) {
            return 'production'
        }

        const stagePatterns = [
            /(^|\.)stage(\.|-)/,
            /(^|\.)staging(\.|-)/,
            /(^|\.)preview(\.|-)/,
            /\.webflow\.io$/,
            /-stage\b/
        ]

        const matchesStage = stagePatterns.some(pattern => pattern.test(hostname))
        return matchesStage ? 'stage' : 'production'
    }

    function loadScript(url, attributes = {})
    {
        return new Promise((resolve, reject) =>
        {
            if (!url) {
                reject(new Error('loadScript requires a URL'))
                return
            }

            const script = document.createElement('script')
            script.src = url
            script.async = false

            Object.entries(attributes).forEach(([key, value]) =>
            {
                if (value !== undefined && value !== null) {
                    script.setAttribute(key, value)
                }
            })

            script.onload = () => resolve(script)
            script.onerror = (error) => reject(error)

            document.head.appendChild(script)
        })
    }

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

    const QUICK_DEV_ENDPOINTS = [
        () => (window.location.protocol === 'https:' ? 'https://localhost:3000' : null),
        () => 'http://localhost:3000'
    ]

    function isStagingEnvironment()
    {
        const env = (window.__LUCID_ENV_CONTEXT__ && window.__LUCID_ENV_CONTEXT__.id)
            || window.__LUCID_ENV__
            || (window.__LUCID_CONFIG__ && window.__LUCID_CONFIG__.environment)
            || detectHostEnvironment();
        return env === 'stage';
    }

    async function bootstrapEnvironment()
    {
        const forcedEnv = getForcedEnvironment()
        const devModeParam = hasDevModeQuery()

        let envId = forcedEnv
        let serverUrl = null

        if (!serverUrl && !devModeParam && envId !== 'local' && envId !== 'production') {
            serverUrl = await findDevServer({
                endpoints: QUICK_DEV_ENDPOINTS,
                timeout: 600,
                logAttempts: false
            })
            if (serverUrl) {
                envId = 'local'
            }
        }

        if (!serverUrl && (devModeParam || envId === 'local')) {
            serverUrl = await findDevServer({ timeout: 3000 })
            if (serverUrl) {
                envId = 'local'
            } else if (envId === 'local') {
                console.warn('[Lucid Dev Mode] Forced local environment but dev server unavailable')
            }
        }

        if (!envId) {
            envId = detectHostEnvironment()
        }

        if (envId === 'local' && !serverUrl) {
            serverUrl = await findDevServer({
                endpoints: QUICK_DEV_ENDPOINTS,
                timeout: 800,
                logAttempts: false
            })

            if (!serverUrl) {
                serverUrl = await findDevServer({ timeout: 1500 })
            }

            if (!serverUrl) {
                console.warn('[Lucid Dev Mode] No local dev server detected; falling back to remote bundles')
            }
        }

        const preset = ENVIRONMENT_PRESETS[envId] || ENVIRONMENT_PRESETS.production

        const allowParamOverrides = !envId || envId === 'local' || envId === 'stage'
        const manifestOverride = allowParamOverrides ? getUrlParameter('lucid_manifest') : null
        const coreOverride = allowParamOverrides ? getUrlParameter('lucid_core') : null
        const bundleOverride = allowParamOverrides ? getUrlParameter('lucid_bundle') : null

        const config = {
            id: envId,
            label: preset.label,
            manifestUrl: manifestOverride ? manifestOverride.trim() : preset.manifestUrl,
            bundleBaseUrl: bundleOverride ? ensureTrailingSlash(trimTrailingSlash(bundleOverride.trim())) : preset.bundleBaseUrl,
            lucidCoreUrl: coreOverride ? coreOverride.trim() : preset.coreUrl,
            serverUrl: null
        }

        if (envId === 'local' && serverUrl) {
            const normalized = trimTrailingSlash(serverUrl)
            config.serverUrl = normalized
            config.lucidCoreUrl = `${normalized}/modules-compiled/lucid-core.js`

            if (!config.bundleBaseUrl) {
                config.bundleBaseUrl = `${ensureTrailingSlash(normalized)}modules-compiled/`
            }

            if (!config.manifestUrl) {
                config.manifestUrl = preset.manifestUrl
            }
        }

        window.__LUCID_ENV__ = config.id
        window.__LUCID_CONFIG__ = Object.assign({}, window.__LUCID_CONFIG__ || {}, {
            environment: config.id,
            manifestUrl: config.manifestUrl,
            bundleBaseUrl: config.bundleBaseUrl
        })

        if (config.serverUrl) {
            window.lucidDevServerUrl = trimTrailingSlash(config.serverUrl).replace(/^https?:\/\//, '')
        }

        if (!config.lucidCoreUrl) {
            const fallbackEnvId = config.id === 'stage' ? 'stage' : 'production'
            const fallback = ENVIRONMENT_PRESETS[fallbackEnvId]
            if (fallback) {
                if (config.id === 'local') {
                    window.__LUCID_ENV__ = fallbackEnvId
                    window.__LUCID_CONFIG__.environment = fallbackEnvId
                    config.id = fallbackEnvId
                    config.label = fallback.label
                }
                config.lucidCoreUrl = fallback.coreUrl
                if (!config.manifestUrl) {
                    config.manifestUrl = fallback.manifestUrl
                    window.__LUCID_CONFIG__.manifestUrl = fallback.manifestUrl
                }
                if (!config.bundleBaseUrl) {
                    config.bundleBaseUrl = fallback.bundleBaseUrl
                    window.__LUCID_CONFIG__.bundleBaseUrl = fallback.bundleBaseUrl
                }
            }
        }

        if (config.lucidCoreUrl) {
            const coreUrl = config.lucidCoreUrl
            if (window.__lucidCoreLoadedUrl !== coreUrl) {
                await loadScript(coreUrl, { 'data-lucid': 'core' })
                window.__lucidCoreLoadedUrl = coreUrl
            }
        } else if (typeof window.Lucid === 'undefined') {
            throw new Error('Unable to determine lucid-core URL for environment: ' + config.id)
        }

        return config
    }

    // Check if development mode is enabled
    function hasDevModeQuery()
    {
        const params = new URLSearchParams(window.location.search)
        return DEV_PARAMS.some((param) => params.has(param) && params.get(param) !== 'false')
    }

    // Get server type for display purposes
    function getServerType(serverUrl)
    {
        if (serverUrl.includes('ngrok')) return 'ngrok'
        if (serverUrl.includes('https://localhost')) return 'HTTPS'
        if (window.LUCID_DEV_URL === serverUrl) return 'Custom'
        return 'Local'
    }

    // Protect vendor library namespaces from being overwritten
    function protectVendorNamespaces()
    {
        if (window.ScrollTrigger && typeof window.ScrollTrigger === 'function' && !window.ScrollTrigger.ScrollTrigger) {
            const ScrollTriggerClass = window.ScrollTrigger
            window.ScrollTrigger = { ScrollTrigger: ScrollTriggerClass }
        }
        if (window.Draggable && typeof window.Draggable === 'function' && !window.Draggable.Draggable) {
            const DraggableClass = window.Draggable
            window.Draggable = { Draggable: DraggableClass }
        }
    }

    // Check if a dev server URL is available
    async function checkDevServer(url, options = {})
    {
        if (!url) return false

         // Skip health check in production
        const currentEnv = detectHostEnvironment()
        if (currentEnv === 'production') {
            return false
        }


        const {
            timeout = 3000,
            logAttempts = true
        } = options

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
            if (logAttempts) {
                console.log(`  ✓ Trusting explicit ngrok URL: ${url}`)
                console.log(`  ℹ️ Note: If scripts fail to load, ensure ngrok tunnel is running and serving on port 3000`)
            }
            return true
        }

        try
        {
            const controller = new AbortController()
            const timeoutId = setTimeout(() => controller.abort(), timeout)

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
            if (logAttempts) {
                console.log(`  ✗ Health check failed for ${url}:`, error && error.message ? error.message : error)
            }
            return false
        }
    }

    // Find working dev server URL
    async function findDevServer(options = {})
    {
        const {
            endpoints = DEV_ENDPOINTS,
            timeout = 3000,
            logAttempts = true
        } = options

        if (logAttempts) {
            console.log('🔍 Searching for development server...')
        }

        for (const getUrl of endpoints)
        {
            const url = getUrl()
            if (!url) continue

            if (logAttempts) {
                console.log(`  Trying: ${url}`)
            }

            if (await checkDevServer(url, { timeout, logAttempts }))
            {
                if (logAttempts) {
                    console.log(`  ✓ Found working server at: ${url}`)
                }

                // Save to localStorage for next time
                if (!url.includes('window.LUCID_DEV_URL'))
                {
                if (isStagingEnvironment()) {
                    localStorage.setItem('lucid_dev_url', url)
                }
                }

                return url
            }
        }

        return null
    }

    // Load unified vendor bundle from dev server
    async function loadVendorBundle(serverUrl)
    {
        const vendorUrl = `${serverUrl}/modules-compiled/vendor.bundle.js`

        // If vendors are already ready, skip reloading
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            console.log('📦 Vendor bundle already loaded')
            protectVendorNamespaces()
            return
        }

        try {
            console.log('📦 Loading vendor bundle from dev server...')
            if (typeof window !== 'undefined') {
                window.__LucidVendorReady = false
            }
            await loadScript(vendorUrl)
            console.log('✅ Vendor bundle loaded from dev server')
        } catch (error) {
            console.error('❌ Failed to load vendor bundle:', error)
            throw error
        }

        if (typeof window === 'undefined') {
            throw new Error('Vendor bundle requires window context')
        }

        if (!window.__LucidVendorReady) {
            await new Promise((resolve, reject) =>
            {
                const timeout = setTimeout(() =>
                {
                    reject(new Error('Vendor bundle initialization timeout'))
                }, 5000)

                window.addEventListener('lucid:vendors-ready', () =>
                {
                    clearTimeout(timeout)
                    resolve(true)
                }, { once: true })
            })
        }

        protectVendorNamespaces()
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

            // Modify script for immediate execution (DOM is already ready)
            // Make modules globally available and replace DOMContentLoaded with immediate execution
            scriptContent = scriptContent
                .replace(/var\s+(\w+)\s*=\s*function\(\)/, 'window.$1 = function()')
                .replace(
                    /"undefined"!=typeof document&&document\.addEventListener\("DOMContentLoaded",function\(\){/,
                    '"undefined"!=typeof document&&(function(){'
                )
                .replace(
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
            // Create a script element that will load the module
            const script = document.createElement('script')
            script.src = scriptUrl
            script.async = true
            script.crossOrigin = 'anonymous'

            // Store the original onload to call after our processing
            script.onload = () =>
            {
                console.log(`✅ [Dev Mode] Loaded module: ${moduleName}`)
                
                // For modules that expect vendor libraries as parameters, we need to call them
                // with the global variables. This is handled by the bundle's IIFE wrapper.
                // The bundle scripts automatically detect and use global variables when loaded.
                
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
    function showDevIndicator(serverUrl, serverType, environmentLabel)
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
            const envLine = environmentLabel ? `<small>Env: ${environmentLabel}</small><br>` : ''
            indicator.innerHTML = `🚀 Dev Mode: Active<br>${envLine}<small>${serverType}: ${urlDisplay}</small>`
        }
        else
        {
            const envLine = environmentLabel ? `<small>Env: ${environmentLabel}</small><br>` : ''
            indicator.innerHTML = `⚠️ Dev Mode: No Server<br>${envLine}<small>Run: npm run dev:ngrok</small>`
        }

        // Click to toggle visibility
        indicator.addEventListener('click', function ()
        {
            this.style.opacity = this.style.opacity === '0.2' ? '1' : '0.2'
        })

        if (isStagingEnvironment() || environmentLabel === 'Local Development') {
            indicator.addEventListener('dblclick', function ()
            {
                const newUrl = prompt('Enter dev server URL:', serverUrl || 'http://localhost:3000')
                if (newUrl)
                {
                    localStorage.setItem('lucid_dev_url', newUrl)
                    location.reload()
                }
            })
        }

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

    // Initialize Lucid Framework with dev modules
    async function initializeLucidFramework()
    {
        if (!window.Lucid) {
            console.warn('⚠️ Lucid Framework not found, modules may not initialize properly')
            return
        }

        console.log('🚀 Initializing Lucid Framework with dev modules...')
        
        // Initialize framework components (resize, scroll, accessibility)
        if (window.Lucid.resize && typeof window.Lucid.resize.init === 'function') {
            window.Lucid.resize.init()
        }
        if (window.Lucid.scroll && typeof window.Lucid.scroll.init === 'function') {
            window.Lucid.scroll.init()
        }
        if (window.Lucid.accessibility && typeof window.Lucid.accessibility.init === 'function') {
            window.Lucid.accessibility.init()
        }
        
        // Set up global event listeners
        if (window.Lucid.setupGlobalListeners && typeof window.Lucid.setupGlobalListeners === 'function') {
            window.Lucid.setupGlobalListeners()
        }
        
        // Protect vendor namespaces before module initialization
        protectVendorNamespaces()
        
        // Scan and initialize modules on the page
        if (window.Lucid.initPageModules && typeof window.Lucid.initPageModules === 'function') {
            window.Lucid.initPageModules(document.body)
        }
        
        // Publish framework ready event
        if (window.Lucid.bus && typeof window.Lucid.bus.publish === 'function') {
            window.Lucid.bus.publish('framework:ready')
        }
        
        
        console.log('✅ Lucid Framework initialization complete')
    }

    // Initialize development mode
    function setupDevLoadingOverlay()
    {
        const styleId = 'lucid-dev-loading'
        if (document.getElementById(styleId)) {
            return () => {
                const existing = document.getElementById(styleId)
                if (existing) existing.remove()
            }
        }

        const style = document.createElement('style')
        style.id = styleId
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

        return () => {
            const loadingStyle = document.getElementById(styleId)
            if (loadingStyle) loadingStyle.remove()
        }
    }

    async function initDevMode(environment = {})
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
        const serverUrl = environment.serverUrl || await findDevServer()

        if (serverUrl)
        {
            // Determine server type for display
            const serverType = getServerType(serverUrl)

            console.log(`✅ Connected to dev server: ${serverUrl} (${serverType})`)

            // Load vendor bundle first
            await loadVendorBundle(serverUrl)

            // Get all required modules
            const modules = getRequiredModules()

            if (modules.length === 0)
            {
                console.log('ℹ️ No modules found on this page')
                showDevIndicator(serverUrl, serverType, environment.label || environment.id)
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

            // Initialize Lucid Framework
            await initializeLucidFramework()
            
            // Show indicator
            showDevIndicator(serverUrl, serverType, environment.label || environment.id)

            // Log instructions
            console.log('%c📝 Development Mode Active', 'font-weight: bold; color: #4CAF50; font-size: 14px;')
            console.log(`Server: ${serverUrl}`)
            console.log('Double-click indicator to change server URL')
             // ScrollTrigger refresh for local development only
             if (typeof window.ScrollTrigger !== 'undefined') {
                console.log('🔄 Refreshing ScrollTrigger (local dev mode)')
                setTimeout(() => {
                    window.ScrollTrigger.ScrollTrigger.refresh()
                }, 2500)
            }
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
            showDevIndicator(null, null, environment.label || environment.id)
        }
    }

    async function startLucidDevLoader()
    {
        try {
            const environment = await bootstrapEnvironment()
            window.__LUCID_ENV_CONTEXT__ = environment
            const devModeActive = environment.id === 'local' || hasDevModeQuery()

            if (devModeActive) {
                const removeOverlay = setupDevLoadingOverlay()

                const runInitialization = async () => {
                    try {
                        await initDevMode(environment)
                    } finally {
                        setTimeout(removeOverlay, 1000)
                    }
                }

                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', runInitialization, { once: true })
                } else {
                    runInitialization()
                }
            } else {
                const label = environment.label || environment.id
                console.log(`[Lucid Dev Mode] Environment detected: ${label}`)
            }
        } catch (error) {
            console.error('[Lucid Dev Mode] Initialization failed:', error)
        }
    }

    startLucidDevLoader()
})()
