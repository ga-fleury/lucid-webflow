export type SearchRecordCategory =
    | 'Biomarkers'
    | 'Biomarker Category'
    | 'Articles'
    | 'FAQs'
    | 'Testimonials'
    | 'Page';

export interface SearchRecord {
    id: string;
    category: SearchRecordCategory;
    icon: 'biomarker' | 'article' | 'faq' | 'testimonial' | 'page';
    tag: 'Biomarker' | 'Article' | 'FAQ' | 'Testimonial' | 'page';
    title: string;
    description: string;
    keywords: string[];
    href: string;
    image: string;
}

export interface SearchDataSummary {
    total: number;
    counts: Partial<Record<SearchRecordCategory, number>>;
    generatedAt: string;
    notes?: ReadonlyArray<string>;
}

export interface SearchDataResult {
    items: SearchRecord[];
    summary: SearchDataSummary;
}

export interface GenerateSearchDataOptions {
    siteId?: string;
    includePageCollections?: ReadonlyArray<string>;
    excludePageSlugs?: ReadonlyArray<string>;
}

const BIOMARKER_COLLECTION_ID = '68d4695e61dc6c7c92137d0d';
const BIOMARKER_CATEGORY_COLLECTION_ID = '68d46c2ee17e4c4c2e5534a0';
const ARTICLE_COLLECTION_ID = '68dd6ea9b34368cecbe25c2a';
const FAQ_COLLECTION_ID = '68d15ce04547b491bac428eb';
const TESTIMONIAL_COLLECTION_ID = '68d4236053cb8a13ce79650d';
const PACKAGE_COLLECTION_ID = '68d468220675b0f39fcbc516';

const DEFAULT_ALLOWED_PAGE_COLLECTIONS: ReadonlySet<string> = new Set();
const DEFAULT_EXCLUDED_PAGE_SLUGS: ReadonlySet<string> = new Set([
    'bf',
    'styleguide',
    'what-we-test-search',
    'function-app-direct',
    'branch_faq',
    '404',
]);

const DEFAULT_EXCLUDED_PAGE_PATHS: ReadonlySet<string> = new Set([
    '/styleguide',
    '/what-we-test-search',
    '/function-app-direct',
    '/branch_faq',
    '/p/m/bf',
    '/p/m/tf',
    '/404',
]);

const DEFAULT_ALWAYS_INCLUDE_PAGE_SLUGS: ReadonlySet<string> = new Set(['what-we-test']);

type RawCollectionItem = Record<string, any> & {
    id?: string;
    slug?: string;
    fieldData?: Record<string, any>;
};

const DEFAULT_PAGE_LIMIT = 100;

const missingReferenceWarnings = new Set<string>();

function getField<T = unknown>(item: RawCollectionItem, key: string): T | undefined {
    if (!item) return undefined;
    const fieldData = item.fieldData ?? {};

    if (key in fieldData) {
        return fieldData[key] as T;
    }

    const altKey = Object.keys(fieldData).find((candidate) => {
        if (candidate === key) return true;
        if (candidate.startsWith(`${key}-`)) return true;
        if (candidate.startsWith(`${key}_`)) return true;
        const normalizedCandidate = candidate.replace(/[-_]\d+$/, '');
        return normalizedCandidate === key;
    });

    if (altKey) {
        return fieldData[altKey] as T;
    }

    return (item as Record<string, any>)[key] as T;
}

function ensureString(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    if (value === null || value === undefined) {
        return '';
    }
    if (Array.isArray(value)) {
        return value.map((entry) => ensureString(entry)).filter(Boolean).join(', ');
    }
    if (typeof value === 'object') {
        const obj = value as Record<string, any>;
        const candidates = [
            obj.text,
            obj.plainText,
            obj.value,
            obj.html,
            obj.content,
            obj.name,
            obj.title,
            obj.displayName,
            obj.label,
            obj.slug,
            obj.url,
        ];

        for (const candidate of candidates) {
            if (typeof candidate === 'string' && candidate.trim()) {
                return candidate;
            }
        }

        if (Array.isArray(obj.nodes)) {
            return normalizeWhitespace(
                obj.nodes
                    .map((node: any) => ensureString(node?.text ?? node?.content ?? ''))
                    .filter(Boolean)
                    .join(' ')
            );
        }

        return '';
    }
    return String(value);
}

function normalizeWhitespace(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

function decodeHtmlEntities(value: string): string {
    return value
        .replace(/&#(\d+);/g, (_, code: string) => {
            const num = Number(code);
            if (Number.isNaN(num)) return _;
            return String.fromCodePoint(num);
        })
        .replace(/&#x([a-fA-F0-9]+);/g, (_, hex: string) => {
            const num = Number.parseInt(hex, 16);
            if (Number.isNaN(num)) return _;
            return String.fromCodePoint(num);
        })
        .replace(
            /&(nbsp|amp|quot|lt|gt|apos|ldquo|rdquo|lsquo|rsquo|hellip);/g,
            (_, entity: string) => {
                switch (entity) {
                    case 'nbsp':
                        return ' ';
                    case 'amp':
                        return '&';
                    case 'quot':
                    case 'ldquo':
                    case 'rdquo':
                        return '"';
                    case 'apos':
                    case 'lsquo':
                    case 'rsquo':
                        return "'";
                    case 'lt':
                        return '<';
                    case 'gt':
                        return '>';
                    case 'hellip':
                        return '…';
                    default:
                        return _;
                }
            }
        );
}

function toPlainText(value: unknown): string {
    if (!value) return '';
    const raw = ensureString(value);
    if (!raw) return '';

    const normalized = raw
        .replace(/<\s*br\s*\/?>/gi, '\n')
        .replace(/<\/\s*p>/gi, '\n')
        .replace(/<\s*li[^>]*>/gi, '\n• ')
        .replace(/<\/\s*(ul|ol)>/gi, '\n');

    const stripped = normalized.replace(/<[^>]+>/g, ' ');
    const decoded = decodeHtmlEntities(stripped);
    return normalizeWhitespace(decoded);
}

function logMissingReference(context: string, id: string): void {
    const key = `${context}:${id}`;
    if (missingReferenceWarnings.has(key)) {
        return;
    }
    missingReferenceWarnings.add(key);
    console.warn(`[search-data] Missing reference name for ${context}: ${id}`);
}

function collectNames(value: unknown, lookup?: Map<string, string>, context?: string): string[] {
    if (!value) return [];

    if (Array.isArray(value)) {
        const results: string[] = [];
        for (const entry of value) {
            if (typeof entry === 'string') {
                const mapped = lookup?.get(entry) ?? entry;
                if (mapped) {
                    results.push(mapped);
                } else if (lookup && context) {
                    logMissingReference(context, entry);
                }
                continue;
            }

            if (entry && typeof entry === 'object') {
                const obj = entry as Record<string, any>;
                const name =
                    obj.name ??
                    obj.title ??
                    obj.displayName ??
                    obj.label ??
                    obj.text ??
                    obj.slug ??
                    '';
                if (name) {
                    results.push(normalizeWhitespace(name));
                }
            }
        }
        return results.filter(Boolean);
    }

    if (typeof value === 'object') {
        const obj = value as Record<string, any>;
        const name =
            obj.name ?? obj.title ?? obj.displayName ?? obj.label ?? obj.text ?? obj.slug ?? '';
        return name ? [normalizeWhitespace(name)] : [];
    }

    if (typeof value === 'string') {
        const tokens = value
            .split(/[;,]/g)
            .map((token) => token.trim())
            .filter(Boolean);

        const resolved = tokens.map((token) => lookup?.get(token) ?? token).map((token) => normalizeWhitespace(token));
        resolved.forEach((token, index) => {
            if (lookup && context && !lookup.has(tokens[index])) {
                logMissingReference(context, tokens[index]);
            }
        });

        return resolved.filter(Boolean);
    }

    return [];
}

function collectIds(value: unknown, context?: string): string[] {
    if (!value) return [];

    if (Array.isArray(value)) {
        const results: string[] = [];
        for (const entry of value) {
            if (typeof entry === 'string' && entry.trim()) {
                results.push(entry.trim());
            } else if (entry && typeof entry === 'object') {
                const obj = entry as Record<string, any>;
                const id = obj.id ?? obj._id ?? obj.value;
                if (typeof id === 'string' && id.trim()) {
                    results.push(id.trim());
                }
            }
        }
        return results.filter(Boolean);
    }

    if (typeof value === 'object') {
        const obj = value as Record<string, any>;
        const id = obj.id ?? obj._id ?? obj.value;
        return typeof id === 'string' && id.trim() ? [id.trim()] : [];
    }

    if (typeof value === 'string') {
        const tokens = value
            .split(/[;,]/g)
            .map((token) => token.trim())
            .filter(Boolean);
        return tokens;
    }

    return [];
}

async function fetchCollectionItems(
    accessToken: string,
    collectionId: string,
    options?: { limit?: number }
): Promise<RawCollectionItem[]> {
    const items: RawCollectionItem[] = [];
    const limit = options?.limit ?? DEFAULT_PAGE_LIMIT;
    let offset = 0;

    while (true) {
        const query = new URLSearchParams({
            offset: String(offset),
            limit: String(limit),
        });

        const response = await fetch(
            `https://api.webflow.com/v2/collections/${collectionId}/items?${query.toString()}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                },
            }
        );

        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(
                `Failed to fetch collection ${collectionId} items (${response.status} ${response.statusText}) ${detail}`
            );
        }

        const data = (await response.json()) as { items?: RawCollectionItem[] } | RawCollectionItem[];
        const batch = Array.isArray(data) ? data : data.items ?? [];

        if (!batch.length) {
            break;
        }

        for (const item of batch) {
            const archived =
                item.isArchived ?? item.archived ?? item.fieldData?.isArchived ?? item.fieldData?.archived ?? false;
            const draft = item.isDraft ?? item.draft ?? item.fieldData?.isDraft ?? item.fieldData?.draft ?? false;
            if (archived || draft) {
                continue;
            }
            items.push(item);
        }

        if (batch.length < limit) {
            break;
        }

        offset += limit;
    }

    return items;
}

function extractSlug(item: RawCollectionItem): string {
    return getField<string>(item, 'slug') ?? item.slug ?? item.id ?? '';
}

function buildImageUrl(value: unknown): string {
    if (!value) {
        return 'no image';
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) {
            return 'no image';
        }
        if (trimmed.startsWith('http')) {
            return trimmed;
        }
        return trimmed;
    }

    if (Array.isArray(value)) {
        for (const entry of value) {
            const resolved = buildImageUrl(entry);
            if (resolved !== 'no image') {
                return resolved;
            }
        }
        return 'no image';
    }

    if (typeof value === 'object') {
        const obj = value as Record<string, any>;
        if (typeof obj.url === 'string' && obj.url.trim()) {
            return obj.url.trim();
        }
        if (typeof obj.fileId === 'string' && obj.fileId.trim()) {
            return obj.fileId.trim();
        }
        if (typeof obj.file === 'string' && obj.file.trim()) {
            return obj.file.trim();
        }
    }

    const raw = ensureString(value);
    return raw || 'no image';
}

function sortSearchRecords(items: SearchRecord[]): SearchRecord[] {
    return [...items].sort((a, b) => {
        if (a.category === b.category) {
            return a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
        }
        return a.category.localeCompare(b.category, 'en', { sensitivity: 'base' });
    });
}

function sanitizeKeywords(values: Array<string | undefined>): string[] {
    return values
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .map((value) => value.replace(/^[-–•]+\s*/g, '').replace(/•/g, ' '))
        .map((value) => normalizeWhitespace(value))
        .filter(Boolean);
}

async function fetchCollectionSchema(
    accessToken: string,
    collectionId: string
): Promise<Record<string, any> | null> {
    try {
        const response = await fetch(`https://api.webflow.com/v2/collections/${collectionId}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
            },
        });

        if (!response.ok) {
            console.warn(
                `[search-data] Failed to fetch collection schema ${collectionId}: ${response.status} ${response.statusText}`
            );
            return null;
        }

        return (await response.json()) as Record<string, any>;
    } catch (error) {
        console.warn('[search-data] Error fetching collection schema', collectionId, error);
        return null;
    }
}

function getReferencedCollectionId(field: Record<string, any> | undefined): string | null {
    if (!field) return null;
    const candidates = [
        field.referenceCollectionId,
        field.collectionId,
        field.targetCollectionId,
        field.settings?.collectionId,
        field.validations?.collectionId,
        field.reference?.collectionId,
        field.reference?.collection?.id,
    ];

    for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim()) {
            return candidate;
        }
    }

    return null;
}

async function buildReferenceLookup(
    accessToken: string,
    schema: Record<string, any> | null,
    items: RawCollectionItem[],
    fieldSlug: string
): Promise<Map<string, string>> {
    if (!schema || !Array.isArray(schema.fields)) {
        return new Map();
    }

    const field = schema.fields.find((entry: any) => entry?.slug === fieldSlug);
    const referencedCollectionId = getReferencedCollectionId(field);
    if (!referencedCollectionId) {
        return new Map();
    }

    const ids = new Set<string>();
    for (const item of items) {
        const value = getField(item, fieldSlug);
        if (Array.isArray(value)) {
            value.forEach((entry) => {
                if (typeof entry === 'string' && entry.trim()) {
                    ids.add(entry);
                } else if (typeof entry === 'object' && entry?.id) {
                    ids.add(String(entry.id));
                }
            });
        } else if (typeof value === 'string' && value.trim()) {
            ids.add(value);
        } else if (typeof value === 'object' && value?.id) {
            ids.add(String(value.id));
        }
    }

    if (ids.size === 0) {
        return new Map();
    }

    const referenceItems = await fetchCollectionItems(accessToken, referencedCollectionId);
    const lookup = new Map<string, string>();

    for (const reference of referenceItems) {
        const possibleIds = [
            reference.id,
            reference._id,
            getField<string>(reference, 'id'),
            getField<string>(reference, '_id'),
        ];
        const resolvedName =
            normalizeWhitespace(
                ensureString(
                    getField(reference, 'name') ??
                        getField(reference, 'title') ??
                        getField(reference, 'label') ??
                        getField(reference, 'display-name')
                )
            ) || normalizeWhitespace(extractSlug(reference));

        for (const identifier of possibleIds) {
            if (typeof identifier === 'string' && identifier.trim()) {
                lookup.set(identifier, resolvedName);
            }
        }
    }

    return lookup;
}

interface PageSummary {
    id: string;
    slug: string | null;
    title: string;
    publishedPath?: string | null;
    metaDescription?: string | null;
    collectionId?: string | null;
    isDraft?: boolean;
    isArchived?: boolean;
}

async function fetchSitePages(accessToken: string, siteId: string): Promise<PageSummary[]> {
    const response = await fetch(`https://api.webflow.com/v2/sites/${siteId}/pages`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(
            `Failed to fetch site pages (${response.status} ${response.statusText}) ${detail}`
        );
    }

    const data = (await response.json()) as { items?: any[]; pages?: any[] } | any[];
    const pagesRaw = Array.isArray(data) ? data : data.items ?? data.pages ?? [];

    return pagesRaw.map((page: any) => {
        const metaDescription =
            page?.seo?.description ??
            page?.seo?.metaDescription ??
            page?.fieldData?.['meta-description'] ??
            page?.fieldData?.description ??
            page?.fieldData?.['short-description'];

        return {
            id: page.id ?? page._id ?? '',
            slug: page.slug ?? page.fieldData?.slug ?? null,
            title:
                page.title ??
                page.displayName ??
                page.name ??
                page.fieldData?.title ??
                page.fieldData?.name ??
                'Untitled page',
            publishedPath: page.publishedPath ?? page.path ?? null,
            metaDescription,
            collectionId: page.collectionId ?? page.fieldData?.collectionId ?? null,
            isDraft: page.isDraft ?? page.draft ?? false,
            isArchived: page.isArchived ?? page.archived ?? false,
        };
    });
}

export async function generateSearchData(
    accessToken: string,
    options: GenerateSearchDataOptions = {}
): Promise<SearchDataResult> {
    if (!accessToken) {
        throw new Error('generateSearchData requires a Webflow access token');
    }

    const allowedPageCollections = new Set<string>([
        ...DEFAULT_ALLOWED_PAGE_COLLECTIONS,
        ...(options.includePageCollections ?? []),
    ]);

    const excludedPageSlugs = new Set<string>([
        ...DEFAULT_EXCLUDED_PAGE_SLUGS,
        ...(options.excludePageSlugs ?? []),
    ]);

    const excludedPagePaths = new Set<string>(DEFAULT_EXCLUDED_PAGE_PATHS);
    const alwaysIncludeSlugs = new Set<string>(DEFAULT_ALWAYS_INCLUDE_PAGE_SLUGS);

    const [
        biomarkersRaw,
        categoriesRaw,
        articlesRaw,
        faqsRaw,
        testimonialsRaw,
        packagesRaw,
        articleSchema,
        testimonialSchema,
        pagesRaw,
    ] = await Promise.all([
        fetchCollectionItems(accessToken, BIOMARKER_COLLECTION_ID),
        fetchCollectionItems(accessToken, BIOMARKER_CATEGORY_COLLECTION_ID),
        fetchCollectionItems(accessToken, ARTICLE_COLLECTION_ID),
        fetchCollectionItems(accessToken, FAQ_COLLECTION_ID),
        fetchCollectionItems(accessToken, TESTIMONIAL_COLLECTION_ID),
        fetchCollectionItems(accessToken, PACKAGE_COLLECTION_ID),
        fetchCollectionSchema(accessToken, ARTICLE_COLLECTION_ID),
        fetchCollectionSchema(accessToken, TESTIMONIAL_COLLECTION_ID),
        options.siteId
            ? fetchSitePages(accessToken, options.siteId).catch((error) => {
                  console.warn('[search-data] Failed to fetch site pages', error);
                  return [];
              })
            : Promise.resolve([]),
    ]);

    const biomarkerNameById = new Map<string, string>();
    for (const item of biomarkersRaw) {
        const id = item.id ?? getField<string>(item, 'id');
        if (id) {
            biomarkerNameById.set(id, normalizeWhitespace(ensureString(getField(item, 'name'))));
        }
    }

    // Find the "included-in-membership" package
    const PACKAGE_INCLUDED_IN_MEMBERSHIP_SLUG = 'included-in-membership';
    const includedInMembershipPackage = packagesRaw.find((pkg) => {
        const slug = extractSlug(pkg);
        return slug === PACKAGE_INCLUDED_IN_MEMBERSHIP_SLUG;
    });
    const includedInMembershipPackageId = includedInMembershipPackage?.id ?? getField<string>(includedInMembershipPackage, 'id');

    if (!includedInMembershipPackageId) {
        console.warn('[search-data] Could not find "included-in-membership" package. All biomarkers will be filtered out.');
    } else {
        console.log(`[search-data] Found "included-in-membership" package with ID: ${includedInMembershipPackageId}`);
    }

    const blogCategoryLookup = await buildReferenceLookup(
        accessToken,
        articleSchema,
        articlesRaw,
        'blog-category'
    );
    const authorLookup = await buildReferenceLookup(accessToken, articleSchema, articlesRaw, 'author');
    const testimonialCategoryLookup = await buildReferenceLookup(
        accessToken,
        testimonialSchema,
        testimonialsRaw,
        'health-priorities-biomarker-categories-2'
    );

    const biomarkersBeforeFilter = biomarkersRaw.length;
    const biomarkerRecords: SearchRecord[] = biomarkersRaw
        .filter((item) => {
            // Only include biomarkers that have the "included-in-membership" package
            if (!includedInMembershipPackageId) {
                return false;
            }

            const packages = getField(item, 'packages');
            const packageIds = collectIds(packages, 'biomarker.packages');

            return packageIds.includes(includedInMembershipPackageId);
        })
        .map((item) => {
            const slug = extractSlug(item);
            const title = normalizeWhitespace(ensureString(getField(item, 'name')));

            if (!slug || !title) {
                return null;
            }

            const description = toPlainText(getField(item, 'description'));
            const keywords = sanitizeKeywords([
                toPlainText(getField(item, 'conditions-this-affects')),
                toPlainText(getField(item, 'symptoms')),
            ]);

            return {
                id: slug,
                category: 'Biomarkers',
                icon: 'biomarker',
                tag: 'Biomarker',
                title,
                description,
                keywords,
                href: `/biomarkers/${slug}`,
                image: 'no image',
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    console.log(
        `[search-data] Biomarkers: ${biomarkersBeforeFilter} total, ${biomarkerRecords.length} with "included-in-membership" package`
    );

    const biomarkerCategoryRecords: SearchRecord[] = categoriesRaw
        .map((item) => {
            const slug = extractSlug(item);
            const title = normalizeWhitespace(ensureString(getField(item, 'name')));

            if (!slug || !title) {
                return null;
            }

            const description =
                toPlainText(getField(item, 'main-body')) ||
                toPlainText(getField(item, 'main-body-2')) ||
                toPlainText(getField(item, 'main-body-rich-text')) ||
                toPlainText(getField(item, 'main-body-text')) ||
                toPlainText(getField(item, 'main-info')) ||
                toPlainText(getField(item, 'main-info-rich-text')) ||
                toPlainText(getField(item, 'fact-middle-section')) ||
                toPlainText(getField(item, 'fact-bottom')) ||
                toPlainText(getField(item, 'fact-middle-section-rich-text')) ||
                toPlainText(getField(item, 'fact-bottom-rich-text'));
            const keywords = sanitizeKeywords([
                toPlainText(getField(item, 'header')),
                toPlainText(getField(item, 'header-rich-text')),
                toPlainText(getField(item, 'subheader')),
                toPlainText(getField(item, 'subheader-rich-text')),
                toPlainText(getField(item, 'pop-out-body')),
                toPlainText(getField(item, 'pop-out-body-rich-text')),
                ...collectNames(getField(item, 'biomarkers'), biomarkerNameById, 'biomarker-category.biomarkers'),
            ]);

            if (!description) {
                const keys = Object.keys(item.fieldData ?? {});
                console.warn(
                    '[search-data] Missing main body text for biomarker category',
                    slug,
                    'available fields:',
                    keys
                );
            }

            return {
                id: slug,
                category: 'Biomarker Category',
                icon: 'biomarker',
                tag: 'Biomarker',
                title,
                description,
                keywords,
                href: `/biomarker-categories/${slug}`,
                image: buildImageUrl(getField(item, 'icon')),
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    const articleRecords: SearchRecord[] = articlesRaw
        .map((item) => {
            const slug = extractSlug(item);
            const title = normalizeWhitespace(ensureString(getField(item, 'name')));

            if (!slug || !title) {
                return null;
            }

            const description = toPlainText(getField(item, 'short-description-header-landing-page'));
            const keywords = sanitizeKeywords([
                toPlainText(getField(item, 'meta-description')),
                toPlainText(getField(item, 'medical-conditions-referenced')),
                ...collectNames(getField(item, 'blog-category'), blogCategoryLookup, 'article.blog-category'),
                ...collectNames(getField(item, 'author'), authorLookup, 'article.author'),
            ]);

            return {
                id: slug,
                category: 'Articles',
                icon: 'article',
                tag: 'Article',
                title,
                description,
                keywords,
                href: `/article/${slug}`,
                image: buildImageUrl(getField(item, 'thumbnail')),
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    const faqRecords: SearchRecord[] = faqsRaw
        .map((item) => {
            const slug = extractSlug(item);
            const title = normalizeWhitespace(ensureString(getField(item, 'name')));

            if (!slug || !title) {
                return null;
            }

            const description = toPlainText(getField(item, 'body'));
            const keywords = sanitizeKeywords([
                toPlainText(getField(item, 'meta-description')),
                toPlainText(getField(item, 'medical-conditions-referenced')),
                ...collectNames(getField(item, 'blog-category'), blogCategoryLookup, 'faq.blog-category'),
                ...collectNames(getField(item, 'author'), authorLookup, 'faq.author'),
            ]);

            return {
                id: slug,
                category: 'FAQs',
                icon: 'faq',
                tag: 'FAQ',
                title,
                description,
                keywords,
                href: `/faqs/${slug}`,
                image: 'no image',
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    const testimonialRecords: SearchRecord[] = testimonialsRaw
        .map((item) => {
            const slug = extractSlug(item);
            const rawTitle =
                getField(item, 'title') ??
                getField(item, 'name') ??
                getField(item, 'first-name') ??
                getField(item, 'first-name-last-initial');
            const title = normalizeWhitespace(ensureString(rawTitle));

            if (!slug || !title) {
                return null;
            }

            const description = toPlainText(getField(item, 'testimonial-copy'));
            const keywords = sanitizeKeywords([
                ...collectNames(
                    getField(item, 'health-priorities-biomarker-categories-2'),
                    testimonialCategoryLookup,
                    'testimonial.health-priorities-biomarker-categories-2'
                ),
                toPlainText(getField(item, 'test-type')),
                toPlainText(getField(item, 'submission-date')),
            ]);

            return {
                id: slug,
                category: 'Testimonials',
                icon: 'testimonial',
                tag: 'Testimonial',
                title,
                description,
                keywords,
                href: `what-people-say/?id=${slug}`,
                image: 'no image',
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    const pageRecords: SearchRecord[] = pagesRaw
        .filter((page) => {
            if (!page) {
                return false;
            }
            if (page.isDraft || page.isArchived) {
                return false;
            }

            if (page.collectionId) {
                if (!allowedPageCollections.has(page.collectionId)) {
                    return false;
                }
            }

            const rawSlug = typeof page.slug === 'string' ? page.slug.trim() : '';
            const path = typeof page.publishedPath === 'string' ? page.publishedPath.trim() : '';
            const candidateSlug =
                rawSlug ||
                (path === '/' || path === '' ? 'home' : path.replace(/^\//, ''));

            if (candidateSlug && excludedPageSlugs.has(candidateSlug)) {
                return false;
            }

            const normalizedPath = path || (rawSlug ? `/${rawSlug}` : '');
            const normalizedPathLower = normalizedPath.toLowerCase();

            // Filter out admin pages based on configured base path
            const basePath = process.env.LUCID_BASE_PATH || '/lucid';
            if (normalizedPathLower.startsWith(`${basePath.toLowerCase()}/admin`)) {
                return false;
            }

            if (normalizedPathLower.startsWith('/campaign/')) {
                return false;
            }

            if (normalizedPathLower.includes('/branch')) {
                return false;
            }

            if (candidateSlug.toLowerCase().startsWith('branch')) {
                return false;
            }

            const forceIncluded = alwaysIncludeSlugs.has(candidateSlug);

            if (!forceIncluded && (candidateSlug.includes('tmp_') || candidateSlug.includes('-test'))) {
                return false;
            }

            if (
                !forceIncluded &&
                (normalizedPathLower.includes('tmp_') || normalizedPathLower.includes('-test'))
            ) {
                return false;
            }

            if (normalizedPathLower && excludedPagePaths.has(normalizedPathLower)) {
                return false;
            }

            return true;
        })
        .map((page) => {
            const rawSlug = typeof page.slug === 'string' ? page.slug.trim() : '';
            let resolvedSlug = rawSlug;
            if (!resolvedSlug) {
                const path = typeof page.publishedPath === 'string' ? page.publishedPath.trim() : '';
                if (path === '/' || path === '') {
                    resolvedSlug = 'home';
                } else if (path) {
                    resolvedSlug = path.replace(/^\//, '');
                }
            }

            const title = normalizeWhitespace(ensureString(page.title));
            if (!resolvedSlug || !title) {
                return null;
            }

            const href =
                (page.publishedPath && page.publishedPath.startsWith('/')) ?
                    page.publishedPath :
                    `/${resolvedSlug}`;

            return {
                id: resolvedSlug,
                category: 'Page',
                icon: 'page',
                tag: 'page',
                title,
                description: normalizeWhitespace(ensureString(page.metaDescription ?? '')),
                keywords: [],
                href,
                image: 'no image',
            } satisfies SearchRecord;
        })
        .filter(Boolean) as SearchRecord[];

    const combined = sortSearchRecords([
        ...biomarkerRecords,
        ...biomarkerCategoryRecords,
        ...articleRecords,
        ...faqRecords,
        ...testimonialRecords,
        ...pageRecords,
    ]);

    const counts: Partial<Record<SearchRecordCategory, number>> = combined.reduce(
        (acc, record) => {
            const current = acc[record.category] ?? 0;
            acc[record.category] = current + 1;
            return acc;
        },
        {} as Partial<Record<SearchRecordCategory, number>>
    );

    return {
        items: combined,
        summary: {
            total: combined.length,
            counts,
            generatedAt: new Date().toISOString(),
            notes: Array.from(missingReferenceWarnings),
        },
    };
}


