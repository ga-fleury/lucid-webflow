#!/usr/bin/env node

/**
 * Compile the Lucid vendor bundle for development.
 * Bundles GSAP (with plugins) and Lottie into a single IIFE that exposes globals.
 */

import { build } from 'esbuild';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import chalk from 'chalk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, '..', 'src', 'modules-compiled');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'vendor.bundle.js');
const SOURCE_FILE = 'lucid-vendor-dev-entry.ts';

const VENDOR_SPECIFIERS = [
    'gsap',
    'gsap/ScrollTrigger',
    'gsap/Draggable',
    'lottie-web/build/player/lottie_svg',
];

const entrySource = `import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Draggable } from "gsap/Draggable";
import lottie from "lottie-web/build/player/lottie_svg";

(function () {
    if (typeof window === "undefined") {
        return;
    }

    const vendorCatalog = ${JSON.stringify(VENDOR_SPECIFIERS)};
    const vendorGlobals = ["gsap", "ScrollTrigger", "Draggable", "lottie"];

    try {
        window.__LucidVendorCatalog = vendorCatalog;
        window.__LucidVendorGlobals = vendorGlobals;
        window.__LucidVendorReady = false;

        if (gsap && typeof gsap.registerPlugin === "function") {
            if (ScrollTrigger) {
                gsap.registerPlugin(ScrollTrigger);
            }
            if (Draggable) {
                gsap.registerPlugin(Draggable);
            }
        }

        window.gsap = gsap;
        window.ScrollTrigger = { ScrollTrigger };
        window.Draggable = { Draggable };
        window.lottie = lottie;

        window.__LucidVendorReady = true;
        window.dispatchEvent(new CustomEvent("lucid:vendors-ready"));

        console.log("[Lucid Vendor] Dev bundle ready:", {
            gsap: typeof window.gsap,
            ScrollTrigger: typeof window.ScrollTrigger,
            Draggable: typeof window.Draggable,
            lottie: typeof window.lottie,
        });
    } catch (error) {
        console.error("[Lucid Vendor] Failed to initialize vendor bundle", error);
        window.__LucidVendorReady = false;
        window.dispatchEvent(new CustomEvent("lucid:vendors-ready"));
    }
})();`;

async function ensureOutputDirectory() {
    try {
        await fs.access(OUTPUT_DIR);
    } catch {
        await fs.mkdir(OUTPUT_DIR, { recursive: true });
    }
}

async function buildVendorBundle() {
    await ensureOutputDirectory();

    console.log(chalk.cyan('\n🛠️  Building Lucid vendor bundle (development)\n'));

    try {
        await build({
            stdin: {
                contents: entrySource,
                resolveDir: process.cwd(),
                sourcefile: SOURCE_FILE,
            },
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'es2018',
            outfile: OUTPUT_FILE,
            sourcemap: true,
            minify: false,
            logLevel: 'silent',
            banner: {
                js: '/* Lucid Vendor Bundle (development) */',
            },
        });

        console.log(chalk.green('✓ Vendor bundle created at:'), path.relative(process.cwd(), OUTPUT_FILE));
        console.log(chalk.gray('  Includes:'), VENDOR_SPECIFIERS.join(', '));
    } catch (error) {
        console.error(chalk.red('✗ Failed to build vendor bundle'));
        console.error(error.message || error);
        process.exit(1);
    }
}

buildVendorBundle();
