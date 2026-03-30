// Get config from window.LucidConfig or use defaults
const getLucidConfig = () => (typeof window !== 'undefined' && window.LucidConfig) || {};
const getBasePath = () => getLucidConfig().basePath || '/lucid';
const getApiBasePath = () => getLucidConfig().apiBasePath || `${getBasePath()}/api`;

class ModuleAnalyzer
{
    constructor()
    {
        this.siteId = this.extractSiteId()
        this.selectedPageId = null
        this.selectedPageName = null
        this.foundModules = []
        this.moduleHistory = JSON.parse(localStorage.getItem('moduleHistory') || '[]')
        this.init()
    }

    extractSiteId()
    {
        const siteIdElement = document.querySelector('[data-site-id]')
        if (siteIdElement)
        {
            return siteIdElement.getAttribute('data-site-id')
        }

        const siteHeader = document.querySelector('.site-info h2')?.textContent
        const siteName = siteHeader?.replace('🌐 Site: ', '').trim() || 'unknown-site'

        console.log('Extracted site ID/name:', siteName)
        return siteName
    }

    async init()
    {
        console.log('ModuleAnalyzer initialized')
        this.setupEventListeners()
        this.renderModuleHistory()
    }

    setupEventListeners()
    {
        // Page selection dropdown
        document.getElementById('pageSelect')?.addEventListener('change', (e) =>
        {
            this.selectPage(e.target.value, e.target.options[e.target.selectedIndex]?.dataset.pageName)
        })

        // Scan and inject buttons
        document.getElementById('scanForModules')?.addEventListener('click', () => this.scanForModules())
        document.getElementById('bundleAndInject')?.addEventListener('click', () => this.bundleAndInject())

        // Refresh pages handler
        document.getElementById('refreshPages')?.addEventListener('click', () => this.refreshPages())
    }

    selectPage(pageId, pageName)
    {
        if (!pageId)
        {
            this.selectedPageId = null
            this.selectedPageName = null
            this.hideResults()
            return
        }

        this.selectedPageId = pageId
        this.selectedPageName = pageName || pageId
        this.hideResults()

        this.showStatus(`Selected page: ${this.selectedPageName}`, 'success')
    }

    hideResults()
    {
        document.getElementById('scanResults').style.display = 'none'
        document.getElementById('processStatus').style.display = 'none'
        document.getElementById('bundleAndInject').style.display = 'none'
        this.foundModules = []
    }

    async scanForModules()
    {
        if (!this.selectedPageId)
        {
            this.showStatus('Please select a page first', 'warning')
            return
        }

        const statusDiv = document.getElementById('scanResults')
        const stepsDiv = document.getElementById('scanSteps')
        stepsDiv.innerHTML = ''
        statusDiv.style.display = 'block'

        try
        {
            this.updateScanStep('🔍 Scanning page for data-module attributes...', 'processing', stepsDiv)

            // Log the request details
            const requestBody = {
                siteId: this.siteId,
                pageId: this.selectedPageId,
            }
            console.log('[SCAN] Request URL:', `${getApiBasePath()}/admin/pages/scan-modules`)
            console.log('[SCAN] Request body:', requestBody)
            console.log('[SCAN] Site ID:', this.siteId)
            console.log('[SCAN] Page ID:', this.selectedPageId)
            console.log('[SCAN] Page Name:', this.selectedPageName)

            const scanResponse = await fetch(`${getApiBasePath()}/admin/pages/scan-modules`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody),
            })

            // Log response details
            console.log('[SCAN] Response status:', scanResponse.status)
            console.log('[SCAN] Response status text:', scanResponse.statusText)
            console.log('[SCAN] Response headers:', Object.fromEntries(scanResponse.headers.entries()))

            const responseText = await scanResponse.text()
            console.log('[SCAN] Raw response text:', responseText)

            let scanResult
            try {
                scanResult = JSON.parse(responseText)
                console.log('[SCAN] Parsed response:', scanResult)
            } catch (parseError) {
                console.error('[SCAN] Failed to parse response as JSON:', parseError)
                console.error('[SCAN] Response was:', responseText)
                throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`)
            }

            if (scanResult.success)
            {
                this.foundModules = scanResult.modules || []

                if (this.foundModules.length === 0)
                {
                    this.updateScanStep('ℹ️ No data-module attributes found on this page', 'completed', stepsDiv)
                    this.showStatus('No modules found on this page', 'info')
                }
                else
                {
                    this.updateScanStep(
                        `✅ Found ${this.foundModules.length} module(s): ${this.foundModules.join(', ')}`,
                        'completed',
                        stepsDiv
                    )
                    this.displayFoundModules()
                    document.getElementById('bundleAndInject').style.display = 'inline-flex'
                    this.showStatus(`Found ${this.foundModules.length} modules on this page`, 'success')
                }
            }
            else
            {
                this.updateScanStep(`❌ Scan failed: ${scanResult.error}`, 'error', stepsDiv)
                if (scanResult.details) {
                    this.updateScanStep(`ℹ️ ${scanResult.details}`, 'info', stepsDiv)
                }
                if (scanResult.pageUrl) {
                    this.updateScanStep(`🔗 Attempted to fetch: ${scanResult.pageUrl}`, 'info', stepsDiv)
                }
                this.showStatus(`Scan failed: ${scanResult.error}`, 'error')
            }
        }
        catch (error)
        {
            console.error('Scan error:', error)
            this.updateScanStep(`❌ Scan error: ${error.message}`, 'error', stepsDiv)
            this.showStatus(`Scan error: ${error.message}`, 'error')
        }
    }

    displayFoundModules()
    {
        const modulesList = document.getElementById('modulesList')
        const modulesDetails = document.getElementById('modulesDetails')

        modulesDetails.innerHTML = this.foundModules
            .map(
                (module) => `
            <div class="detail" style="display: block; margin-bottom: 8px; padding: 8px; background: white; border-radius: 4px;">
                📦 Module: <strong>${module}</strong>
                <br>
                📁 Expected file: <code>/modules/${module}.js</code>
            </div>
        `
            )
            .join('')

        modulesList.style.display = 'block'
    }

    async bundleAndInject()
    {
        if (this.foundModules.length === 0)
        {
            this.showStatus('No modules to bundle', 'warning')
            return
        }

        const statusDiv = document.getElementById('processStatus')
        const stepsDiv = document.getElementById('statusSteps')
        stepsDiv.innerHTML = ''
        statusDiv.style.display = 'block'

        try
        {
            this.updateProcessStep('📦 Loading pre-bundled modules...', 'processing', stepsDiv)

            const replaceExisting = document.getElementById('replaceExisting').checked
            const scriptName = `${this.selectedPageName
                .toLowerCase()
                .replace(/\s+/g, '')
                .replace(/[^a-z0-9-]/g, '')}modules`

            const bundleResponse = await fetch(`${getApiBasePath()}/admin/pages/bundle-modules`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    siteId: this.siteId,
                    pageId: this.selectedPageId,
                    modules: this.foundModules,
                    scriptName: scriptName,
                    replaceExisting: replaceExisting,
                }),
            })

            const bundleResult = await bundleResponse.json()

            if (bundleResult.success)
            {
                this.updateProcessStep('✅ Pre-bundled modules loaded successfully', 'completed', stepsDiv)
                this.updateProcessStep('☁️ Storing bundle in R2 and injecting loader...', 'processing', stepsDiv)

                if (bundleResult.scriptRegistered)
                {
                    this.updateProcessStep(
                        `✅ Bundle stored in R2 (${bundleResult.bundleSizeKB}KB) and loader injected to page`,
                        'completed',
                        stepsDiv
                    )
                }
                else
                {
                    this.updateProcessStep(`❌ R2 storage or script injection failed: ${bundleResult.error}`, 'error', stepsDiv)
                }

                // Show code preview
                this.showCodePreview(bundleResult)

                // Add to history
                this.addToHistory(bundleResult, scriptName)

                this.showStatus('Modules bundled and injected successfully!', 'success')
            }
            else
            {
                this.updateProcessStep(`❌ Bundle failed: ${bundleResult.error}`, 'error', stepsDiv)
                this.showStatus(`Bundle failed: ${bundleResult.error}`, 'error')
            }
        }
        catch (error)
        {
            console.error('Bundle error:', error)
            this.updateProcessStep(`❌ Bundle error: ${error.message}`, 'error', stepsDiv)
            this.showStatus(`Bundle error: ${error.message}`, 'error')
        }
    }

    addToHistory(bundleResult, scriptName)
    {
        const historyItem = {
            pageId: this.selectedPageId,
            pageName: this.selectedPageName,
            modules: this.foundModules,
            scriptName: scriptName,
            bundledAt: new Date().toISOString(),
            codeLength: bundleResult.totalSize || bundleResult.bundledCode?.length || 0,
            scriptId: bundleResult.scriptId,
        }

        this.moduleHistory.unshift(historyItem)
        localStorage.setItem('moduleHistory', JSON.stringify(this.moduleHistory))
        this.renderModuleHistory()
    }

    showCodePreview(bundleResult)
    {
        const previewDiv = document.getElementById('codePreview')
        const codeDiv = document.getElementById('processedCode')

        if (previewDiv && codeDiv)
        {
            // Show information about R2 storage instead of code
            const storageInfo = `// Lucid Framework - R2 Storage Summary
//
// Storage Type: ${bundleResult.scriptType}
// Storage Key: ${bundleResult.storageKey}
// Bundle Size: ${bundleResult.bundleSizeKB}KB
// Loader Size: ${bundleResult.loaderSize} bytes
// Modules: ${bundleResult.moduleResults?.map(m => m.moduleName).join(', ')}
// Script ID: ${bundleResult.scriptId}
// Version: ${bundleResult.version}
//
// The actual bundle is stored in R2 cloud storage and loaded dynamically
// via a lightweight loader script injected into the page.`;

            codeDiv.textContent = storageInfo
            previewDiv.style.display = 'block'
        }
    }

    updateScanStep(message, status, container)
    {
        const stepDiv = document.createElement('div')
        stepDiv.className = `status-step ${status}`
        stepDiv.textContent = message
        container.appendChild(stepDiv)
    }

    updateProcessStep(message, status, container)
    {
        const stepDiv = document.createElement('div')
        stepDiv.className = `status-step ${status}`
        stepDiv.textContent = message
        container.appendChild(stepDiv)
    }

    async refreshPages()
    {
        this.showStatus('Refreshing page list...', 'info')
        window.location.reload()
    }

    showStatus(message, type = 'info')
    {
        const statusDiv = document.getElementById('statusMessages')
        const statusEl = document.createElement('div')
        statusEl.className = `status-message status-${type}`
        statusEl.textContent = message

        statusDiv.appendChild(statusEl)

        setTimeout(() =>
        {
            statusEl.remove()
        }, 5000)
    }

    renderModuleHistory()
    {
        const historyList = document.getElementById('historyList')

        if (this.moduleHistory.length === 0)
        {
            historyList.innerHTML =
                '<p class="no-history">No module analyses yet. Select a page and scan for modules!</p>'
            return
        }

        historyList.innerHTML = this.moduleHistory
            .map(
                (item) => `
            <div class="history-item">
                <div class="history-header">
                    <h4>${item.pageName}</h4>
                    <span class="history-date">${new Date(item.bundledAt).toLocaleString()}</span>
                </div>
                <div class="history-details">
                    <span class="detail">📦 Modules: ${item.modules.join(', ')}</span>
                    <span class="detail">📝 Script: ${item.scriptName}</span>
                    <span class="detail">📏 Size: ${item.codeLength} chars</span>
                    <span class="detail">🗜️ Optimized</span>
                    ${item.scriptId ? `<span class="detail">🆔 ID: ${item.scriptId}</span>` : ''}
                </div>
            </div>
        `
            )
            .join('')
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () =>
{
    new ModuleAnalyzer()
})
