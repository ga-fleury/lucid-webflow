import type { ModuleUsageAnalysis, PageMetadata } from './types/bundle-types.ts';
import { computeContentHash } from './utils/content-hash.ts';

export interface ScanOptions {
    pageIds?: string[];
    concurrency?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
    baseUrl?: string;
}

interface SiteInfo {
    baseUrl: string;
}

interface WebflowPageSummary {
    id: string;
    title: string;
    name?: string | null;
    slug: string | null;
    publishedPath?: string | null;
    collectionId?: string | null;
    parentFolderSlug?: string | null;
}

interface CollectionSummary {
    id: string;
    displayName: string;
    slug: string;
    parentFolderSlug?: string | null;
}

interface CollectionItemSummary {
    id: string;
    slug: string | null;
    fullSlug?: string | null;
    isArchived?: boolean;
    isDraft?: boolean;
}

type ModuleUsageMap = Map<string, Set<string>>;
type PageModuleMap = Map<string, Set<string>>;

const DATA_MODULE_REGEX = /data-module=["']([^"'<>]+)["']/gi;
const GLOBAL_USAGE_THRESHOLD = 0.12; // Require >=12% page coverage to enter the global bundle

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MultiRouteScannerError extends Error {
    constructor(message: string, public readonly cause?: unknown) {
        super(message);
        this.name = 'MultiRouteScannerError';
    }
}

async function fetchSiteInfo(accessToken: string, siteId: string, baseUrlOverride?: string | null): Promise<SiteInfo> {
    if (baseUrlOverride) {
        return { baseUrl: baseUrlOverride.replace(/\/$/, '') };
    }

    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        throw new MultiRouteScannerError(
            `Failed to fetch site info (${response.status} ${response.statusText})`
        );
    }

    const site = (await response.json()) as {
        customDomains?: Array<{ url?: string } | string>;
        subdomain?: string;
        shortName?: string;
    };
    const customDomain = Array.isArray(site.customDomains) ? site.customDomains[0] : null;
    let baseUrl: string | null = null;

    if (customDomain) {
        const domainUrl =
            typeof customDomain === 'string'
                ? customDomain
                : customDomain?.url ?? null;

        if (domainUrl) {
            baseUrl = domainUrl.startsWith('http') ? domainUrl : `https://${domainUrl}`;
        }
    } else if (site.subdomain) {
        baseUrl = `https://${site.subdomain}.webflow.io`;
    } else if (site.shortName) {
        baseUrl = `https://${site.shortName}.webflow.io`;
    }

    if (!baseUrl) {
        throw new MultiRouteScannerError('Site must be published to provide a base URL');
    }

    return { baseUrl };
}

async function fetchSiteCollections(accessToken: string, siteId: string): Promise<CollectionSummary[]> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/collections`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        console.warn('[multi-route-scanner] failed to fetch collections', response.status, response.statusText);
        return [];
    }

    const data = (await response.json()) as
        | { collections?: Array<any> }
        | Array<any>;
    const collectionsRaw = Array.isArray(data) ? data : data.collections ?? [];

    return collectionsRaw.map((collection: any) => ({
        id: collection.id,
        displayName: collection.displayName ?? collection.name ?? 'Collection',
        slug: collection.slug ?? (collection.displayName ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        parentFolderSlug: collection.parentFolder?.slug ?? null,
    }));
}

async function fetchCollectionItems(
    accessToken: string,
    collectionId: string,
    maxItems = 3
): Promise<CollectionItemSummary[]> {
    const items: CollectionItemSummary[] = [];
    const pageSize = 3;
    let offset = 0;

    while (offset < maxItems) {
        const response = await fetch(
            `https://api.webflow.com/v2/collections/${collectionId}/items?offset=${offset}&limit=${pageSize}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                },
            }
        );

        if (!response.ok) {
            console.warn('[multi-route-scanner] failed to fetch collection items', collectionId, response.status);
            break;
        }

        const data = (await response.json()) as { items?: Array<any> } | Array<any>;
        const batch = Array.isArray(data) ? data : data.items ?? [];

        if (!batch.length) {
            break;
        }

        for (const item of batch) {
            items.push({
                id: item.id ?? item._id,
                slug: item.slug ?? item.fieldData?.slug ?? null,
                fullSlug: item.fullSlug ?? item.fieldData?.fullSlug ?? null,
                isArchived: item.isArchived ?? item.archived ?? false,
                isDraft: item.isDraft ?? item.draft ?? false,
            });
        }

        if (batch.length < pageSize) {
            break;
        }

        offset += pageSize;
    }

    return items;
}

function buildCollectionItemPath(collection: CollectionSummary, item: CollectionItemSummary): string {
    const raw = item.fullSlug ?? [collection.parentFolderSlug, collection.slug, item.slug]
        .filter(Boolean)
        .join('/');
    if (!raw) return '/';
    return raw.startsWith('/') ? raw : `/${raw}`;
}

export async function fetchSitePages(accessToken: string, siteId: string): Promise<WebflowPageSummary[]> {
    const allPages: WebflowPageSummary[] = [];
    let offset = 0;
    const limit = 100;

    while (true) {
        const response = await fetch(
            `https://api.webflow.com/v2/sites/${siteId}/pages?offset=${offset}&limit=${limit}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                },
            }
        );

        if (!response.ok) {
            throw new MultiRouteScannerError(
                `Failed to fetch site pages (${response.status} ${response.statusText})`
            );
        }

        const data = (await response.json()) as
            | { items?: WebflowPageSummary[]; pages?: WebflowPageSummary[] }
            | WebflowPageSummary[];
        const pages = Array.isArray(data) ? data : data.items ?? data.pages ?? [];

        if (pages.length === 0) {
            break;
        }

        allPages.push(...pages);

        if (pages.length < limit) {
            break; // Last page reached
        }

        offset += limit;
    }

    return allPages.map((page) => {
        const anyPage = page as any;
        return {
            id: page.id,
            title: page.title ?? page.name ?? 'Untitled Page',
            slug: page.slug ?? null,
            publishedPath: page.publishedPath ?? null,
            collectionId: anyPage.collectionId ?? null,
            parentFolderSlug: anyPage.parentFolder?.slug ?? null,
        };
    });
}

function resolvePageUrl(baseUrl: string, page: WebflowPageSummary): { url: string; path: string } {
    const pagePath =
        page.publishedPath ??
        (page.slug === null || page.slug === undefined || page.slug === 'index'
            ? '/'
            : `/${page.slug}`);

    const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const normalizedPath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;

    return {
        url: `${normalizedBase}${normalizedPath}`,
        path: normalizedPath,
    };
}

function extractModulesFromHtml(html: string): Set<string> {
    const modules = new Set<string>();
    let match: RegExpExecArray | null;

    while ((match = DATA_MODULE_REGEX.exec(html)) !== null) {
        const rawValue = match[1];
        if (!rawValue) continue;

        rawValue
            .split(/\s+/)
            .map((token) => token.trim())
            .filter(Boolean)
            .forEach((moduleName) => modules.add(moduleName));
    }

    return modules;
}

async function fetchPageHtml(url: string, options?: { timeoutMs?: number; signal?: AbortSignal }) {
    const controller = new AbortController();
    const timer =
        options?.timeoutMs && options.timeoutMs > 0
            ? setTimeout(() => controller.abort(), options.timeoutMs)
            : null;

    try {
        const response = await fetch(url, {
            method: 'GET',
            signal: options?.signal ?? controller.signal,
            headers: { Accept: 'text/html,application/xhtml+xml' },
        });

        if (!response.ok) {
            throw new MultiRouteScannerError(
                `Failed to fetch page HTML (${response.status} ${response.statusText})`
            );
        }

        return await response.text();
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function addModulesForPage(
    pageId: string,
    modules: Set<string>,
    moduleUsageMap: ModuleUsageMap,
    pageModuleMap: PageModuleMap
) {
    if (!pageModuleMap.has(pageId)) {
        pageModuleMap.set(pageId, new Set());
    }

    const byPage = pageModuleMap.get(pageId)!;

    for (const moduleName of modules) {
        byPage.add(moduleName);

        if (!moduleUsageMap.has(moduleName)) {
            moduleUsageMap.set(moduleName, new Set());
        }

        moduleUsageMap.get(moduleName)!.add(pageId);
    }
}

async function scanPage(
    page: WebflowPageSummary,
    baseUrl: string,
    options: { timeoutMs?: number; signal?: AbortSignal }
) {
    const { url, path } = resolvePageUrl(baseUrl, page);
    try {
        const html = await fetchPageHtml(url, options);
        const modules = extractModulesFromHtml(html);
        const hash = await computeContentHash(html);

        const metadata: PageMetadata = {
            id: page.id,
            name: page.title ?? page.slug ?? page.id,
            slug: page.slug ?? null,
            url,
            path,
            hash,
        };

        return { modules, metadata };
    } catch (error) {
        console.warn('[multi-route-scanner] fetchPageHtml failed', {
            url,
            pageId: page.id,
            message: error instanceof Error ? error.message : String(error),
        });
        throw error;
    }
}

async function processInBatches<TInput, TResult>(
    items: TInput[],
    handler: (item: TInput) => Promise<TResult>,
    concurrency: number
): Promise<TResult[]> {
    const results: TResult[] = [];
    let index = 0;

    const workerCount = Math.min(concurrency, items.length);
    const workers = Array.from({ length: workerCount }, async () => {
        while (index < items.length) {
            const currentIndex = index++;
            const item = items[currentIndex];
            const result = await handler(item);
            results[currentIndex] = result;
        }
    });

    await Promise.all(workers);

    return results;
}

export async function scanMultiplePages(
    accessToken: string,
    siteId: string,
    pageIds: string[],
    options: ScanOptions = {}
): Promise<ModuleUsageAnalysis> {
    if (!pageIds.length) {
        throw new MultiRouteScannerError('At least one pageId must be provided');
    }

    const { concurrency = 4, timeoutMs = 15000, signal, baseUrl } = options;
    const siteInfo = await fetchSiteInfo(accessToken, siteId, baseUrl);
    const moduleUsageMap: ModuleUsageMap = new Map();
    const pageModuleMap: PageModuleMap = new Map();
    const pageMetadata = new Map<string, PageMetadata>();

    const pageSummaries = await fetchSitePages(accessToken, siteId);
    const pageIdSet = new Set(pageIds);
    const targetPages = pageSummaries.filter((page) => pageIdSet.has(page.id));
    const missingPages = pageIds.filter((pageId) => !targetPages.some((page) => page.id === pageId));

    if (!targetPages.length) {
        throw new MultiRouteScannerError('No matching pages found for provided IDs');
    }

    const collectionTemplatePages = targetPages.filter((page) => Boolean(page.collectionId));
    const staticPages = targetPages.filter((page) => !page.collectionId);

    await processInBatches(
        staticPages,
        async (page) => {
            try {
                const { modules, metadata } = await scanPage(page, siteInfo.baseUrl, { timeoutMs, signal });
                await addModulesForPage(metadata.id, modules, moduleUsageMap, pageModuleMap);
                pageMetadata.set(metadata.id, metadata);
            } catch (error) {
                if (error instanceof MultiRouteScannerError) {
                    console.warn('[multi-route-scanner] page fetch failed', {
                        pageId: page.id,
                        message: error.message,
                    });
                    missingPages.push(page.id);
                    return;
                }
                throw error;
            }
        },
        concurrency
    );

    if (collectionTemplatePages.length) {
        const collections = await fetchSiteCollections(accessToken, siteId);
        const collectionMap = new Map(collections.map((collection) => [collection.id, collection]));
        const handledCollections = new Set<string>();

        for (const page of collectionTemplatePages) {
            const collectionId = page.collectionId ?? undefined;
            if (!collectionId) continue;
            if (handledCollections.has(collectionId)) {
                continue;
            }
            handledCollections.add(collectionId);

            const collectionInfo = collectionMap.get(collectionId);
            if (!collectionInfo) {
                console.warn('[multi-route-scanner] Collection not found for template page', {
                    pageId: page.id,
                    collectionId,
                });
                missingPages.push(page.id);
                continue;
            }

            try {
                // Only fetch 1 sample item per collection (optimization for large collections)
                const items = await fetchCollectionItems(accessToken, collectionId, 1);
                const publishedItems = items.filter((item) => !item.isArchived && !item.isDraft);
                if (!publishedItems.length) {
                    console.warn('[multi-route-scanner] No published items found for collection', {
                        collectionId,
                    });
                    missingPages.push(page.id);
                    continue;
                }

                const sampleItem = publishedItems[0];
                const samplePath = buildCollectionItemPath(collectionInfo, sampleItem);

                if (!samplePath) {
                    console.warn('[multi-route-scanner] Unable to resolve path for collection item', {
                        collectionId,
                    });
                    missingPages.push(page.id);
                    continue;
                }

                // Generate wildcard pattern from sample path
                // Example: "/article/fernandos-function-story" -> "/article/**"
                // Example: "/faqs/some-slug" -> "/faqs/**"
                let collectionBasePath: string;
                
                if (samplePath && samplePath !== '/') {
                    const pathSegments = samplePath.split('/').filter(Boolean);
                    if (pathSegments.length > 0) {
                        // Use the first segment as the base path
                        collectionBasePath = `/${pathSegments[0]}/**`;
                    } else {
                        // Fallback to collection slug if path parsing fails
                        collectionBasePath = collectionInfo.slug 
                            ? `/${collectionInfo.slug}/**`
                            : '/**';
                    }
                } else {
                    // Fallback to collection slug
                    collectionBasePath = collectionInfo.slug 
                        ? `/${collectionInfo.slug}/**`
                        : '/**';
                }

                const samplePage: WebflowPageSummary = {
                    ...page,
                    slug: sampleItem.slug ?? page.slug ?? null,
                    publishedPath: samplePath,
                };

                const { modules, metadata } = await scanPage(samplePage, siteInfo.baseUrl, { timeoutMs, signal });

                metadata.path = samplePath;
                metadata.url = `${siteInfo.baseUrl}${samplePath}`;
                metadata.collectionId = collectionId;
                metadata.collectionItemCount = -1; // Unknown (we only fetched 1 item)
                metadata.sampleItemSlug = sampleItem.slug ?? sampleItem.fullSlug ?? null;
                metadata.pattern = collectionBasePath;
                metadata.isTemplate = true;
                // No extraPaths needed - pattern handles all paths

                console.log(`[multi-route-scanner] Collection template: ${collectionInfo.displayName} → pattern: ${collectionBasePath}`);

                await addModulesForPage(metadata.id, modules, moduleUsageMap, pageModuleMap);
                pageMetadata.set(metadata.id, metadata);
            } catch (error) {
                if (error instanceof MultiRouteScannerError) {
                    console.warn('[multi-route-scanner] collection template fetch failed', {
                        pageId: page.id,
                        message: error.message,
                    });
                    missingPages.push(page.id);
                    continue;
                }
                throw error;
            }
        }
    }

    return buildAnalysis(moduleUsageMap, pageModuleMap, pageMetadata, missingPages);
}

export async function scanAllPages(
    accessToken: string,
    siteId: string,
    options: ScanOptions = {}
): Promise<ModuleUsageAnalysis> {
    const summaries = await fetchSitePages(accessToken, siteId);
    const pageIds = summaries.map((page) => page.id);
    if (pageIds.length === 0) {
        throw new MultiRouteScannerError(
            'No pages were returned for this site. Verify the Webflow access token and site ID, or provide specific page IDs.'
        );
    }
    return scanMultiplePages(accessToken, siteId, pageIds, options);
}

function buildAnalysis(
    moduleUsageMap: ModuleUsageMap,
    pageModuleMap: PageModuleMap,
    pageMetadata: Map<string, PageMetadata>,
    missingPages: string[]
): ModuleUsageAnalysis {
    const usageCounts = new Map<string, number>();
    const sharedModules: string[] = [];
    const uniqueModules = new Map<string, string>();
    const totalPages = pageModuleMap.size;

    for (const [moduleName, pages] of moduleUsageMap.entries()) {
        const count = pages.size;
        usageCounts.set(moduleName, count);
        const usageRatio = totalPages > 0 ? count / totalPages : 0;

        if (count > 1 && usageRatio >= GLOBAL_USAGE_THRESHOLD) {
            sharedModules.push(moduleName);
        } else if (count === 1) {
            uniqueModules.set(moduleName, Array.from(pages)[0]);
        }
    }

    return {
        moduleUsageMap,
        pageModuleMap,
        usageCounts,
        sharedModules: sharedModules.sort(),
        uniqueModules,
        totalPages,
        totalModules: moduleUsageMap.size,
        pageMetadata,
        missingPages: missingPages.length ? missingPages : undefined,
    };
}

export type { ModuleUsageAnalysis, PageMetadata } from './types/bundle-types.ts';
