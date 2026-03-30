# Function Health Integration Guide

This guide explains how to add Function Health specific modules to your Lucid Framework installation.

## Overview

The FH modules are maintained in a separate repository (`lucid-fh-modules`) and can be added to your project as a git submodule or npm package.

## Adding FH Modules

### Method 1: Git Submodule (Recommended)

```bash
cd your-lucid-project
git submodule add https://github.com/your-org/lucid-fh-modules.git packages/fh-modules
```

Then update your `lucid.config.json`:

```json
{
  "modules": {
    "paths": ["./src/modules", "./packages/fh-modules/src"]
  }
}
```

### Method 2: NPM Package

```bash
npm install @lucid/fh-modules
```

## Required Configuration

FH modules require specific CMS collections to be configured. Add these to your `lucid.config.json`:

```json
{
  "collections": {
    "biomarkers": "biomarkers",
    "biomarkerCategories": "biomarker-categories",
    "testimonials": "testimonials",
    "packages": "packages",
    "panels": "panels",
    "ezraLocations": "ezra-scans-locations",
    "advisoryBoard": "medical-and-scientific-advisory-board",
    "wcfBiomarkers": "wcf-biomarkers",
    "videoTestimonials": "video-testimonials"
  }
}
```

## FH-Specific APIs

Some FH modules require additional API endpoints that are not included in the core framework:

- **Quest Locations API** - For lab location finder functionality
- **Ezra Locations API** - For Ezra imaging location submissions
- **Iterable API** - For email list subscriptions

These endpoints should be implemented separately or as part of a FH-specific API layer.

## Updating Submodule

To update to the latest FH modules:

```bash
cd packages/fh-modules
git pull origin main
cd ../..
git add packages/fh-modules
git commit -m "Update FH modules"
```
