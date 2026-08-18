# Siddhi Traders — Architecture

This document describes the architecture as actually implemented in this
codebase, after the post-audit cleanup pass recorded in `CHANGELOG.txt`.
For the file-by-file inventory see `PROJECT_STRUCTURE.txt`; for the import
graph see `FILE_DEPENDENCIES.txt`; for the Firestore document shapes see
`FIRESTORE_SCHEMA.txt`.

## 1. Overview

Two independent static front-ends share one Firebase project:

- **Customer website** — a plain multi-page site (`index.html`,
  `products.html`, `product.html`, `cart.html`, `checkout.html`,
  `about.html`, `contact.html`).
- **Admin dashboard** — a single-page, hash-routed app under `admin/`.

Both are native ES modules loaded via `<script type="module">` straight
from the browser (plus a handful of classic, non-module `<script>` files
that have no imports — see §11). There is no bundler, no build step, and
no npm dependency tree; the Firebase SDK is imported directly from
Google's CDN. Neither app imports anything from the other; the only file
they share is `js/firebase-config.js`.

## 2. Customer Website Architecture

```
Page (<script type="module">)
  -> js/repositories/*.js        (published/active-only, read-only)
    -> js/firestore-service.js   (the ONLY customer file that imports
                                   the Firebase SDK)
      -> js/firebase-config.js   (shared Firebase app instance)
```

Page-specific logic lives in one file per concern:

| File | Role |
|---|---|
| `js/app.js` | Global chrome: navbar, scroll-reveal, back-to-top. Classic script. |
| `js/space-bg.js` | Homepage-only animated star field. Classic script, index.html only. |
| `js/products.js` | Renders opt-in `data-product-source` sections on the homepage. |
| `js/search.js` | Full catalog search/filter UI + navbar quick-search overlay. |
| `js/cart.js` | localStorage cart, Add-to-Cart delegation, badge sync. |
| `js/product-detail.js` | `product.html` rendering: published-only visibility, related products. |
| `js/checkout.js` | `checkout.html` order summary + WhatsApp deep link. |
| `js/settings-sync.js` | Syncs phone/email/hours/social links into existing markup via selector matching (tel:/mailto:/aria-label) — no HTML structure required. |
| `js/ui.js` | `contact.html`-only form handling. No imports; classic script. |

## 3. Admin SPA Architecture

```
admin/index.html
  -> admin/js/app.js         auth check -> mount shell -> start router
       -> admin/js/router.js       hash router (#/dashboard, #/products, ...)
       -> admin/js/components/     sidebar, topbar shell
       -> admin/js/features/*/     one module per route
```

Each feature module exports `{ render(container), destroy() }`, the shape
`router.js` expects. `admin/login.html` is the only public page in
`admin/`; it loads `admin/js/auth.js` and, on success, redirects to
`admin/index.html`.

## 4. Firebase Architecture

One Firebase project, one app instance (`js/firebase-config.js`, shared by
both front-ends), three products in use:

- **Authentication** — email/password, admin-only. No customer accounts.
- **Firestore** — `products`, `categories`, `brands`, `settings`,
  `activity`, `stockHistory` collections (see `FIRESTORE_SCHEMA.txt`).
- **Storage** — product images, category icons, brand logos, store logo,
  each under its own path prefix (see `FIRESTORE_SCHEMA.txt` "Storage
  Paths"). Static site assets (`images/logo.png`, brand-strip PNGs,
  about-page photo) are plain files in `images/`, not Storage — Storage is
  only for content managed through the admin dashboard.

## 5. Repository Layer

The only layer, on either front-end, that feature/page modules are
allowed to call for data. Repositories never import the Firebase SDK
directly — they call a service.

- **Customer repositories** (`js/repositories/`): read-only,
  published/active-only, cached reads or a single multiplexed realtime
  listener shared across whatever's on the page.
- **Admin repositories** (`admin/js/repositories/`): full CRUD, soft
  delete (`deleted`/`deletedAt`/`deletedBy`, never a hard delete), bulk
  operations via Firestore batch writes where applicable.

## 6. Service Layer

The only files, on either front-end, that import the Firebase SDK
directly:

- `js/firestore-service.js` — customer, read-only wrapper.
- `admin/js/services/firestore-service.js` — admin, full CRUD + batch +
  realtime wrapper.
- `admin/js/services/storage-service.js` — client-side image compression
  (canvas, max 1200×1200, JPEG q0.8) + Storage upload/delete.
- `admin/js/services/auth-service.js` — thin wrapper exposing the signed-in
  admin's email, used to stamp `createdBy`/`updatedBy`/`deletedBy`.

## 7. Components (admin/js/components/)

Reusable, presentation-only UI with no Firebase calls and no business
logic: `sidebar`, `topbar`, `stat-card`, `data-table` (sort + paginate +
row-select), `filter-bar` (debounced search + dropdowns), `form-modal`
(+ unsaved-changes guard), `image-upload` (preview + progress), `modal`
(confirm/cancel), `toast`, `state-message` (skeleton/empty/error).

## 8. Feature Modules (admin/js/features/)

One folder per route: `dashboard`, `products`, `categories`, `brands`,
`settings`. Talk to repositories and components only — never to
`services/` or the Firebase SDK directly. Business logic (validation,
filtering, bulk-action orchestration, stat computation) lives here.

## 9. Authentication Flow

1. `admin/login.html` -> `admin/js/auth.js` ->
   `signInWithEmailAndPassword` (Firebase Auth), persisted via
   `browserLocalPersistence`.
2. On success, redirect to `admin/index.html`.
3. `admin/js/app.js` runs `onAuthStateChanged` on load; unauthenticated
   visitors are redirected back to `login.html`. This single check is the
   admin app's only auth gate (the SPA has one entry point, so a
   per-page guard script is unnecessary — see `CHANGELOG.txt` for why
   `auth-guard.js` was removed).

The customer site has no authentication; all customer-side Firestore
reads are public/read-only per Firestore security rules (not yet
authored — see `PROJECT_GUIDE.txt` "Deployment Steps").

## 10. Firestore Data Flow

**Read (either app):** UI/feature module → repository function →
service function (`subscribeToCollection` / `getAllDocs` / etc.) →
Firebase SDK → Firestore.

**Write (admin only — the customer site never writes to Firestore):**
Feature module collects + validates form data → repository
(`addProduct`/`updateProduct`/`softDeleteProduct`, etc.) → service
(`addDocument`/`updateDocument`, via `firestore-service.js`).

Every admin write that changes a product/category/brand/setting also
calls `logActivity()` (see §12) after the primary write succeeds;
activity logging failures never block the primary operation.

## 11. Storage / Image Flow

1. `admin/js/components/image-upload.js` handles the file picker + live
   preview + progress bar (presentation only, no Firebase calls).
2. On save, the feature module calls a per-entity wrapper
   (`uploadProductImage` / `uploadCategoryIcon` / `uploadBrandLogo` /
   `uploadStoreLogo`) in `admin/js/services/storage-service.js`.
3. `storage-service.js` compresses the image client-side, uploads to the
   matching Storage path, and returns `{ url, path }` — both are saved on
   the Firestore document (`imageUrl`/`imagePath` etc.) so the image can
   be safely deleted or replaced later via `deleteProductImageByPath()`.

Static site chrome (logo, brand-strip logos, about-page photo) is served
directly from `images/` and does not go through this pipeline — see §2.

## 12. Activity Logging

`admin/js/repositories/activity-repository.js` is the single place that
writes to the `activity` collection (append-only audit log). Every
feature module's create/update/delete calls `logActivity(type, message,
meta)` after a successful write. The Dashboard's Recent Activity panel is
the only reader, via `subscribeToRecentActivity()`.

## 13. Stock History

Separate from `activity/` — `admin/js/repositories/stock-history-
repository.js` writes one `stockHistory` entry per stock change
(`previousStock`, `newStock`, `change`, `reason`), denormalizing
`productName` at write time so entries remain meaningful even if the
product is later renamed or deleted. Currently write/query-only; there is
no dedicated UI for it yet.

## 14. Customer Data Flow (page load, end to end)

```
Page loads -> repository subscribes/reads (published/active-only, cached
or realtime) -> Firestore -> data renders into existing page markup
```

`settings-sync.js` runs the same pattern for store settings, but instead
of rendering new markup it mutates existing elements in place by
selector (`a[href^="tel:"]`, `a[href^="mailto:"]`,
`[aria-label="Business hours"]`, `a[aria-label*="WhatsApp" i]`, etc.),
which is why it can be added to a page without changing that page's HTML.

## 15. Admin Data Flow (end to end)

```
admin/index.html loads -> app.js confirms auth -> router mounts the
current route's feature module -> feature module renders using
repository data (subscribed or fetched) -> user action (add/edit/delete)
-> feature module validates -> repository write -> service ->
Firestore/Storage -> activity log entry (+ stock history entry, for
product stock changes)
```

## 16. Routing

Admin only. `admin/js/router.js` is a minimal hash router
(`#/dashboard`, `#/products`, `#/categories`, `#/brands`, `#/settings`),
driven by `ROUTES`/`DEFAULT_ROUTE` in `admin/js/constants.js`. The
customer site has no client-side router — each page is a separate static
HTML file.

## 17. Folder Responsibilities

| Path | Responsibility |
|---|---|
| `/` (root) | Customer HTML pages |
| `/css/`, `/js/` | Customer-site styles and scripts |
| `/js/repositories/` | Customer-side data access — the only place customer scripts read Firestore data from |
| `/images/` | Static site assets referenced directly by markup (not admin-managed content) |
| `/admin/` | The entire admin application |
| `/admin/js/services/` | The only admin files that import the Firebase SDK |
| `/admin/js/repositories/` | Admin CRUD/soft-delete/bulk data access |
| `/admin/js/components/` | Reusable presentation-only UI |
| `/admin/js/features/` | One folder per admin page/route |
| `/admin/js/utils/` | Small, dependency-free helpers (formatting, validation, debounce, SKU generation, CSV export) |

## 18. Security Architecture

- Admin write access is gated entirely by Firebase Authentication
  (email/password); there is no separate roles/permissions layer — any
  authenticated user is a full admin.
- Firestore security rules and `firebase.json` have **not** been written
  yet (see `PROJECT_GUIDE.txt` "Deployment Steps"). Until they exist, this
  project's actual data-access boundary is enforced only by which code
  paths the two front-ends happen to call, not by server-side rules —
  this is a real gap to close before production use.
- No customer PII is stored in Firestore; checkout is handled entirely
  via a WhatsApp deep link (`checkout.js`), not a server-side order
  pipeline.

## 19. Deployment Architecture

No build step. The project deploys as a static file tree (customer site
+ `admin/` together, or split across two static hosts if preferred) in
front of one Firebase project (Firestore + Storage + Authentication).
Firebase Hosting is the natural fit given the existing SDK usage, but
nothing in the code assumes it specifically. See `PROJECT_GUIDE.txt` for
the outstanding deployment steps (Firestore rules, `firebase.json`) that
have not yet been created.
