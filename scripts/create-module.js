#!/usr/bin/env node

/**
 * Module Generator Script
 *
 * Usage: npm run create-module -- moduleName
 * Example: npm run create-module -- accordion
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Get module name from command line arguments
const moduleName = process.argv[2];

if (!moduleName) {
    console.error('❌ Error: Module name is required');
    console.log('Usage: npm run create-module -- moduleName');
    console.log('Example: npm run create-module -- accordion');
    process.exit(1);
}

// Convert to camelCase for filename
function toCamelCase(str) {
    return str
        .replace(/[-_](.)/g, (_, char) => char.toUpperCase())
        .replace(/^(.)/, (char) => char.toLowerCase());
}

// Convert to PascalCase for class name
function toPascalCase(str) {
    return str
        .replace(/[-_](.)/g, (_, char) => char.toUpperCase())
        .replace(/^(.)/, (char) => char.toUpperCase());
}

const fileName = toCamelCase(moduleName);
const className = toPascalCase(moduleName);
const templatePath = join(__dirname, '../src/modules/_template.ts');
const outputPath = join(__dirname, `../src/modules/${fileName}.ts`);

// Check if module already exists
if (existsSync(outputPath)) {
    console.error(`❌ Error: Module '${fileName}.ts' already exists`);
    process.exit(1);
}

// Check if template exists
if (!existsSync(templatePath)) {
    console.error('❌ Error: Template file not found at src/modules/_template.ts');
    process.exit(1);
}

// Read template
const template = readFileSync(templatePath, 'utf8');

// Replace placeholders
const moduleContent = template
    .replace(/TemplateModule/g, `${className}`)
    .replace(/template:/g, `${className}:`)
    .replace(/\[Module Name\]/g, className);

// Write new module file
writeFileSync(outputPath, moduleContent, 'utf8');

console.log(`✅ Module created successfully!`);
console.log(`📁 File: src/modules/${fileName}.ts`);
console.log(`🏷️  Class: ${className}Module`);
console.log('');
console.log('Next steps:');
console.log(`1. Edit src/modules/${fileName}.ts to implement your module`);
console.log('2. Run: npm run compile-modules');
console.log(`3. Add data-module="${fileName}" to your HTML elements`);
