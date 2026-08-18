/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — constants.js
 * Centralized, non-Firebase constants shared across every feature module,
 * component, and service. Firestore collection names live alongside the
 * Firebase init in ../../js/aws-config.js (COLLECTIONS) — imported
 * from there, not redefined here, so there is exactly one source of truth
 * for each concern.
 * ==========================================================================
 */

/** Hash-router route names. Also used as Firestore-independent view keys. */
export const ROUTES = Object.freeze({
  dashboard: 'dashboard',
  products: 'products',
  categories: 'categories',
  brands: 'brands',
  settings: 'settings',
});

export const DEFAULT_ROUTE = ROUTES.dashboard;

/** Sidebar navigation — single source for both the sidebar component and the router map in app.js. */
export const NAV_ITEMS = Object.freeze([
  { route: ROUTES.dashboard, label: 'Dashboard', icon: 'bi-grid-1x2-fill' },
  { route: ROUTES.products, label: 'Products', icon: 'bi-box-seam-fill' },
  { route: ROUTES.categories, label: 'Categories', icon: 'bi-tags-fill' },
  { route: ROUTES.brands, label: 'Brands', icon: 'bi-award-fill' },
  { route: ROUTES.settings, label: 'Settings', icon: 'bi-gear-fill' },
]);

/** Firebase Storage folder paths. */
export const STORAGE_PATHS = Object.freeze({
  productImages: 'product-images',
  categoryIcons: 'category-icons',
  brandLogos: 'brand-logos',
  storeAssets: 'store-assets',
});

/** Business rules shared by dashboard stats + product list badges. */
export const STOCK_THRESHOLDS = Object.freeze({
  low: 10, // stock <= this (and > 0) is shown as "Low Stock"
});

/** Recent Activity entry types — used when logging and when rendering icons. */
export const ACTIVITY_TYPES = Object.freeze({
  productAdded: 'product_added',
  productUpdated: 'product_updated',
  productDeleted: 'product_deleted',
  stockUpdated: 'stock_updated',
  imageChanged: 'image_changed',
  priceChanged: 'price_changed',
  categoryAdded: 'category_added',
  categoryUpdated: 'category_updated',
  categoryDeleted: 'category_deleted',
  brandAdded: 'brand_added',
  brandUpdated: 'brand_updated',
  brandDeleted: 'brand_deleted',
  settingsUpdated: 'settings_updated',
});

/** Icon + color pairing per activity type, for the Recent Activity feed. */
export const ACTIVITY_DISPLAY = Object.freeze({
  [ACTIVITY_TYPES.productAdded]: { icon: 'bi-plus-circle-fill', color: 'success' },
  [ACTIVITY_TYPES.productUpdated]: { icon: 'bi-pencil-fill', color: 'info' },
  [ACTIVITY_TYPES.productDeleted]: { icon: 'bi-trash-fill', color: 'danger' },
  [ACTIVITY_TYPES.stockUpdated]: { icon: 'bi-boxes', color: 'warning' },
  [ACTIVITY_TYPES.imageChanged]: { icon: 'bi-image-fill', color: 'info' },
  [ACTIVITY_TYPES.priceChanged]: { icon: 'bi-tag-fill', color: 'accent' },
  [ACTIVITY_TYPES.categoryAdded]: { icon: 'bi-plus-circle-fill', color: 'success' },
  [ACTIVITY_TYPES.categoryUpdated]: { icon: 'bi-pencil-fill', color: 'info' },
  [ACTIVITY_TYPES.categoryDeleted]: { icon: 'bi-trash-fill', color: 'danger' },
  [ACTIVITY_TYPES.brandAdded]: { icon: 'bi-plus-circle-fill', color: 'success' },
  [ACTIVITY_TYPES.brandUpdated]: { icon: 'bi-pencil-fill', color: 'info' },
  [ACTIVITY_TYPES.brandDeleted]: { icon: 'bi-trash-fill', color: 'danger' },
  [ACTIVITY_TYPES.settingsUpdated]: { icon: 'bi-gear-fill', color: 'warning' },
});

/** Product lifecycle status — independent of soft-delete (`deleted` flag). */
export const PRODUCT_STATUS = Object.freeze({
  draft: 'draft',
  published: 'published',
  hidden: 'hidden',
  archived: 'archived',
});

/** Label + badge class per status, for the products table and form. */
export const STATUS_DISPLAY = Object.freeze({
  [PRODUCT_STATUS.draft]: { label: 'Draft', badgeClass: 'badge-status-draft' },
  [PRODUCT_STATUS.published]: { label: 'Published', badgeClass: 'badge-status-published' },
  [PRODUCT_STATUS.hidden]: { label: 'Hidden', badgeClass: 'badge-status-hidden' },
  [PRODUCT_STATUS.archived]: { label: 'Archived', badgeClass: 'badge-status-archived' },
});

/** Stock-level filter option values, used by the products filter bar. */
export const STOCK_LEVEL_FILTERS = Object.freeze({
  inStock: 'in-stock',
  lowStock: 'low-stock',
  outOfStock: 'out-of-stock',
});

/** Bulk action identifiers for the products table's bulk-actions bar. */
export const BULK_ACTIONS = Object.freeze({
  publish: 'publish',
  hide: 'hide',
  archive: 'archive',
  feature: 'feature',
  unfeature: 'unfeature',
  delete: 'delete',
  export: 'export',
});

/** Reasons recorded on a stock-history entry. */
export const STOCK_HISTORY_REASONS = Object.freeze({
  productCreated: 'product_created',
  manualEdit: 'manual_edit',
  bulkAction: 'bulk_action',
});

/** Debounce delay for the products table's global search input. */
export const SEARCH_DEBOUNCE_MS = 300;

/** How many recent activity entries to show on the dashboard by default. */
export const RECENT_ACTIVITY_LIMIT = 8;

/** Pagination default for list views (products/categories/brands tables). */
export const DEFAULT_PAGE_SIZE = 10;
