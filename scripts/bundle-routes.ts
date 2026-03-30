#!/usr/bin/env node
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import process from 'node:process';

import {
    scanAllPages,
    scanMultiplePages,
    fetchSitePages,
    type ModuleUsageAnalysis,
} from '../src/lib/multi-route-scanner.ts';
import { decideBundleSplit } from '../src/lib/bundle-decision-engine.ts';
import { buildBundles } from '../src/lib/bundle-builder.ts';
import { composeManifest, generateTimestampVersion } from '../src/lib/bundle-manifest-utils.ts';
import type { BundleManifest, BuiltBundles } from '../src/lib/types/bundle-types.ts';

interface CliOptions {
    routes: string[];
    all: boolean;
    siteId?: string;
    accessToken?: string;
    dryRun: boolean;
    concurrency: number;
    version?: string;
    outDir?: string;
    forceGlobal: boolean;
    help: boolean;
    listVersions: boolean;
    rollback?: string;
    baseUrl?: string;
    writeManifest?: string;
}

const HELP_TEXT = `
Lucid Bundle Routes CLI

Usage:
  npm run bundle-routes -- --routes /,/about --site-id SITE_ID
  npm run bundle-routes -- --all --site-id SITE_ID

Options:
  --routes <comma-separated>   Scan only the specified published paths (e.g. "/", "/pricing")
  --all                        Scan every published page in the site
  --site-id <id>               Webflow site identifier (defaults to WEBFLOW_SITE_ID)
  --access-token <token>       Webflow API access token (defaults to WEBFLOW_SITE_API_TOKEN or WEBFLOW_ACCESS_TOKEN)
  --dry-run                    Skip bundle generation/upload and print analysis only
  --version <semver>           Explicit manifest version (defaults to timestamp-based semver)
  --concurrency <n>            Parallel page fetch limit (default: 4)
  --out-dir <dir>              Write built bundle files to a directory (dry runs skip writing)
  --force-global               Force rebuild of the global bundle even if unchanged (reserved)
  --list-versions              List available manifest versions (not yet implemented)
  --rollback <version>         Roll back to a previous manifest version (not yet implemented)
  --write-manifest <path>      Write manifest JSON to the provided path
  --help                       Show this help message
`;

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(HELP_TEXT);
        process.exit(0);
    }

    if (options.listVersions) {
        console.error('Manifest version listing is not implemented yet.');
        process.exit(1);
    }

    if (options.rollback) {
        console.error('Manifest rollback is not implemented yet.');
        process.exit(1);
    }

    const siteId = options.siteId ?? process.env.WEBFLOW_SITE_ID;
    if (!siteId) {
        console.error('Missing site identifier. Provide --site-id or set WEBFLOW_SITE_ID.');
        process.exit(1);
    }

    const accessToken =
        options.accessToken ??
        process.env.WEBFLOW_SITE_API_TOKEN ??
        process.env.WEBFLOW_ACCESS_TOKEN;

    if (!accessToken) {
        console.error(
            'Missing Webflow access token. Provide --access-token or set WEBFLOW_SITE_API_TOKEN / WEBFLOW_ACCESS_TOKEN.'
        );
        process.exit(1);
    }

    const analysis = options.all
        ? await scanAllPages(accessToken, siteId, {
              concurrency: options.concurrency,
          })
        : await scanSelectedRoutes(accessToken, siteId, options.routes, options.concurrency);

    printAnalysisSummary(analysis);

    const decision = decideBundleSplit(analysis);

    if (options.dryRun) {
        printDecision(decision);
        process.exit(0);
    }

    const bundles = await buildBundles(decision, undefined, {
        siteId,
        generatedAt: new Date().toISOString(),
    });

    const version = options.version ?? generateTimestampVersion();
    const manifest = composeManifest(siteId, version, bundles, analysis.pageMetadata);

    printBundleSummary(bundles, manifest);

    if (options.outDir) {
        await writeBundlesToDisk(options.outDir, bundles, manifest);
    }

    if (options.writeManifest) {
        await writeManifestToDisk(options.writeManifest, manifest);
    }

    console.log('\nNext steps:');
    console.log(
        '  • Upload bundle files to R2 and save manifest (use upcoming deploy command or admin UI).'
    );
    console.log(
        '  • Update Webflow scripts using generated manifest and script injection plan.'
    );
}

function parseArgs(argv: string[]): CliOptions {
    const options: CliOptions = {
        routes: [],
        all: false,
        dryRun: false,
        concurrency: 4,
        forceGlobal: false,
        help: false,
        listVersions: false,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];

        switch (arg) {
            case '--routes': {
                const value = argv[++i];
                if (!value) throw new Error('--routes requires a value');
                options.routes = value
                    .split(',')
                    .map((route) => route.trim())
                    .filter(Boolean);
                break;
            }
            case '--all':
                options.all = true;
                break;
            case '--site-id':
                options.siteId = argv[++i];
                break;
            case '--access-token':
                options.accessToken = argv[++i];
                break;
            case '--dry-run':
                options.dryRun = true;
                break;
            case '--concurrency': {
                const value = Number(argv[++i]);
                if (!Number.isFinite(value) || value <= 0) {
                    throw new Error('--concurrency must be a positive number');
                }
                options.concurrency = value;
                break;
            }
            case '--version':
                options.version = argv[++i];
                break;
            case '--out-dir':
                options.outDir = argv[++i];
                break;
            case '--force-global':
                options.forceGlobal = true;
                break;
            case '--list-versions':
                options.listVersions = true;
                break;
            case '--rollback':
                options.rollback = argv[++i];
                break;
            case '--base-url':
                options.baseUrl = argv[++i];
                break;
            case '--write-manifest':
                options.writeManifest = argv[++i];
                break;
            case '--help':
                options.help = true;
                break;
            default:
                throw new Error(`Unknown argument: ${arg}`);
        }
    }

    if (!options.all && options.routes.length === 0) {
        throw new Error('Provide --routes or --all.');
    }

    return options;
}

async function scanSelectedRoutes(
    accessToken: string,
    siteId: string,
    routes: string[],
    concurrency: number
): Promise<ModuleUsageAnalysis> {
    const pages = await fetchSitePages(accessToken, siteId);
    const matchedPageIds = resolveRoutesToPageIds(routes, pages);

    return scanMultiplePages(accessToken, siteId, matchedPageIds, { concurrency });
}

type SitePageSummary = Awaited<ReturnType<typeof fetchSitePages>>[number];

function resolveRoutesToPageIds(routes: string[], pages: SitePageSummary[]): string[] {
    const normalized = routes.map(normalizeRoute);
    const pageMap = new Map<string, SitePageSummary>();

    for (const page of pages) {
        const effectivePath = derivePublishedPath(page);
        const normalizedPath = normalizeRoute(effectivePath);
        pageMap.set(normalizedPath, page);
    }

    const pageIds: string[] = [];

    for (const route of normalized) {
        const match = pageMap.get(route);

        if (!match) {
            throw new Error(`Unable to resolve route "${route}" to a Webflow page.`);
        }

        pageIds.push(match.id);
    }

    return Array.from(new Set(pageIds));
}

function derivePublishedPath(page: SitePageSummary): string {
    if (page.publishedPath) return page.publishedPath;
    if (page.slug === null || page.slug === undefined || page.slug === 'index') return '/';
    return `/${page.slug}`;
}

function normalizeRoute(route: string): string {
    if (!route) return '/';
    const trimmed = route.trim();
    if (trimmed === '/') return '/';
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function printAnalysisSummary(analysis: ModuleUsageAnalysis) {
    console.log('--- Module Usage Analysis ---');
    console.log(`Pages scanned: ${analysis.totalPages}`);
    console.log(`Unique modules: ${analysis.totalModules}`);
    console.log(`Shared modules (global candidates): ${analysis.sharedModules.join(', ') || 'none'}`);
    console.log(`Unique modules: ${Array.from(analysis.uniqueModules.keys()).join(', ') || 'none'}`);
}

function printDecision(decision: ReturnType<typeof decideBundleSplit>) {
    console.log('\n--- Bundle Plan ---');
    console.log(`Global modules (${decision.globalModules.length}): ${decision.globalModules.join(', ')}`);

    for (const [pageId, modules] of decision.pageSpecificModules.entries()) {
        const pageName = decision.pageNames?.get(pageId) ?? pageId;
        console.log(`Page ${pageName} (${pageId}): ${modules.length ? modules.join(', ') : 'no unique modules'}`);
    }
}


function printBundleSummary(bundles: BuiltBundles, manifest: BundleManifest) {
    console.log('\n--- Bundle Build Summary ---');
    console.log(`Version: ${manifest.version}`);
    if (bundles.vendor && manifest.vendor) {
        console.log(
            `Vendor bundle: ${bundles.vendor.modules.length} deps, ${bundles.vendor.size} bytes, key ${manifest.vendor.r2Key}`
        );
    }
    console.log(
        `Global bundle: ${bundles.global.modules.length} modules, ${bundles.global.size} bytes, key ${manifest.global.r2Key}`
    );

    for (const [pageId, pageBundle] of bundles.pages.entries()) {
        const manifestEntry = manifest.pages[pageId];
        console.log(
            `Page ${pageBundle.pageName} (${pageId}): ${pageBundle.modules.length} modules, ${pageBundle.size} bytes, key ${manifestEntry.r2Key}`
        );
    }
}

async function writeBundlesToDisk(
    outDir: string,
    bundles: BuiltBundles,
    manifest: BundleManifest
) {
    const directory = resolve(process.cwd(), outDir);
    await mkdir(directory, { recursive: true });

    if (bundles.vendor && manifest.vendor) {
        const vendorFilename = manifest.vendor.r2Key.split('/').pop() ?? 'vendor.js';
        const vendorPath = resolve(directory, vendorFilename);
        await writeFile(vendorPath, bundles.vendor.content, 'utf8');
    }

    const globalPath = resolve(directory, manifest.global.r2Key.split('/').pop() ?? 'global.js');
    await writeFile(globalPath, bundles.global.content, 'utf8');

    for (const [pageId, bundle] of bundles.pages.entries()) {
        const manifestEntry = manifest.pages[pageId];
        const fileName = manifestEntry.r2Key.split('/').pop() ?? `${pageId}.js`;
        const filePath = resolve(directory, fileName);
        await writeFile(filePath, bundle.content, 'utf8');
    }

    console.log(`\nBundle files written to ${directory}`);
}

async function writeManifestToDisk(path: string, manifest: BundleManifest) {
    const filePath = resolve(process.cwd(), path);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`Manifest written to ${filePath}`);
}

main().catch((error) => {
    console.error('Bundle routes command failed.');
    console.error(error);
    process.exit(1);
});
