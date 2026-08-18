/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/categories/categories.js
 * Categories list view — the router mounts this at #/categories. Same
 * shape as features/products/products.js, scaled down: no bulk actions
 * or multi-filter sidebar were requested for categories, just search +
 * a status filter, CRUD, and soft delete.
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
import { subscribeToCategories, softDeleteCategory } from '../../repositories/categories-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { deleteProductImageByPath } from '../../services/storage-service.js';
import { openCategoryForm } from './category-form.js';

let unsubscribeFns = [];
let dataTable = null;
let filterBar = null;
let allCategories = [];
let currentFilterState = { search: '', status: '' };

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function computeFiltered() {
  const { search, status } = currentFilterState;
  const q = search.trim().toLowerCase();

  return allCategories.filter((c) => {
    if (status && (c.status || 'active') !== status) return false;
    if (q) {
      const haystack = [c.name, c.description].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function applyFiltersAndRender() {
  if (!dataTable) return;
  dataTable.emptyMessage = allCategories.length === 0
    ? 'No categories yet — click "Add Category" to create your first one.'
    : 'No categories match your search.';
  dataTable.setRows(computeFiltered());
}

async function handleDelete(row) {
  const confirmed = await confirmDialog({
    title: 'Delete this category?',
    message: `Delete "${row.name}"? Products already using this category keep their existing value.`,
    confirmLabel: 'Delete',
  });
  if (!confirmed) return;

  const adminEmail = getCurrentAdminEmail();
  await softDeleteCategory(row.id, adminEmail);
  if (row.iconPath) deleteProductImageByPath(row.iconPath);
  await logActivity(ACTIVITY_TYPES.categoryDeleted, `Deleted category "${row.name}"`, { categoryId: row.id });
  showToast('Category deleted.', 'success');
}

function handleEdit(row) {
  openCategoryForm({ category: row, onSaved: () => {} });
}

const CATEGORY_COLUMNS = [
  { key: 'icon', label: '', render: (c) => `<img src="${escapeHtml(c.icon || '../images/logo.png')}" loading="lazy" class="admin-table-thumb" alt="">` },
  { key: 'name', label: 'Name', sortable: true, render: (c) => escapeHtml(c.name) },
  { key: 'description', label: 'Description', render: (c) => `<span class="small" style="color: var(--admin-text-muted);">${escapeHtml(c.description || '—')}</span>` },
  { key: 'status', label: 'Status', sortable: true, render: (c) => {
    const active = (c.status || 'active') === 'active';
    return `<span class="badge ${active ? 'badge-status-published' : 'badge-status-draft'}">${active ? 'Active' : 'Inactive'}</span>`;
  } },
  { key: 'createdAt', label: 'Added', sortable: true, render: (c) => formatDate(c.createdAt) },
];

function buildSkeleton() {
  return `
    <div class="d-flex justify-content-end mb-3">
      <button type="button" class="btn admin-btn-primary" id="add-category-btn">
        <i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Add Category
      </button>
    </div>
    <div id="categories-filter-bar"></div>
    <div class="glass-card p-3">
      <div id="categories-table-mount">${renderTableSkeleton({ rows: 5 })}</div>
    </div>`;
}

function mountFilterBar(container) {
  filterBar = new FilterBar({
    container: container.querySelector('#categories-filter-bar'),
    searchPlaceholder: 'Search categories...',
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
    container: container.querySelector('#categories-table-mount'),
    columns: CATEGORY_COLUMNS,
    rowActions: [
      { label: 'Edit', icon: 'bi-pencil', onClick: handleEdit },
      { label: 'Delete', icon: 'bi-trash', onClick: handleDelete },
    ],
    emptyMessage: 'Loading...',
  });
}

function bindAddButton(container) {
  container.querySelector('#add-category-btn').addEventListener('click', () => {
    openCategoryForm({ onSaved: () => {} });
  });
}

async function render(container) {
  setPageTitle('Categories', 'Manage categories');

  try {
    container.innerHTML = buildSkeleton();
    bindAddButton(container);
    mountFilterBar(container);
    mountDataTable(container);

    unsubscribeFns.push(subscribeToCategories((categories) => {
      allCategories = categories;
      applyFiltersAndRender();
    }));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] Categories view failed to load:', err);
    container.innerHTML = renderErrorState({ message: 'Could not load categories.' });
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
