/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/products/products.js
 * Products list view — the router mounts this at #/products. Business
 * logic only: filtering/search predicate, bulk-action orchestration,
 * CSV export shaping. All rendering goes through DataTable/FilterBar;
 * all data access goes through products/categories/brands/activity
 * repositories; no Firebase SDK usage here.
 * ==========================================================================
 */

import { setPageTitle } from '../../components/topbar.js';
import { DataTable } from '../../components/data-table.js';
import { FilterBar } from '../../components/filter-bar.js';
import { renderTableSkeleton, renderErrorState } from '../../components/state-message.js';
import { confirmDialog } from '../../components/modal.js';
import { showToast } from '../../components/toast.js';
import {
  PRODUCT_STATUS, STATUS_DISPLAY, STOCK_THRESHOLDS, STOCK_LEVEL_FILTERS,
  BULK_ACTIONS, ACTIVITY_TYPES,
} from '../../constants.js';
import { formatCurrency, formatDate } from '../../utils/format.js';
import { downloadCsv } from '../../utils/csv-export.js';
import {
  subscribeToProducts, softDeleteProduct, bulkUpdateProducts, bulkSoftDeleteProducts,
} from '../../repositories/products-repository.js';
import { subscribeToCategories, getAllCategories } from '../../repositories/categories-repository.js';
import { subscribeToBrands, getAllBrands } from '../../repositories/brands-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { deleteProductImageByPath } from '../../services/storage-service.js';
import { openProductForm } from './product-form.js';

const EXPORT_COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'sku', label: 'SKU' },
  { key: 'brand', label: 'Brand' },
  { key: 'category', label: 'Category' },
  { key: 'price', label: 'Price' },
  { key: 'discountPrice', label: 'Discount Price' },
  { key: 'stock', label: 'Stock' },
  { key: 'status', label: 'Status' },
];

let unsubscribeFns = [];
let dataTable = null;
let filterBar = null;
let containerRef = null;
let containerClickHandler = null;

let allProducts = [];
let categoriesCache = [];
let brandsCache = [];
let currentFilterState = { search: '', category: '', brand: '', status: '', featured: '', bestSeller: '', stockLevel: '' };

/* ==========================================================================
   BUSINESS LOGIC
   ========================================================================== */

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function computeFilteredProducts() {
  const { search, category, brand, status, featured, bestSeller, stockLevel } = currentFilterState;
  const q = search.trim().toLowerCase();

  return allProducts.filter((p) => {
    if (category && p.category !== category) return false;
    if (brand && p.brand !== brand) return false;
    if (status && p.status !== status) return false;
    if (featured === 'yes' && !p.featured) return false;
    if (featured === 'no' && p.featured) return false;
    if (bestSeller === 'yes' && !p.bestSeller) return false;
    if (bestSeller === 'no' && p.bestSeller) return false;

    if (stockLevel) {
      const stock = Number(p.stock) || 0;
      if (stockLevel === STOCK_LEVEL_FILTERS.outOfStock && stock !== 0) return false;
      if (stockLevel === STOCK_LEVEL_FILTERS.lowStock && !(stock > 0 && stock <= STOCK_THRESHOLDS.low)) return false;
      if (stockLevel === STOCK_LEVEL_FILTERS.inStock && !(stock > STOCK_THRESHOLDS.low)) return false;
    }

    if (q) {
      const haystack = [p.name, p.sku, p.brand, p.category, p.description].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

function applyFiltersAndRender() {
  if (!dataTable) return;
  dataTable.emptyMessage = allProducts.length === 0
    ? 'No products yet — click "Add Product" to create your first one.'
    : 'No products match your filters.';
  dataTable.setRows(computeFilteredProducts());
}

async function handleBulkAction(action, rows) {
  if (!rows.length) return;
  const ids = rows.map((r) => r.id);
  const adminEmail = getCurrentAdminEmail();

  if (action === BULK_ACTIONS.export) {
    downloadCsv(rows, EXPORT_COLUMNS, `products-export-${Date.now()}.csv`);
    return;
  }

  if (action === BULK_ACTIONS.delete) {
    const confirmed = await confirmDialog({
      title: 'Delete selected products?',
      message: `This removes ${rows.length} product(s) from the storefront. This can't be undone from here.`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;

    await bulkSoftDeleteProducts(ids, adminEmail);
    rows.forEach((r) => { if (r.imagePath) deleteProductImageByPath(r.imagePath); });
    await logActivity(ACTIVITY_TYPES.productDeleted, `Deleted ${rows.length} product(s) in bulk`, { ids });
    showToast(`${rows.length} product(s) deleted.`, 'success');
    dataTable.clearSelection();
    return;
  }

  const statusMap = {
    [BULK_ACTIONS.publish]: PRODUCT_STATUS.published,
    [BULK_ACTIONS.hide]: PRODUCT_STATUS.hidden,
    [BULK_ACTIONS.archive]: PRODUCT_STATUS.archived,
  };

  if (statusMap[action]) {
    await bulkUpdateProducts(ids, { status: statusMap[action] }, adminEmail);
    await logActivity(ACTIVITY_TYPES.productUpdated, `Marked ${rows.length} product(s) as ${STATUS_DISPLAY[statusMap[action]].label}`, { ids });
    showToast(`${rows.length} product(s) updated.`, 'success');
    dataTable.clearSelection();
    return;
  }

  if (action === BULK_ACTIONS.feature || action === BULK_ACTIONS.unfeature) {
    const featured = action === BULK_ACTIONS.feature;
    await bulkUpdateProducts(ids, { featured }, adminEmail);
    await logActivity(ACTIVITY_TYPES.productUpdated, `${featured ? 'Marked' : 'Removed'} featured flag on ${rows.length} product(s)`, { ids });
    showToast(`${rows.length} product(s) updated.`, 'success');
    dataTable.clearSelection();
  }
}

async function handleDeleteSingle(row) {
  const confirmed = await confirmDialog({
    title: 'Delete this product?',
    message: `Delete "${row.name}"? This removes it from the storefront.`,
    confirmLabel: 'Delete',
  });
  if (!confirmed) return;

  const adminEmail = getCurrentAdminEmail();
  await softDeleteProduct(row.id, adminEmail);
  if (row.imagePath) deleteProductImageByPath(row.imagePath);
  await logActivity(ACTIVITY_TYPES.productDeleted, `Deleted "${row.name}"`, { productId: row.id });
  showToast('Product deleted.', 'success');
}

function handleEdit(row) {
  openProductForm({ product: row, categories: categoriesCache, brands: brandsCache, onSaved: () => {} });
}

/* ==========================================================================
   RENDERING
   ========================================================================== */

function priceCellHtml(p) {
  const hasDiscount = Number(p.discountPrice) > 0 && Number(p.discountPrice) < Number(p.price);
  const display = hasDiscount ? p.discountPrice : p.price;
  return hasDiscount
    ? `${formatCurrency(display)} <span class="small text-decoration-line-through" style="color: var(--admin-text-muted);">${formatCurrency(p.price)}</span>`
    : formatCurrency(display);
}

function stockCellHtml(p) {
  const stock = Number(p.stock) || 0;
  let badgeClass = 'badge-in-stock';
  if (stock === 0) badgeClass = 'badge-out-of-stock';
  else if (stock <= STOCK_THRESHOLDS.low) badgeClass = 'badge-low-stock';
  return `<span class="badge ${badgeClass}">${stock} in stock</span>`;
}

function statusBadgeHtml(status) {
  const display = STATUS_DISPLAY[status] || STATUS_DISPLAY[PRODUCT_STATUS.draft];
  return `<span class="badge ${display.badgeClass}">${display.label}</span>`;
}

function flagsHtml(p) {
  const flags = [];
  if (p.featured) flags.push('<span class="badge badge-featured">Featured</span>');
  if (p.bestSeller) flags.push('<span class="badge badge-bestseller">Best Seller</span>');
  return flags.join(' ') || '<span class="small" style="color: var(--admin-text-muted);">—</span>';
}

const PRODUCT_COLUMNS = [
  { key: 'imageUrl', label: '', render: (p) => `<img src="${escapeHtml(p.imageUrl || p.image || '../images/logo.png')}" loading="lazy" class="admin-table-thumb" alt="">` },
  { key: 'name', label: 'Product', sortable: true, render: (p) => `<div>${escapeHtml(p.name)}</div><div class="small" style="color: var(--admin-text-muted);">${escapeHtml(p.sku || '')}</div>` },
  { key: 'brand', label: 'Brand', sortable: true, render: (p) => escapeHtml(p.brand) },
  { key: 'category', label: 'Category', sortable: true, render: (p) => escapeHtml(p.category) },
  { key: 'price', label: 'Price', sortable: true, render: priceCellHtml },
  { key: 'stock', label: 'Stock', sortable: true, render: stockCellHtml },
  { key: 'status', label: 'Status', sortable: true, render: (p) => statusBadgeHtml(p.status) },
  { key: 'flags', label: 'Flags', render: flagsHtml },
  { key: 'createdAt', label: 'Added', sortable: true, render: (p) => formatDate(p.createdAt) },
];

function renderBulkBar(selectedRows) {
  const mount = document.getElementById('products-bulk-bar');
  if (!mount) return;

  if (!selectedRows.length) {
    mount.innerHTML = '';
    return;
  }

  mount.innerHTML = `
    <div class="bulk-actions-bar">
      <span class="fw-semibold">${selectedRows.length} selected</span>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.publish}"><i class="bi bi-eye me-1"></i>Publish</button>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.hide}"><i class="bi bi-eye-slash me-1"></i>Hide</button>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.archive}"><i class="bi bi-archive me-1"></i>Archive</button>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.feature}"><i class="bi bi-star-fill me-1"></i>Mark Featured</button>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.unfeature}"><i class="bi bi-star me-1"></i>Remove Featured</button>
      <button type="button" class="btn btn-sm btn-outline-light" data-bulk="${BULK_ACTIONS.export}"><i class="bi bi-download me-1"></i>Export</button>
      <button type="button" class="btn btn-sm btn-outline-danger ms-auto" data-bulk="${BULK_ACTIONS.delete}"><i class="bi bi-trash me-1"></i>Delete</button>
    </div>`;
}

function buildSkeleton() {
  return `
    <div class="d-flex justify-content-end mb-3">
      <button type="button" class="btn admin-btn-primary" id="add-product-btn">
        <i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Add Product
      </button>
    </div>
    <div id="products-filter-bar"></div>
    <div id="products-bulk-bar"></div>
    <div class="glass-card p-3">
      <div id="products-table-mount">${renderTableSkeleton({ rows: 6 })}</div>
    </div>`;
}

function mountFilterBar(container) {
  const mount = container.querySelector('#products-filter-bar');
  filterBar = new FilterBar({
    container: mount,
    searchPlaceholder: 'Search by name, SKU, brand...',
    filters: [
      { key: 'category', label: 'Category', options: categoriesCache.map((c) => ({ value: c.name, label: c.name })) },
      { key: 'brand', label: 'Brand', options: brandsCache.map((b) => ({ value: b.name, label: b.name })) },
      { key: 'status', label: 'Status', options: Object.values(PRODUCT_STATUS).map((s) => ({ value: s, label: STATUS_DISPLAY[s].label })) },
      { key: 'featured', label: 'Featured', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
      { key: 'bestSeller', label: 'Best Seller', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
      { key: 'stockLevel', label: 'Stock', options: [
        { value: STOCK_LEVEL_FILTERS.inStock, label: 'In Stock' },
        { value: STOCK_LEVEL_FILTERS.lowStock, label: 'Low Stock' },
        { value: STOCK_LEVEL_FILTERS.outOfStock, label: 'Out of Stock' },
      ] },
    ],
    onChange: (state) => {
      currentFilterState = state;
      applyFiltersAndRender();
    },
  });
}

function mountDataTable(container) {
  const mount = container.querySelector('#products-table-mount');
  dataTable = new DataTable({
    container: mount,
    columns: PRODUCT_COLUMNS,
    selectable: true,
    onSelectionChange: renderBulkBar,
    rowActions: [
      { label: 'Edit', icon: 'bi-pencil', onClick: handleEdit },
      { label: 'Delete', icon: 'bi-trash', onClick: handleDeleteSingle },
    ],
    emptyMessage: 'Loading...',
  });
}

function bindAddButton(container) {
  container.querySelector('#add-product-btn').addEventListener('click', () => {
    openProductForm({ categories: categoriesCache, brands: brandsCache, onSaved: () => {} });
  });
}

function bindBulkActionsDelegation(container) {
  containerClickHandler = (event) => {
    const btn = event.target.closest('[data-bulk]');
    if (!btn || !dataTable) return;
    handleBulkAction(btn.getAttribute('data-bulk'), dataTable.getSelectedRows());
  };
  container.addEventListener('click', containerClickHandler);
}

/* ==========================================================================
   VIEW LIFECYCLE
   ========================================================================== */

async function render(container) {
  setPageTitle('Products', 'Manage catalog');
  containerRef = container;

  try {
    container.innerHTML = buildSkeleton();
    bindAddButton(container);
    bindBulkActionsDelegation(container);

    const [categories, brands] = await Promise.all([
      getAllCategories().catch(() => []),
      getAllBrands().catch(() => []),
    ]);
    categoriesCache = categories;
    brandsCache = brands;

    mountFilterBar(container);
    mountDataTable(container);

    unsubscribeFns.push(subscribeToProducts((products) => {
      allProducts = products;
      applyFiltersAndRender();
    }));
    unsubscribeFns.push(subscribeToCategories((cats) => { categoriesCache = cats; }));
    unsubscribeFns.push(subscribeToBrands((brs) => { brandsCache = brs; }));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] Products view failed to load:', err);
    container.innerHTML = renderErrorState({ message: 'Could not load products.' });
    container.querySelector('#state-retry-btn')?.addEventListener('click', () => render(container));
  }
}

function destroy() {
  unsubscribeFns.forEach((unsub) => unsub());
  unsubscribeFns = [];

  if (dataTable) {
    dataTable.destroy();
    dataTable = null;
  }
  if (filterBar) {
    filterBar.destroy();
    filterBar = null;
  }
  if (containerRef && containerClickHandler) {
    containerRef.removeEventListener('click', containerClickHandler);
  }
  containerClickHandler = null;
  containerRef = null;
}

export default { render, destroy };
