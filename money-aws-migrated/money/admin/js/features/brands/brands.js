/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/brands/brands.js
 * Brands list view — the router mounts this at #/brands. Deliberately
 * mirrors features/categories/categories.js's structure — same entity
 * shape, same component reuse (DataTable, FilterBar, state-message).
 * ==========================================================================
 */

import { setPageTitle } from '../../components/topbar.js';
import { DataTable } from '../../components/data-table.js';
import { FilterBar } from '../../components/filter-bar.js';
import { renderTableSkeleton, renderErrorState } from '../../components/state-message.js';
import { confirmDialog } from '../../components/modal.js';
import { showToast } from '../../components/toast.js';
import { ACTIVITY_TYPES } from '../../constants.js';
import { formatDate } from '../../utils/format.js';
import { subscribeToBrands, softDeleteBrand } from '../../repositories/brands-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { deleteProductImageByPath } from '../../services/storage-service.js';
import { openBrandForm } from './brand-form.js';

let unsubscribeFns = [];
let dataTable = null;
let filterBar = null;
let allBrands = [];
let currentFilterState = { search: '', status: '' };

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function computeFiltered() {
  const { search, status } = currentFilterState;
  const q = search.trim().toLowerCase();

  return allBrands.filter((b) => {
    if (status && (b.status || 'active') !== status) return false;
    if (q) {
      const haystack = [b.name, b.description].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function applyFiltersAndRender() {
  if (!dataTable) return;
  dataTable.emptyMessage = allBrands.length === 0
    ? 'No brands yet — click "Add Brand" to create your first one.'
    : 'No brands match your search.';
  dataTable.setRows(computeFiltered());
}

async function handleDelete(row) {
  const confirmed = await confirmDialog({
    title: 'Delete this brand?',
    message: `Delete "${row.name}"? Products already using this brand keep their existing value.`,
    confirmLabel: 'Delete',
  });
  if (!confirmed) return;

  const adminEmail = getCurrentAdminEmail();
  await softDeleteBrand(row.id, adminEmail);
  if (row.logoPath) deleteProductImageByPath(row.logoPath);
  await logActivity(ACTIVITY_TYPES.brandDeleted, `Deleted brand "${row.name}"`, { brandId: row.id });
  showToast('Brand deleted.', 'success');
}

function handleEdit(row) {
  openBrandForm({ brand: row, onSaved: () => {} });
}

const BRAND_COLUMNS = [
  { key: 'logo', label: '', render: (b) => `<img src="${escapeHtml(b.logo || '../images/logo.png')}" loading="lazy" class="admin-table-thumb" alt="">` },
  { key: 'name', label: 'Name', sortable: true, render: (b) => escapeHtml(b.name) },
  { key: 'description', label: 'Description', render: (b) => `<span class="small" style="color: var(--admin-text-muted);">${escapeHtml(b.description || '—')}</span>` },
  { key: 'status', label: 'Status', sortable: true, render: (b) => {
    const active = (b.status || 'active') === 'active';
    return `<span class="badge ${active ? 'badge-status-published' : 'badge-status-draft'}">${active ? 'Active' : 'Inactive'}</span>`;
  } },
  { key: 'createdAt', label: 'Added', sortable: true, render: (b) => formatDate(b.createdAt) },
];

function buildSkeleton() {
  return `
    <div class="d-flex justify-content-end mb-3">
      <button type="button" class="btn admin-btn-primary" id="add-brand-btn">
        <i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Add Brand
      </button>
    </div>
    <div id="brands-filter-bar"></div>
    <div class="glass-card p-3">
      <div id="brands-table-mount">${renderTableSkeleton({ rows: 5 })}</div>
    </div>`;
}

function mountFilterBar(container) {
  filterBar = new FilterBar({
    container: container.querySelector('#brands-filter-bar'),
    searchPlaceholder: 'Search brands...',
    filters: [
      { key: 'status', label: 'Status', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] },
    ],
    onChange: (state) => {
      currentFilterState = state;
      applyFiltersAndRender();
    },
  });
}

function mountDataTable(container) {
  dataTable = new DataTable({
    container: container.querySelector('#brands-table-mount'),
    columns: BRAND_COLUMNS,
    rowActions: [
      { label: 'Edit', icon: 'bi-pencil', onClick: handleEdit },
      { label: 'Delete', icon: 'bi-trash', onClick: handleDelete },
    ],
    emptyMessage: 'Loading...',
  });
}

function bindAddButton(container) {
  container.querySelector('#add-brand-btn').addEventListener('click', () => {
    openBrandForm({ onSaved: () => {} });
  });
}

async function render(container) {
  setPageTitle('Brands', 'Manage brands');

  try {
    container.innerHTML = buildSkeleton();
    bindAddButton(container);
    mountFilterBar(container);
    mountDataTable(container);

    unsubscribeFns.push(subscribeToBrands((brands) => {
      allBrands = brands;
      applyFiltersAndRender();
    }));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] Brands view failed to load:', err);
    container.innerHTML = renderErrorState({ message: 'Could not load brands.' });
    container.querySelector('#state-retry-btn')?.addEventListener('click', () => render(container));
  }
}

function destroy() {
  unsubscribeFns.forEach((unsub) => unsub());
  unsubscribeFns = [];
  if (dataTable) { dataTable.destroy(); dataTable = null; }
  if (filterBar) { filterBar.destroy(); filterBar = null; }
}

export default { render, destroy };
