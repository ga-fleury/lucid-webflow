# Plan: Transform Lucid into Standalone Bundling/Code-Injection Framework

## Decisions Confirmed

| Decision | Choice | Rationale |
|----------|--------|-----------|
| FH Modules | **Separate git repository** | Two repos: `lucid-framework` + `lucid-fh-modules`. Clean separation. |
| Storage | **Keep both as options** | Flexibility for different deployment scenarios |
| FH APIs | **Delete entirely** | Clean slate, no dead code |
| CMS Config | **JSON config file** | Clean, structured, IDE-friendly |

---

## Repository Architecture

### Repo 1: `lucid-framework` (This repo - Core)
```
github.com/your-org/lucid-framework
├── src/
│   ├── lib/                    # Core libraries (config, storage, auth)
│   ├── modules/                # 41 generic reusable modules only
│   └── pages/                  # Admin, API endpoints
├── public/
│   ├── lucid-core.js           # Framework core (cleaned)
│   └── lucid-loader.js         # Dev loader (cleaned)
├── docs/
└── lucid.config.json
```

### Repo 2: `lucid-fh-modules` (NEW - FH-specific)
```
github.com/your-org/lucid-fh-modules
├── src/
│   ├── labLocations.ts
│   ├── memberStories.ts
│   ├── bioCardAccordion.ts
│   └── ... (15 FH modules)
├── package.json                # peerDependency: lucid-framework
└── README.md
```

### User Consumption Patterns

**New users (want clean framework):**
```bash
git clone https://github.com/your-org/lucid-framework.git
npm install && npm run setup
# Done - no FH code
```

**FH production (need FH modules):**
```bash
git clone https://github.com/your-org/lucid-framework.git
git submodule add https://github.com/your-org/lucid-fh-modules.git packages/fh-modules
# lucid.config.json: modules.paths = ["./src/modules", "./packages/fh-modules/src"]
```

---

## Implementation Plan

### Phase 1: Configuration System (3-4 hours)

**1.1 Create `lucid.config.json` schema**

```json
{
  "$schema": "./lucid.schema.json",
  "framework": {
    "basePath": "/lucid",
    "version": "2.0.0",
    "debug": false
  },
  "storage": {
    "provider": "r2",
    "r2": {
      "bucketName": "lucid-scripts",
      "publicUrl": "https://your-r2-domain.com"
    },
    "vercelBlob": {
      "token": "${VERCEL_BLOB_RW_TOKEN}",
      "basePath": "lucid/scripts"
    }
  },
  "domains": {
    "production": ["example.com", "www.example.com"],
    "staging": ["staging.example.webflow.io"]
  },
  "collections": {
    "testimonials": "testimonials",
    "blogPosts": "blog-posts",
    "blogCategories": "blog-article-categories"
  }
}
```

**1.2 Create `src/lib/config.ts`**

```typescript
import type { LucidConfig } from './types/config-types';

let config: LucidConfig | null = null;

export function loadConfig(): LucidConfig {
  if (config) return config;

  // Load from lucid.config.json or environment
  const basePath = import.meta.env.LUCID_BASE_PATH || '/lucid';
  const storageProvider = import.meta.env.LUCID_STORAGE_PROVIDER || 'r2';

  config = {
    basePath,
    apiBasePath: `${basePath}/api`,
    storage: {
      provider: storageProvider as 'r2' | 'vercel-blob',
      // ... rest from config file
    }
  };

  return config;
}

export function getCollection(key: string): string {
  return config?.collections?.[key] || key;
}
```

**1.3 Create JSON schema for IDE support**
- `lucid.schema.json` with full type definitions
- Enables autocomplete in VS Code

**Files to create:**
- `lucid.config.json` (template)
- `lucid.schema.json` (validation)
- `src/lib/config.ts` (runtime loader)
- `src/lib/types/config-types.ts` (TypeScript types)

---

### Phase 2: Storage Abstraction (4-5 hours)

**2.1 Create unified storage interface**

```typescript
// src/lib/storage/storage-interface.ts
export interface StorageProvider {
  upload(key: string, content: string, metadata?: Record<string, string>): Promise<StorageResult>;
  download(key: string): Promise<string | null>;
  delete(key: string): Promise<void>;
  list(prefix?: string): Promise<StorageObject[]>;
  getPublicUrl(key: string): string;
}
```

**2.2 Implement providers**

```
src/lib/storage/
├── storage-interface.ts    # Interface definition
├── r2-provider.ts          # R2 implementation (refactor from r2-bundle-uploader.ts)
├── vercel-blob-provider.ts # Vercel implementation (refactor from vercel-blob.ts)
└── index.ts                # Factory: getStorageProvider(config)
```

**2.3 Refactor deployment endpoints**

Update `deploy.ts` and `deploy-blob.ts`:
```typescript
// Before
import { uploadTextFileToBlob } from '../../../lib/vercel-blob';

// After
import { getStorageProvider } from '../../../lib/storage';
const storage = getStorageProvider(config);
await storage.upload(key, content);
```

**Files to modify:**
- `src/lib/vercel-blob.ts` → `src/lib/storage/vercel-blob-provider.ts`
- `src/lib/r2-bundle-uploader.ts` → `src/lib/storage/r2-provider.ts`
- `src/pages/api/admin/bundles/deploy.ts` (use abstraction)
- `src/pages/api/admin/bundles/deploy-blob.ts` (merge into deploy.ts or delete)

---

### Phase 3: Core JS Abstraction (4-5 hours)

**3.1 Update `public/lucid-core.js`**

Replace hardcoded values:
```javascript
// REMOVE these hardcoded values:
LUCID_ENV_DOMAINS = {
  production: ["functionhealth.com", "www.functionhealth.com"],  // ❌
  stage: ["lucid-function.webflow.io", ...],                     // ❌
}
LUCID_ENVIRONMENTS = {
  production: { manifestUrl: "https://pm3i9nzo0jeqag2m..." }     // ❌
}

// REPLACE with config-driven:
const config = window.LucidConfig || {};
LUCID_ENV_DOMAINS = config.domains || {
  production: [window.location.hostname],
  stage: [],
  local: ["localhost", "127.0.0.1"]
};
LUCID_ENVIRONMENTS = {
  production: {
    manifestUrl: config.manifestUrl || null,
    bundleBaseUrl: config.bundleBaseUrl || null
  }
};
```

**3.2 Update `public/lucid-loader.js`**

Remove Function Health code (~150 lines):
```javascript
// DELETE: Join button redirect system (lines ~260-400)
PROMO_DEFAULT_URL_TEMPLATE = "https://my.functionhealth.com/signup?code={{code}}..."  // ❌
// All is-join-btn, ACCESS_CODE, join-override logic                                   // ❌

// KEEP: Dev server detection (parameterize port)
DEV_ENDPOINTS = [
  () => getUrlParameter("ngrok_url") || getUrlParameter("dev_url"),
  () => window.LUCID_DEV_URL,
  () => localStorage.getItem("lucid_dev_url"),
  () => `${protocol}//localhost:${config.devPort || 3000}`  // Configurable
];
```

**Files to modify:**
- `public/lucid-core.js` (remove hardcoded domains, CDN URLs)
- `public/lucid-loader.js` (remove join redirect, parameterize dev server)

---

### Phase 4: Create Separate FH Modules Repository (3-4 hours)

**4.1 Create new repository: `lucid-fh-modules`**

```bash
# Create new repo (separate from lucid-framework)
mkdir lucid-fh-modules && cd lucid-fh-modules
git init
```

**4.2 Repository structure**

```
lucid-fh-modules/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts                # Exports all modules
│   ├── labLocations.ts
│   ├── ezraLocationForm.ts
│   ├── ezraSidebar.ts
│   ├── memberStories.ts
│   ├── scientistsCarousel.ts
│   ├── bioCardAccordion.ts
│   ├── biomarkerCategory.ts
│   ├── biomarkerSidebar.ts
│   ├── whatWeTest.ts
│   ├── whatsTested.ts
│   ├── outcomes.ts
│   ├── packageBar.ts
│   ├── searchModal.ts
│   ├── scansPopup.ts
│   └── blogGetCategory.ts
├── README.md
└── .gitignore
```

**4.3 package.json for FH modules**

```json
{
  "name": "@lucid/fh-modules",
  "version": "1.0.0",
  "description": "Function Health specific modules for Lucid Framework",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "peerDependencies": {
    "lucid-framework": "^2.0.0"
  },
  "scripts": {
    "build": "tsc",
    "compile": "node ../lucid-framework/scripts/compile-modules.js"
  }
}
```

**4.4 Update modules to use config-based paths**

```typescript
// Before (hardcoded paths)
const response = await fetch('/lucid/api/CMS/collection/testimonials');

// After (config-driven)
const config = window.LucidConfig || {};
const basePath = config.apiBasePath || '/lucid/api';
const collectionName = config.collections?.testimonials || 'testimonials';
const response = await fetch(`${basePath}/CMS/collection/${collectionName}`);
```

**4.5 Delete from lucid-framework**

Remove these 15 modules from `src/modules/`:
- `labLocations.ts`, `ezraLocationForm.ts`, `ezraSidebar.ts`
- `memberStories.ts`, `scientistsCarousel.ts`
- `bioCardAccordion.ts`, `biomarkerCategory.ts`, `biomarkerSidebar.ts`
- `whatWeTest.ts`, `whatsTested.ts`, `outcomes.ts`, `packageBar.ts`
- `searchModal.ts`, `scansPopup.ts`, `blogGetCategory.ts`

**4.6 Document submodule integration for FH**

In `lucid-framework/docs/fh-integration.md`:
```markdown
## Adding FH Modules

For Function Health production deployment:

```bash
cd your-lucid-project
git submodule add https://github.com/your-org/lucid-fh-modules.git packages/fh-modules
```

Then update `lucid.config.json`:
```json
{
  "modules": {
    "paths": ["./src/modules", "./packages/fh-modules/src"]
  }
}
```
```

---

### Phase 5: Delete FH-Specific APIs (1-2 hours)

**Files to DELETE:**
- `src/pages/api/quest-locations.ts`
- `src/pages/api/CMS/ezra-locations.ts`
- `src/pages/api/iterable/email-to-list.ts`
- `src/pages/api/iterable/` (entire directory if empty)

**Files to MODIFY:**
- `src/pages/api/CMS/collection.ts` - Remove hardcoded `ALLOWED_COLLECTIONS` whitelist

```typescript
// Before
const ALLOWED_COLLECTIONS = [
  'testimonials', 'biomarkers', 'biomarker-categories', ...
];

// After
// Use config-based whitelist or remove restriction entirely
const config = getConfig();
const allowedCollections = config.collections
  ? Object.values(config.collections)
  : null; // null = allow all
```

---

### Phase 6: Path Abstraction (2-3 hours)

**6.1 Update `astro.config.js`**

```javascript
// Before
export default defineConfig({
  base: '/lucid',
  assetsPrefix: '/lucid',
});

// After
const basePath = process.env.LUCID_BASE_PATH || '/lucid';
export default defineConfig({
  base: basePath,
  assetsPrefix: basePath,
});
```

**6.2 Update auth redirects**

`src/lib/auth-simple.ts`:
```typescript
// Before
const redirectUri = `${baseUrl}/lucid/auth/callback`;

// After
const config = getConfig();
const redirectUri = `${baseUrl}${config.basePath}/auth/callback`;
```

**6.3 Update middleware routes**

`src/middleware.ts` and `src/lib/auth-middleware.ts`:
```typescript
// Before
if (pathname.startsWith('/api/admin')) { ... }

// After
const config = getConfig();
if (pathname.startsWith(`${config.basePath}/api/admin`)) { ... }
```

**Files to modify:**
- `astro.config.js`
- `src/lib/auth-simple.ts`
- `src/middleware.ts`
- `src/lib/auth-middleware.ts`
- `webflow.json` (add LUCID_BASE_PATH)

---

### Phase 7: Documentation & Setup (4-5 hours)

**7.1 README.md rewrite**

Structure:
1. What is Lucid Framework?
2. Quick Start (5 minutes)
3. Configuration Guide
4. Creating Modules
5. Storage Setup (R2 vs Vercel Blob)
6. Deployment
7. Troubleshooting

**7.2 Setup wizard (`scripts/setup.js`)**

```javascript
const prompts = require('prompts');

async function setup() {
  const responses = await prompts([
    { type: 'text', name: 'clientId', message: 'Webflow OAuth Client ID:' },
    { type: 'password', name: 'clientSecret', message: 'Webflow OAuth Client Secret:' },
    { type: 'select', name: 'storage', message: 'Storage provider:',
      choices: [
        { title: 'Cloudflare R2 (Recommended)', value: 'r2' },
        { title: 'Vercel Blob', value: 'vercel-blob' }
      ]
    },
    // Conditional R2 or Vercel prompts...
  ]);

  // Generate lucid.config.json
  // Generate .env file
  // Validate credentials
}
```

**7.3 Template files**

- `lucid.config.example.json`
- `.env.example`
- `.github/CONTRIBUTING.md`
- `LICENSE` (MIT)

**Files to create:**
- `README.md` (rewrite)
- `scripts/setup.js`
- `lucid.config.example.json`
- `.env.example`
- `docs/getting-started.md`
- `docs/configuration.md`
- `docs/creating-modules.md`
- `docs/storage-setup.md`
- `LICENSE`

---

### Phase 8: Testing & Validation (3-4 hours)

**8.1 Fresh clone test checklist**

```bash
git clone https://github.com/your-org/lucid-framework.git
cd lucid-framework
npm install
npm run setup              # Interactive wizard
# Verify lucid.config.json created
# Verify .env created
npm run dev                # Local development
npm run build              # Production build
# Deploy to Webflow Cloud
# Access /lucid/admin
# Complete OAuth flow
# Scan and bundle a test page
# Verify storage upload works (R2 or Blob)
```

**8.2 Validation criteria**

- [ ] Clone and npm install completes without errors
- [ ] Setup wizard creates valid config files
- [ ] OAuth authentication works
- [ ] Admin interface loads correctly
- [ ] Module scanning works on test page
- [ ] Bundle creation and injection works
- [ ] Both storage providers work (R2 and Vercel Blob)
- [ ] No `functionhealth` references in deployed code
- [ ] No `pm3i9nzo0jeqag2m` Vercel Blob URLs remain
- [ ] Documentation is accurate and complete

---

## Summary: Files to Change

### IN `lucid-framework` REPO

#### CREATE (New Files)
| File | Purpose |
|------|---------|
| `lucid.config.json` | User configuration template |
| `lucid.schema.json` | JSON schema for IDE support |
| `src/lib/config.ts` | Configuration loader |
| `src/lib/types/config-types.ts` | TypeScript types |
| `src/lib/storage/storage-interface.ts` | Storage abstraction |
| `src/lib/storage/r2-provider.ts` | R2 implementation |
| `src/lib/storage/vercel-blob-provider.ts` | Vercel implementation |
| `src/lib/storage/index.ts` | Provider factory |
| `scripts/setup.js` | Interactive setup wizard |
| `docs/*.md` | Documentation files |
| `docs/fh-integration.md` | How to add FH modules |
| `LICENSE` | MIT license |

#### MODIFY (Existing Files)
| File | Changes |
|------|---------|
| `public/lucid-core.js` | Remove hardcoded domains, use config |
| `public/lucid-loader.js` | Remove join redirect, parameterize dev |
| `astro.config.js` | Dynamic base path |
| `src/lib/auth-simple.ts` | Config-based redirects |
| `src/middleware.ts` | Config-based route matching |
| `src/pages/api/admin/bundles/deploy.ts` | Use storage abstraction |
| `src/pages/api/CMS/collection.ts` | Remove hardcoded whitelist |
| `webflow.json` | Add new env vars |
| `README.md` | Complete rewrite |
| `CLAUDE.md` | Update for generic framework |

#### DELETE (Remove Files)
| File | Reason |
|------|--------|
| `src/pages/api/quest-locations.ts` | FH-specific |
| `src/pages/api/CMS/ezra-locations.ts` | FH-specific |
| `src/pages/api/iterable/` | FH-specific |
| 15 FH modules in `src/modules/` | Moved to separate repo |

#### MOVE/REFACTOR (Relocate Files)
| From | To |
|------|-----|
| `src/lib/vercel-blob.ts` | `src/lib/storage/vercel-blob-provider.ts` |
| `src/lib/r2-bundle-uploader.ts` | `src/lib/storage/r2-provider.ts` |

---

### NEW `lucid-fh-modules` REPO

#### CREATE (Entire New Repository)
| File | Purpose |
|------|---------|
| `package.json` | Package config with peerDependency |
| `tsconfig.json` | TypeScript config |
| `src/index.ts` | Export all modules |
| `src/labLocations.ts` | Lab location search |
| `src/ezraLocationForm.ts` | Ezra form |
| `src/ezraSidebar.ts` | Ezra sidebar |
| `src/memberStories.ts` | Testimonials |
| `src/scientistsCarousel.ts` | Advisory board |
| `src/bioCardAccordion.ts` | Biomarker cards |
| `src/biomarkerCategory.ts` | Biomarker categories |
| `src/biomarkerSidebar.ts` | Biomarker sidebar |
| `src/whatWeTest.ts` | Test offerings |
| `src/whatsTested.ts` | Tested items |
| `src/outcomes.ts` | Outcomes display |
| `src/packageBar.ts` | Package info |
| `src/searchModal.ts` | Search modal |
| `src/scansPopup.ts` | Scans popup |
| `src/blogGetCategory.ts` | Blog categories |
| `README.md` | Usage documentation |

---

## Effort Estimate

| Phase | Hours | Dependencies |
|-------|-------|--------------|
| Phase 1: Config System | 3-4 | None |
| Phase 2: Storage Abstraction | 4-5 | Phase 1 |
| Phase 3: Core JS | 4-5 | Phase 1 |
| Phase 4: FH Modules Repo | 4-5 | Phase 1 (includes new repo setup, module refactoring) |
| Phase 5: Delete FH APIs | 1-2 | None |
| Phase 6: Path Abstraction | 2-3 | Phase 1 |
| Phase 7: Documentation | 4-5 | All phases |
| Phase 8: Testing | 3-4 | All phases |

**Total: 26-34 hours** (across both repos)

---

## Execution Order

1. **Phase 1** → Config system (foundation for everything)
2. **Phase 5** → Delete FH APIs (quick win, reduces noise)
3. **Phase 4** → Create `lucid-fh-modules` repo, move modules, refactor paths
4. **Phase 2** → Storage abstraction (enables Phase 3)
5. **Phase 3** → Core JS abstraction (depends on config)
6. **Phase 6** → Path abstraction (uses config)
7. **Phase 7** → Documentation (needs final code for both repos)
8. **Phase 8** → Testing (validate both repos independently + together)
