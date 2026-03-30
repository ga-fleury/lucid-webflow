import { zipSync, strToU8 } from 'fflate';

// Get config from window.LucidConfig or use defaults
const getLucidConfig = () => (typeof window !== 'undefined' && window.LucidConfig) || {};
const getBasePath = () => getLucidConfig().basePath || '/lucid';
const getApiBasePath = () => getLucidConfig().apiBasePath || `${getBasePath()}/api`;

interface ProtectedPage {
    pageId: string;
    name: string;
    path: string;
}

interface ScanResponse {
    success: boolean;
    siteId: string;
    analysis: SerializedAnalysis;
    protectedPages?: ProtectedPage[];
}

interface SerializedAnalysis {
    moduleUsage: Array<{ module: string; pages: string[] }>;
    pageModules: Array<{ pageId: string; modules: string[] }>;
    usageCounts: Array<{ module: string; count: number }>;
    sharedModules: string[];
    uniqueModules: Array<{ module: string; pageId: string }>;
    totalPages: number;
    totalModules: number;
    pageMetadata: Array<{ pageId: string; name: string; path: string } & Record<string, unknown>>;
    missingPages?: string[];
}

interface BuildResponse {
    success: boolean;
    siteId: string;
    version: string;
    dryRun: boolean;
    analysis: SerializedAnalysis;
    decision: SerializedDecision;
    bundles: SerializedBuiltBundles;
    manifest: SerializedManifest;
    changeDetection: ChangeDetection;
    previousVersion: string | null;
}

interface SerializedDecision {
    globalModules: string[];
    pageSpecificModules: Array<{ pageId: string; modules: string[] }>;
    estimatedGlobalSize: number;
    estimatedPageSizes: Array<{ pageId: string; size: number }>;
    missingModules: string[];
    pageNames: Array<{ pageId: string; name: string }>;
}

interface SerializedBuiltBundles {
    vendor: {
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    } | null;
    global: {
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    };
    pages: Array<{
        pageId: string;
        pageName: string;
        modules: string[];
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    }>;
    modules: Array<{
        moduleName: string;
        size: number;
        hash: string;
        content: string;
        moduleHashes: Record<string, string>;
    }>;
}

interface SerializedManifest {
    version: string;
    timestamp: string;
    siteId: string;
    bundleRoot?: string | null;
    vendor: {
        modules: string[];
        r2Key: string;
        hash: string;
        size: number;
        bundleSlug: string;
        moduleHashes: Record<string, string>;
    } | null;
    global: {
        modules: string[];
        r2Key: string;
        hash: string;
        size: number;
        bundleSlug: string;
        moduleHashes: Record<string, string>;
    };
    pages: Array<{
        pageId: string;
        pageName: string;
        bundleSlug: string;
        modules: string[];
        r2Key: string;
        hash: string;
        size: number;
        moduleHashes: Record<string, string>;
    }>;
    previousVersion?: string;
}

interface ChangeDetection {
    changedModules: string[];
    affectedGlobal: boolean;
    affectedPages: string[];
    requiresFullRebuild: boolean;
    newlyGlobalModules: string[];
    newlyPageSpecificModules: string[];
    removedModules: string[];
}

type StatusKind = 'idle' | 'loading' | 'success' | 'error';

const state = {
    siteId: '' as string,
    analysis: null as SerializedAnalysis | null,
    buildResult: null as BuildResponse | null,
    changeDetection: null as ChangeDetection | null,
    previousVersion: null as string | null,
    protectedPages: [] as ProtectedPage[],
    passwordMap: {} as Record<string, string>,
};

document.addEventListener('DOMContentLoaded', () => {
    const defaultSiteId = document.querySelector<HTMLElement>('.main-content')?.dataset.defaultSite ?? '';
    const siteInput = document.getElementById('siteIdInput') as HTMLInputElement | null;
    if (siteInput) {
        siteInput.value = defaultSiteId;
    }
    state.siteId = defaultSiteId;

    setupEventListeners();
});

function setupEventListeners() {
    const siteInput = document.getElementById('siteIdInput') as HTMLInputElement | null;
    siteInput?.addEventListener('input', (event) => {
        state.siteId = (event.target as HTMLInputElement).value.trim();
    });

    document.getElementById('scanButton')?.addEventListener('click', () => triggerScan());
    document.getElementById('buildButton')?.addEventListener('click', () => triggerBuild());
    document.getElementById('rescanProtectedButton')?.addEventListener('click', () => triggerRescanProtected());
    document.getElementById('deployStageButton')?.addEventListener('click', () => triggerDeploy('stage'));
    document.getElementById('deployProductionButton')?.addEventListener('click', () => triggerDeploy('production'));
    document.getElementById('downloadZipButton')?.addEventListener('click', () => downloadBundleZip());
    document.getElementById('versionToggleButton')?.addEventListener('click', () => toggleVersionHistory());
    document.getElementById('versionEnvSelect')?.addEventListener('change', () => {
        if (versionHistoryExpanded) loadVersionHistory();
    });
}


async function triggerScan() {
    const scanStatus = document.getElementById('analysisStatus');
    const scanButton = document.getElementById('scanButton') as HTMLButtonElement | null;
    const buildButton = document.getElementById('buildButton') as HTMLButtonElement | null;
    const deployStageButton = document.getElementById('deployStageButton') as HTMLButtonElement | null;
    const deployProductionButton = document.getElementById('deployProductionButton') as HTMLButtonElement | null;
    const downloadZipButton = document.getElementById('downloadZipButton') as HTMLButtonElement | null;
    
    const originalScanLabel = scanButton?.innerHTML ?? '';
    
    // Disable all buttons during scan
    if (scanButton) {
        scanButton.disabled = true;
        scanButton.innerHTML = '⏳ Scanning…';
    }
    if (buildButton) buildButton.disabled = true;
    if (deployStageButton) deployStageButton.disabled = true;
    if (deployProductionButton) deployProductionButton.disabled = true;
    if (downloadZipButton) downloadZipButton.disabled = true;
    
    setStatus(scanStatus, 'Scanning...', 'loading');

    if (!state.siteId) {
        setStatus(scanStatus, 'Site ID required', 'error');
        if (scanButton) {
            scanButton.disabled = false;
            scanButton.innerHTML = originalScanLabel || '🔍 Scan Pages';
        }
        return;
    }

    state.changeDetection = null;
    state.previousVersion = null;
    state.protectedPages = [];
    state.passwordMap = {};

    try {
        const globalPassword = (document.getElementById('sitePasswordInput') as HTMLInputElement)?.value || undefined;
        const response = await fetchJSON<ScanResponse>(`${getApiBasePath()}/admin/bundles/scan-multi`, {
            method: 'POST',
            body: JSON.stringify({ siteId: state.siteId, all: true, pageIds: [], password: globalPassword }),
        });

        if (!response.success) {
            throw new Error('Scan failed');
        }

        state.analysis = response.analysis;
        state.protectedPages = response.protectedPages ?? [];
        renderAnalysis(response.analysis);
        renderProtectedPages(state.protectedPages);
        setStatus(scanStatus, 'Scan complete', 'success');

        // Re-enable build button after successful scan
        if (buildButton) {
            buildButton.disabled = false;
        }
    } catch (error) {
        console.error('Scan failed', error);
        setStatus(scanStatus, 'Scan failed', 'error');
    } finally {
        if (scanButton) {
            scanButton.disabled = false;
            scanButton.innerHTML = originalScanLabel || '🔍 Scan Pages';
        }
    }
}

async function triggerBuild() {
    const buildStatus = document.getElementById('buildStatus');
    const buildButton = document.getElementById('buildButton') as HTMLButtonElement | null;
    const deployStageButton = document.getElementById('deployStageButton') as HTMLButtonElement | null;
    const deployProductionButton = document.getElementById('deployProductionButton') as HTMLButtonElement | null;
    const downloadZipButton = document.getElementById('downloadZipButton') as HTMLButtonElement | null;
    
    const originalLabel = buildButton?.innerHTML ?? '';
    
    setStatus(buildStatus, 'Building...', 'loading');

    if (!state.siteId) {
        setStatus(buildStatus, 'Site ID required', 'error');
        return;
    }

    // Disable all buttons during build
    if (buildButton) {
        buildButton.disabled = true;
        buildButton.innerHTML = '⏳ Building…';
    }
    if (deployStageButton) deployStageButton.disabled = true;
    if (deployProductionButton) deployProductionButton.disabled = true;
    if (downloadZipButton) downloadZipButton.disabled = true;

    try {
        const globalPassword = (document.getElementById('sitePasswordInput') as HTMLInputElement)?.value || undefined;
        const passwordMap = Object.keys(state.passwordMap).length > 0 ? state.passwordMap : undefined;
        const response = await fetchJSON<BuildResponse>(`${getApiBasePath()}/admin/bundles/build`, {
            method: 'POST',
            body: JSON.stringify({
                siteId: state.siteId,
                all: true,
                pageIds: [],
                dryRun: true,
                password: globalPassword,
                passwordMap,
            }),
        });

        if (!response.success) {
            throw new Error('Build failed');
        }

        state.buildResult = response;
        state.analysis = response.analysis;
        state.changeDetection = response.changeDetection;
        state.previousVersion = response.previousVersion;

        renderAnalysis(response.analysis);
        renderBuildResults(response);
        renderChangeDetection(response.changeDetection, response.previousVersion);

        setStatus(buildStatus, `Build ready (v${response.version})`, 'success');

        // Re-enable deploy and download buttons after successful build
        if (deployStageButton) deployStageButton.disabled = false;
        if (deployProductionButton) deployProductionButton.disabled = false;
        if (downloadZipButton) downloadZipButton.disabled = false;
    } catch (error) {
        console.error('Build failed', error);
        setStatus(buildStatus, 'Build failed', 'error');
    } finally {
        if (buildButton) {
            buildButton.disabled = false;
            buildButton.innerHTML = originalLabel || '🛠️ Build Bundles';
        }
    }
}

async function triggerDeploy(environment: 'stage' | 'production') {
    const deployStatus = document.getElementById('deployStatus');
    const deployStageButton = document.getElementById('deployStageButton') as HTMLButtonElement | null;
    const deployProductionButton = document.getElementById('deployProductionButton') as HTMLButtonElement | null;
    const buildButton = document.getElementById('buildButton') as HTMLButtonElement | null;
    const downloadZipButton = document.getElementById('downloadZipButton') as HTMLButtonElement | null;
    
    const activeButton = environment === 'stage' ? deployStageButton : deployProductionButton;
    const activeOriginal = activeButton?.innerHTML ?? '';
    
    setStatus(deployStatus, 'Deploying...', 'loading');

    if (!state.siteId || !state.buildResult) {
        setStatus(deployStatus, 'Build required before deploy', 'error');
        return;
    }

    // Disable all buttons during deploy
    if (deployStageButton) deployStageButton.disabled = true;
    if (deployProductionButton) deployProductionButton.disabled = true;
    if (buildButton) buildButton.disabled = true;
    if (downloadZipButton) downloadZipButton.disabled = true;
    if (activeButton) {
        activeButton.innerHTML = '⏳ Deploying…';
    }

    try {
        const response = await fetchJSON<{ success: boolean; version: string; environment: string; uploaded: Array<{ type: string; url: string }> }>(
            `${getApiBasePath()}/admin/bundles/deploy-blob`,
            {
                method: 'POST',
                body: JSON.stringify({
                    siteId: state.siteId,
                    environment,
                    bundles: state.buildResult.bundles,
                    manifest: state.buildResult.manifest,
                    analysis: state.analysis,
                }),
            }
        );

        if (!response.success) {
            throw new Error('Deploy failed');
        }

        setStatus(deployStatus, `Deploy complete to ${environment} (v${response.version})`, 'success');

        // Show deployment results
        const deployResults = document.getElementById('deployResults');
        const deployResultsJson = document.getElementById('deployResultsJson');
        if (deployResults && deployResultsJson) {
            deployResults.style.display = 'block';
            deployResultsJson.textContent = JSON.stringify(response, null, 2);
        }

        // Refresh version history if panel is open
        if (versionHistoryExpanded) {
            await loadVersionHistory();
        }
    } catch (error) {
        console.error('Deploy failed', error);
        setStatus(deployStatus, 'Deploy failed', 'error');
    } finally {
        // Re-enable all buttons after deploy
        if (deployStageButton) deployStageButton.disabled = false;
        if (deployProductionButton) deployProductionButton.disabled = false;
        if (buildButton) buildButton.disabled = false;
        if (downloadZipButton) downloadZipButton.disabled = false;
        if (activeButton) {
            activeButton.innerHTML = activeOriginal;
        }
    }
}


async function downloadBundleZip() {
    if (!state.buildResult) {
        console.error('[Bundle Manager] Build bundles before downloading the ZIP archive.');
        return;
    }

    try {
        // Debug: Check what bundles we have
        console.log('[Bundle Manager] Available bundles:', {
            vendor: !!state.buildResult.bundles.vendor,
            global: !!state.buildResult.bundles.global,
            pages: state.buildResult.bundles.pages?.length || 0
        });
        
        const files: Record<string, Uint8Array> = {};
        const joinPath = (...segments: Array<string | null | undefined>) =>
            segments
                .filter((segment): segment is string => typeof segment === 'string' && segment.length > 0)
                .map((segment) => segment.replace(/^\/+|\/+$/g, ''))
                .filter((segment) => segment.length > 0)
                .join('/');

        const versionSafe = (state.buildResult.version || 'latest').replace(/[^a-zA-Z0-9.-]/g, '-');

        const bundleRootRaw = state.buildResult.manifest.bundleRoot
            ? state.buildResult.manifest.bundleRoot.replace(/^[.\/]+/, '')
            : null;
        const bundleRootSafe = bundleRootRaw
            ? bundleRootRaw.replace(/[^a-zA-Z0-9/._-]/g, '')
            : null;

        const relativeRoot = bundleRootSafe
            ? bundleRootSafe
                  .replace(/^lucid\/scripts\//, '')
                  .replace(/^lucid-stage\/scripts\//, '')
                  .replace(/^[^\/]+\//, '')
            : versionSafe;
        const bundleDir = (relativeRoot && relativeRoot.length > 0 ? relativeRoot : versionSafe) || 'latest';

        files['manifest.json'] = strToU8(JSON.stringify(state.buildResult.manifest, null, 2), true);
        const analysisSource = state.analysis ?? state.buildResult.analysis;
        if (analysisSource) {
            files['analysis.json'] = strToU8(JSON.stringify(analysisSource, null, 2), true);
        }

        const summary = {
            siteId: state.siteId,
            version: state.buildResult.version,
            generatedAt: new Date().toISOString(),
        };
        files['summary.json'] = strToU8(JSON.stringify(summary, null, 2), true);

        // Include lucid-core.js for easy reference
        try {
            const lucidCoreResponse = await fetch(`${getBasePath()}/lucid-core.js`);
            if (lucidCoreResponse.ok) {
                const lucidCoreContent = await lucidCoreResponse.text();
                files['lucid-core.js'] = strToU8(lucidCoreContent, true);
                console.log('[Bundle Manager] Added lucid-core.js to bundle zip');
            }
        } catch (error) {
            console.warn('[Bundle Manager] Could not fetch lucid-core.js for bundle zip:', error);
        }

        const manifestPages = Array.isArray(state.buildResult.manifest.pages) 
            ? state.buildResult.manifest.pages 
            : Object.values(state.buildResult.manifest.pages || {}) as Array<{ pageId: string; pageName?: string; bundleSlug: string }>;
        const manifestPageMap = new Map(
            manifestPages.map((entry: any) => [entry.pageId, entry])
        );

        if (state.buildResult.bundles.vendor) {
            files[joinPath(bundleDir, 'vendor.js')] = strToU8(state.buildResult.bundles.vendor.content, true);
        }

        // Note: CSS is now inlined into global.js, no separate styles.css file

        files[joinPath(bundleDir, 'global.js')] = strToU8(state.buildResult.bundles.global.content, true);

        const pageBundles = Array.isArray(state.buildResult.bundles.pages)
            ? state.buildResult.bundles.pages
            : Object.values(state.buildResult.bundles.pages || {}) as Array<{ pageId: string; content: string }>;

        pageBundles.forEach((pageBundle: any) => {
            const manifestEntry = manifestPageMap.get(pageBundle.pageId);
            const slugSource = manifestEntry?.bundleSlug || manifestEntry?.pageName || pageBundle.pageId;
            const safeSlug = (slugSource || 'page').replace(/[^a-zA-Z0-9.-]/g, '-');
            files[joinPath(bundleDir, 'pages', `${safeSlug}.js`)] = strToU8(pageBundle.content, true);
        });

        // Include individual module files for emergency fallback
        const moduleBundles = Array.isArray(state.buildResult.bundles.modules)
            ? state.buildResult.bundles.modules
            : Object.values(state.buildResult.bundles.modules || {}) as Array<{ moduleName: string; content: string }>;
        
        moduleBundles.forEach((moduleBundle: any) => {
            const safeModuleName = moduleBundle.moduleName.replace(/[^a-zA-Z0-9.-]/g, '-');
            files[joinPath(bundleDir, 'modules', `${safeModuleName}.js`)] = strToU8(moduleBundle.content, true);
        });

        const zipped = zipSync(files, { level: 9 });
        const blob = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `lucid-bundles-${versionSafe}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error('Failed to generate bundle ZIP', error);
    }
}

function renderAnalysis(analysis: SerializedAnalysis) {
    const sharedList = document.getElementById('sharedModulesList');
    const pageContainer = document.getElementById('pageModulesContainer');
    const analysisJson = document.getElementById('analysisJson');
    const pagesScanned = analysis.pageModules.length;
    const totalPages = analysis.totalPages ?? pagesScanned;
    const usageCountMap = new Map<string, number>();

    for (const entry of analysis.usageCounts ?? []) {
        usageCountMap.set(entry.module, entry.count);
    }

    const formatPercent = (count: number, total: number) => {
        if (!total) return '0%';
        const percent = (count / total) * 100;
        return Number.isInteger(percent) ? `${percent.toFixed(0)}%` : `${percent.toFixed(1)}%`;
    };

    if (sharedList) {
        sharedList.innerHTML = '';
        if (analysis.sharedModules.length === 0) {
            sharedList.innerHTML = '<li>No shared modules found</li>';
            sharedList.classList.add('empty');
        } else {
            sharedList.classList.remove('empty');
            analysis.sharedModules.forEach((module) => {
                const li = document.createElement('li');
                const name = document.createElement('span');
                name.className = 'module-name';
                name.textContent = module;

                const usage = document.createElement('span');
                usage.className = 'module-usage';

                const count = usageCountMap.get(module) ?? 0;
                usage.textContent =
                    totalPages > 0
                        ? `${formatPercent(count, totalPages)} (${count}/${totalPages} pages)`
                        : `${count} pages`;

                li.appendChild(name);
                li.appendChild(usage);
                sharedList.appendChild(li);
            });
        }
    }

    if (pageContainer) {
        pageContainer.innerHTML = '';
        const sharedSet = new Set(analysis.sharedModules);

        // Add stats cards
        const totalModules = analysis.pageModules.reduce((sum, page) => sum + page.modules.length, 0);
        const sharedModules = analysis.sharedModules.length;
        const uniqueModules = analysis.pageModules.reduce((sum, page) => 
            sum + page.modules.filter(module => !sharedSet.has(module)).length, 0);

        // Update stats
        const totalPagesEl = document.getElementById('totalPages');
        const totalModulesEl = document.getElementById('totalModules');
        const sharedModulesEl = document.getElementById('sharedModules');
        const uniqueModulesEl = document.getElementById('uniqueModules');
        const scanStatsEl = document.getElementById('scanStats');

        if (totalPagesEl) totalPagesEl.textContent = pagesScanned.toString();
        if (totalModulesEl) totalModulesEl.textContent = totalModules.toString();
        if (sharedModulesEl) sharedModulesEl.textContent = sharedModules.toString();
        if (uniqueModulesEl) uniqueModulesEl.textContent = uniqueModules.toString();
        if (scanStatsEl) scanStatsEl.style.display = 'grid';

        analysis.pageModules.forEach((entry) => {
            // Create page card
            const pageCard = document.createElement('div');
            pageCard.className = 'page-module-card';

            const pageMeta = analysis.pageMetadata.find((meta) => meta.pageId === entry.pageId);
            const pageName = pageMeta?.name || entry.pageId;

            // Create card header
            const cardHeader = document.createElement('div');
            cardHeader.className = 'page-card-header';

            const title = document.createElement('h4');
            title.textContent = pageName;
            cardHeader.appendChild(title);

            // Add module count badge
            const moduleCount = document.createElement('span');
            moduleCount.className = 'module-count-badge';
            moduleCount.textContent = `${entry.modules.length} modules`;
            cardHeader.appendChild(moduleCount);

            pageCard.appendChild(cardHeader);

            // Separate unique and shared modules
            const uniqueModules = entry.modules.filter((module) => !sharedSet.has(module));
            const sharedModulesForPage = entry.modules.filter((module) => sharedSet.has(module));

            // Create unique modules section
            if (uniqueModules.length > 0) {
                const uniqueSection = document.createElement('div');
                uniqueSection.className = 'module-section';

                const uniqueTitle = document.createElement('h5');
                uniqueTitle.textContent = 'Page-Specific Modules';
                uniqueTitle.className = 'section-title unique-title';
                uniqueSection.appendChild(uniqueTitle);

                const uniqueList = document.createElement('ul');
                uniqueList.className = 'page-module-list';

                uniqueModules.forEach((module) => {
                    const li = document.createElement('li');
                    li.textContent = module;
                    uniqueList.appendChild(li);
                });

                uniqueSection.appendChild(uniqueList);
                pageCard.appendChild(uniqueSection);
            }

            // Create shared modules section
            if (sharedModulesForPage.length > 0) {
                const sharedSection = document.createElement('div');
                sharedSection.className = 'module-section';

                const sharedTitle = document.createElement('h5');
                sharedTitle.textContent = 'Global Bundle Modules';
                sharedTitle.className = 'section-title shared-title';
                sharedSection.appendChild(sharedTitle);

                const sharedList = document.createElement('ul');
                sharedList.className = 'page-module-list shared-modules';

                sharedModulesForPage.forEach((module) => {
                    const li = document.createElement('li');
                    li.textContent = module;
                    sharedList.appendChild(li);
                });

                sharedSection.appendChild(sharedList);
                pageCard.appendChild(sharedSection);
            }

            // Add empty state if no modules
            if (uniqueModules.length === 0 && sharedModulesForPage.length === 0) {
                const emptyState = document.createElement('div');
                emptyState.className = 'empty-state';
                emptyState.innerHTML = `
                    <div class="empty-icon">📭</div>
                    <p>No modules found for this page</p>
                `;
                pageCard.appendChild(emptyState);
            }

            pageContainer.appendChild(pageCard);
        });
    }

    if (analysisJson) {
        analysisJson.textContent = JSON.stringify(analysis, null, 2);
    }
}

function renderBuildResults(build: BuildResponse) {
    const vendorPre = document.getElementById('vendorBundleSummary');
    const vendorActions = document.getElementById('vendorBundleActions');
    const globalPre = document.getElementById('globalBundleSummary');
    const globalActions = document.getElementById('globalBundleActions');
    const pageContainer = document.getElementById('pageBundleSummaries');
    const bundlesJson = document.getElementById('bundlesJson');

    if (vendorPre) {
        if (build.bundles.vendor) {
            vendorPre.textContent = `Deps: ${build.bundles.vendor.modules.join(', ') || 'none'}\nSize: ${formatBytes(
                build.bundles.vendor.size
            )}\nHash: ${build.bundles.vendor.hash}`;
        } else {
            vendorPre.textContent = 'No vendor bundle generated.';
        }
    }

    if (vendorActions) {
        vendorActions.innerHTML = '';
        if (build.dryRun && build.bundles.vendor) {
            const button = createDownloadButton(
                'Download vendor bundle',
                `lucid-vendor-${build.version}.js`,
                build.bundles.vendor.content
            );
            vendorActions.appendChild(button);
        }
    }

    if (globalPre) {
        globalPre.textContent = `Modules: ${build.bundles.global.modules.join(', ') || 'none'}\nSize: ${formatBytes(
            build.bundles.global.size
        )}\nHash: ${build.bundles.global.hash}`;
    }

    if (globalActions) {
        globalActions.innerHTML = '';
        if (build.dryRun) {
            const button = createDownloadButton(
                'Download global bundle',
                `lucid-global-${build.version}.js`,
                build.bundles.global.content
            );
            globalActions.appendChild(button);
        }
    }

    if (pageContainer) {
        pageContainer.innerHTML = '';
        const pageBundles = Array.isArray(build.bundles.pages)
            ? build.bundles.pages
            : Object.values(build.bundles.pages || {}) as Array<{ pageId: string; pageName: string; modules: string[]; size: number; content: string }>;
        pageBundles.forEach((page: any) => {
            const block = document.createElement('div');
            block.className = 'page-block';
            const title = document.createElement('strong');
            title.textContent = page.pageName;
            block.appendChild(title);

            const moduleList = document.createElement('ul');
            moduleList.className = 'data-list';
            if (page.modules.length === 0) {
                const li = document.createElement('li');
                li.textContent = 'No modules';
                moduleList.appendChild(li);
            } else {
                page.modules.forEach((module: string) => {
                    const li = document.createElement('li');
                    li.textContent = module;
                    moduleList.appendChild(li);
                });
            }
            block.appendChild(moduleList);

            const sizeLine = document.createElement('p');
            sizeLine.textContent = `Size: ${formatBytes(page.size)}`;
            block.appendChild(sizeLine);

            if (build.dryRun) {
                const button = createDownloadButton(
                    'Download bundle',
                    `lucid-${page.pageId}-${build.version}.js`,
                    page.content
                );
                block.appendChild(button);
            }

            pageContainer.appendChild(block);
        });
    }

    if (bundlesJson) {
        bundlesJson.textContent = JSON.stringify(build.bundles, null, 2);
    }
}

function renderChangeDetection(change: ChangeDetection | null, previousVersion: string | null) {
    const container = document.getElementById('changeDetectionContainer');
    const summary = document.getElementById('changeDetectionSummary');
    
    if (!container || !summary) return;

    // Only show change detection if we have a previous version to compare to
    if (!change || !previousVersion) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'block';

    const lines = [
        `Baseline Version: ${previousVersion}`,
        `Changed Modules: ${change.changedModules.join(', ') || 'none'}`,
        `Newly Global Modules: ${change.newlyGlobalModules.join(', ') || 'none'}`,
        `Newly Page-Specific Modules: ${change.newlyPageSpecificModules.join(', ') || 'none'}`,
        `Removed Modules: ${change.removedModules.join(', ') || 'none'}`,
        `Requires Full Rebuild: ${change.requiresFullRebuild ? 'yes' : 'no'}`,
        `Global Bundle Affected: ${change.affectedGlobal ? 'yes' : 'no'}`,
        `Affected Pages: ${change.affectedPages.join(', ') || 'none'}`,
    ];

    summary.textContent = lines.join('\n');
}

async function fetchJSON<T>(url: string, options: RequestInit): Promise<T> {
    const response = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });

    const text = await response.text();
    try {
        const payload = text ? (JSON.parse(text) as T) : ({} as T);

        if (!response.ok) {
            const message = (payload as unknown as { error?: string }).error || response.statusText;
            throw new Error(message);
        }

        return payload;
    } catch (error) {
        if (!response.ok) {
            const message = text || response.statusText;
            throw new Error(message);
        }

        console.error('Failed to parse JSON response', error, text);
        throw new Error('Invalid JSON response');
    }
}

function setStatus(element: Element | null, text: string, status: StatusKind) {
    if (!element) return;
    element.textContent = text;
    element.className = `status-pill status-${status}`;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const value = bytes / Math.pow(1024, i);
    return `${value.toFixed(2)} ${sizes[i]}`;
}

function createDownloadButton(label: string, filename: string, content: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-secondary';
    button.textContent = label;
    button.addEventListener('click', () => {
        const blob = new Blob([content], { type: 'application/javascript; charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
    });
    return button;
}

/* ── Protected Pages ──────────────────────────────────────────── */

function renderProtectedPages(protectedPages: ProtectedPage[]) {
    const container = document.getElementById('protectedPagesContainer');
    const list = document.getElementById('protectedPagesList');
    const rescanButton = document.getElementById('rescanProtectedButton') as HTMLButtonElement | null;

    if (!container || !list) return;

    if (!protectedPages.length) {
        container.style.display = 'none';
        list.innerHTML = '';
        if (rescanButton) rescanButton.disabled = true;
        return;
    }

    container.style.display = 'block';
    list.innerHTML = '';

    for (const page of protectedPages) {
        const item = document.createElement('div');
        item.className = 'protected-page-item';
        item.style.cssText = 'margin-bottom: 16px';

        const info = document.createElement('div');
        info.className = 'page-info';
        info.innerHTML = `<span class="page-name" style="font-weight:bold;">${escapeHtml(page.name)}</span><span class="page-path">${escapeHtml(page.path)}</span>`;

        const input = document.createElement('input');
        input.type = 'password';
        input.placeholder = 'Provide page password';
        input.id = `password-${page.pageId}`;
        input.addEventListener('input', () => {
            if (input.value) {
                state.passwordMap[page.pageId] = input.value;
            } else {
                delete state.passwordMap[page.pageId];
            }
            if (rescanButton) {
                rescanButton.disabled = Object.keys(state.passwordMap).length === 0;
            }
        });

        item.appendChild(info);
        item.appendChild(input);
        list.appendChild(item);
    }

    if (rescanButton) rescanButton.disabled = true;
}

function escapeHtml(str: string): string {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

async function triggerRescanProtected() {
    const scanStatus = document.getElementById('analysisStatus');
    const rescanButton = document.getElementById('rescanProtectedButton') as HTMLButtonElement | null;
    const buildButton = document.getElementById('buildButton') as HTMLButtonElement | null;

    if (!state.siteId || Object.keys(state.passwordMap).length === 0) return;

    const originalLabel = rescanButton?.innerHTML ?? '';
    if (rescanButton) {
        rescanButton.disabled = true;
        rescanButton.innerHTML = '⏳ Re-scanning…';
    }
    setStatus(scanStatus, 'Re-scanning protected pages...', 'loading');

    try {
        const pageIds = Object.keys(state.passwordMap);
        const response = await fetchJSON<ScanResponse>(`${getApiBasePath()}/admin/bundles/scan-multi`, {
            method: 'POST',
            body: JSON.stringify({
                siteId: state.siteId,
                all: false,
                pageIds,
                passwordMap: state.passwordMap,
            }),
        });

        if (!response.success) {
            throw new Error('Re-scan failed');
        }

        // Merge results into existing analysis
        if (state.analysis && response.analysis) {
            mergeAnalysis(state.analysis, response.analysis);
        }

        // Pages that were NOT included in the re-scan (no password entered) must be preserved.
        const rescannedIds = new Set(pageIds);
        const notRescanned = state.protectedPages.filter((p) => !rescannedIds.has(p.pageId));

        // Pages that WERE re-scanned but still failed remain in the API response.
        const stillProtectedFromApi = response.protectedPages ?? [];

        state.protectedPages = [...notRescanned, ...stillProtectedFromApi];

        // Clear passwords only for pages that were successfully scanned
        const stillProtectedIds = new Set(state.protectedPages.map((p) => p.pageId));
        for (const pageId of pageIds) {
            if (!stillProtectedIds.has(pageId)) {
                delete state.passwordMap[pageId];
            }
        }

        renderAnalysis(state.analysis!);
        renderProtectedPages(state.protectedPages);
        setStatus(scanStatus, 'Re-scan complete', 'success');

        if (buildButton) buildButton.disabled = false;
    } catch (error) {
        console.error('Re-scan failed', error);
        setStatus(scanStatus, 'Re-scan failed', 'error');
    } finally {
        if (rescanButton) {
            rescanButton.disabled = Object.keys(state.passwordMap).length === 0;
            rescanButton.innerHTML = originalLabel || 'Re-scan Protected Pages';
        }
    }
}

function mergeAnalysis(existing: SerializedAnalysis, incoming: SerializedAnalysis) {
    // Merge pageModules
    const existingPageIds = new Set(existing.pageModules.map((p) => p.pageId));
    for (const entry of incoming.pageModules) {
        if (existingPageIds.has(entry.pageId)) {
            const idx = existing.pageModules.findIndex((p) => p.pageId === entry.pageId);
            if (idx >= 0) existing.pageModules[idx] = entry;
        } else {
            existing.pageModules.push(entry);
        }
    }

    // Merge pageMetadata
    const existingMetaIds = new Set(existing.pageMetadata.map((m) => m.pageId));
    for (const meta of incoming.pageMetadata) {
        if (existingMetaIds.has(meta.pageId)) {
            const idx = existing.pageMetadata.findIndex((m) => m.pageId === meta.pageId);
            if (idx >= 0) existing.pageMetadata[idx] = meta;
        } else {
            existing.pageMetadata.push(meta);
        }
    }

    // Recalculate module usage and counts from merged pageModules
    const modulePages = new Map<string, Set<string>>();
    for (const entry of existing.pageModules) {
        for (const mod of entry.modules) {
            if (!modulePages.has(mod)) modulePages.set(mod, new Set());
            modulePages.get(mod)!.add(entry.pageId);
        }
    }

    existing.moduleUsage = Array.from(modulePages.entries())
        .map(([module, pages]) => ({ module, pages: Array.from(pages).sort() }))
        .sort((a, b) => a.module.localeCompare(b.module));

    existing.usageCounts = existing.moduleUsage
        .map((u) => ({ module: u.module, count: u.pages.length }))
        .sort((a, b) => a.module.localeCompare(b.module));

    const totalPages = existing.pageModules.length;
    const threshold = 0.12;
    existing.sharedModules = existing.usageCounts
        .filter((u) => u.count > 1 && (totalPages > 0 ? u.count / totalPages : 0) >= threshold)
        .map((u) => u.module)
        .sort();

    existing.uniqueModules = existing.usageCounts
        .filter((u) => u.count === 1)
        .map((u) => {
            const pageId = modulePages.get(u.module)?.values().next().value ?? '';
            return { module: u.module, pageId };
        })
        .sort((a, b) => a.module.localeCompare(b.module));

    existing.totalPages = totalPages;
    existing.totalModules = existing.moduleUsage.length;

    // Remove re-scanned pages from missingPages
    if (existing.missingPages) {
        const incomingIds = new Set(incoming.pageModules.map((p) => p.pageId));
        existing.missingPages = existing.missingPages.filter((id) => !incomingIds.has(id));
        if (existing.missingPages.length === 0) delete existing.missingPages;
    }
}

/* ── Version History & Rollback ─────────────────────────────────── */

let versionHistoryExpanded = false;

function getSelectedEnvironment(): 'stage' | 'production' {
    const select = document.getElementById('versionEnvSelect') as HTMLSelectElement | null;
    return (select?.value as 'stage' | 'production') || 'production';
}

async function toggleVersionHistory() {
    const body = document.getElementById('versionHistoryBody');
    const toggle = document.getElementById('versionToggleButton');

    if (!body || !toggle) return;

    versionHistoryExpanded = !versionHistoryExpanded;
    body.style.display = versionHistoryExpanded ? 'block' : 'none';
    toggle.classList.toggle('expanded', versionHistoryExpanded);

    if (versionHistoryExpanded) {
        await loadVersionHistory();
    }
}

async function loadVersionHistory() {
    const container = document.getElementById('versionListContainer');
    const statusEl = document.getElementById('versionHistoryStatus');

    if (!container) return;

    if (!state.siteId) {
        container.innerHTML = '<div class="version-empty">Enter a Site ID first.</div>';
        setStatus(statusEl, 'Site ID required', 'error');
        return;
    }

    setStatus(statusEl, 'Loading...', 'loading');
    container.innerHTML = '<div class="version-empty">Loading versions...</div>';

    try {
        const env = getSelectedEnvironment();
        const response = await fetchJSON<{
            success: boolean;
            versions: string[];
            currentVersion: string | null;
            error?: string;
        }>(`${getApiBasePath()}/admin/bundles/versions?siteId=${encodeURIComponent(state.siteId)}&environment=${env}`, {
            method: 'GET',
        });

        if (!response.success) {
            throw new Error(response.error || 'Failed to load versions');
        }

        renderVersionList(response.versions, response.currentVersion);
        setStatus(statusEl, `${response.versions.length} version(s)`, 'success');
    } catch (error) {
        console.error('Failed to load version history', error);
        container.innerHTML = '<div class="version-empty">Failed to load version history.</div>';
        setStatus(statusEl, 'Load failed', 'error');
    }
}

function renderVersionList(versions: string[], currentVersion: string | null) {
    const container = document.getElementById('versionListContainer');
    if (!container) return;

    if (versions.length === 0) {
        container.innerHTML = '<div class="version-empty">No versions found.</div>';
        return;
    }

    const list = document.createElement('ul');
    list.className = 'version-list';

    for (const version of versions) {
        const isCurrent = version === currentVersion;
        const li = document.createElement('li');
        li.className = `version-item${isCurrent ? ' active' : ''}`;

        const label = document.createElement('span');
        label.className = 'version-label';
        label.textContent = version;
        li.appendChild(label);

        if (isCurrent) {
            const badge = document.createElement('span');
            badge.className = 'version-badge';
            badge.textContent = 'Active';
            li.appendChild(badge);
        } else {
            const rollbackBtn = document.createElement('button');
            rollbackBtn.className = 'btn-rollback';
            rollbackBtn.textContent = 'Rollback';
            rollbackBtn.addEventListener('click', () => triggerRollback(version));
            li.appendChild(rollbackBtn);
        }

        list.appendChild(li);
    }

    container.innerHTML = '';
    container.appendChild(list);
}

async function triggerRollback(version: string) {
    if (!confirm(`Roll back to version ${version}? This will make all CDN-served bundles serve the older version.`)) {
        return;
    }

    const statusEl = document.getElementById('versionHistoryStatus');
    setStatus(statusEl, 'Rolling back...', 'loading');

    // Disable all rollback buttons during the operation
    const buttons = document.querySelectorAll<HTMLButtonElement>('.btn-rollback');
    buttons.forEach((btn) => (btn.disabled = true));

    try {
        const response = await fetchJSON<{
            success: boolean;
            version: string;
            error?: string;
        }>(`${getApiBasePath()}/admin/bundles/rollback`, {
            method: 'POST',
            body: JSON.stringify({ siteId: state.siteId, version, environment: getSelectedEnvironment() }),
        });

        if (!response.success) {
            throw new Error(response.error || 'Rollback failed');
        }

        setStatus(statusEl, `Rolled back to ${version}`, 'success');
        await loadVersionHistory();
    } catch (error) {
        console.error('Rollback failed', error);
        setStatus(statusEl, 'Rollback failed', 'error');
        buttons.forEach((btn) => (btn.disabled = false));
    }
}
