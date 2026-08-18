/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/data-table.js
 * Generic sortable + paginated + (optionally) selectable table, driven
 * entirely by a column config and a rows array. Used by every list view
 * (Products, and later Categories/Brands) so none of them hand-roll
 * their own <table> markup, sorting, selection, or pagination logic.
 *
 * Pagination is page-number based (not infinite scroll) so the UI shape
 * matches what a real server-side-paginated API would look like, even
 * though today it slices an already-fetched, realtime-subscribed array
 * client-side. Swapping in true server-side paging later only means
 * changing how `setRows` is fed, not this component.
 *
 * Sorting supports multiple columns: click a header to sort by it alone;
 * Shift+click a header to add it as a secondary/tertiary sort key
 * without discarding the current sort.
 * ==========================================================================
 */

import { DEFAULT_PAGE_SIZE } from '../constants.js';

export class DataTable {
  /**
   * @param {{
   *   container: Element,
   *   columns: Array<{key: string, label: string, sortable?: boolean, render?: (row: Object) => string}>,
   *   rowActions?: Array<{label: string, icon: string, variant?: string, onClick: (row: Object) => void}>,
   *   pageSize?: number,
   *   emptyMessage?: string,
   *   selectable?: boolean,
   *   onSelectionChange?: (selectedRows: Array<Object>) => void,
   * }} options
   */
  constructor({
    container,
    columns,
    rowActions = [],
    pageSize = DEFAULT_PAGE_SIZE,
    emptyMessage = 'No records found.',
    selectable = false,
    onSelectionChange = null,
  }) {
    this.container = container;
    this.columns = columns;
    this.rowActions = rowActions;
    this.pageSize = pageSize;
    this.emptyMessage = emptyMessage;
    this.selectable = selectable;
    this.onSelectionChange = onSelectionChange;

    this.allRows = [];
    this.rows = []; // after filtering
    /** @type {Array<{key: string, direction: 'asc'|'desc'}>} */
    this.sortState = [];
    this.currentPage = 1;
    this.selectedIds = new Set();

    this.handleContainerClick = this.handleContainerClick.bind(this);
    this.handleContainerChange = this.handleContainerChange.bind(this);
    this.container.addEventListener('click', this.handleContainerClick);
    this.container.addEventListener('change', this.handleContainerChange);
  }

  /** Replace the full row set (e.g. after a realtime Firestore update). */
  setRows(rows) {
    this.allRows = rows;
    this.rows = this.applySort(rows);
    this.currentPage = 1;
    this.pruneSelection();
    this.render();
  }

  /** Apply a filter predicate over the full row set and re-render. */
  filter(predicate) {
    const base = predicate ? this.allRows.filter(predicate) : this.allRows;
    this.rows = this.applySort(base);
    this.currentPage = 1;
    this.render();
  }

  applySort(rows) {
    if (!this.sortState.length) return rows;

    return [...rows].sort((a, b) => {
      for (const { key, direction } of this.sortState) {
        const aVal = a[key];
        const bVal = b[key];
        let cmp;
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          cmp = aVal - bVal;
        } else {
          cmp = String(aVal ?? '').localeCompare(String(bVal ?? ''));
        }
        if (cmp !== 0) return direction === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }

  /**
   * @param {string} key
   * @param {boolean} additive - true when the header was Shift+clicked.
   */
  sortBy(key, additive = false) {
    const existingIndex = this.sortState.findIndex((s) => s.key === key);

    if (!additive) {
      if (existingIndex === 0 && this.sortState.length === 1) {
        this.sortState[0].direction = this.sortState[0].direction === 'asc' ? 'desc' : 'asc';
      } else {
        this.sortState = [{ key, direction: 'asc' }];
      }
    } else if (existingIndex >= 0) {
      this.sortState[existingIndex].direction = this.sortState[existingIndex].direction === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortState.push({ key, direction: 'asc' });
    }

    this.rows = this.applySort(this.rows);
    this.render();
  }

  goToPage(page) {
    const totalPages = Math.max(1, Math.ceil(this.rows.length / this.pageSize));
    this.currentPage = Math.min(Math.max(1, page), totalPages);
    this.render();
  }

  pruneSelection() {
    const validIds = new Set(this.allRows.map((r) => String(r.id)));
    this.selectedIds.forEach((id) => {
      if (!validIds.has(id)) this.selectedIds.delete(id);
    });
  }

  getSelectedRows() {
    return this.allRows.filter((r) => this.selectedIds.has(String(r.id)));
  }

  clearSelection() {
    this.selectedIds.clear();
    this.render();
    this.notifySelectionChange();
  }

  notifySelectionChange() {
    if (typeof this.onSelectionChange === 'function') {
      this.onSelectionChange(this.getSelectedRows());
    }
  }

  handleContainerChange(event) {
    const rowCheckbox = event.target.closest('[data-row-select]');
    if (rowCheckbox) {
      const id = rowCheckbox.getAttribute('data-row-select');
      if (rowCheckbox.checked) this.selectedIds.add(id);
      else this.selectedIds.delete(id);
      this.updateSelectAllState();
      this.notifySelectionChange();
      return;
    }

    const selectAll = event.target.closest('[data-select-all]');
    if (selectAll) {
      const pageIds = this.currentPageRows().map((r) => String(r.id));
      if (selectAll.checked) pageIds.forEach((id) => this.selectedIds.add(id));
      else pageIds.forEach((id) => this.selectedIds.delete(id));
      this.render();
      this.notifySelectionChange();
    }
  }

  handleContainerClick(event) {
    const sortHeader = event.target.closest('[data-sort-key]');
    if (sortHeader) {
      this.sortBy(sortHeader.getAttribute('data-sort-key'), event.shiftKey);
      return;
    }

    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      this.goToPage(Number(pageBtn.getAttribute('data-page')));
      return;
    }

    const actionBtn = event.target.closest('[data-row-action]');
    if (actionBtn) {
      const rowId = actionBtn.closest('tr').getAttribute('data-row-id');
      const row = this.allRows.find((r) => String(r.id) === rowId);
      const actionIndex = Number(actionBtn.getAttribute('data-row-action'));
      const action = this.rowActions[actionIndex];
      if (row && action) action.onClick(row);
    }
  }

  currentPageRows() {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.rows.slice(start, start + this.pageSize);
  }

  updateSelectAllState() {
    const selectAllEl = this.container.querySelector('[data-select-all]');
    if (!selectAllEl) return;
    const pageIds = this.currentPageRows().map((r) => String(r.id));
    const selectedOnPage = pageIds.filter((id) => this.selectedIds.has(id));
    selectAllEl.checked = pageIds.length > 0 && selectedOnPage.length === pageIds.length;
    selectAllEl.indeterminate = selectedOnPage.length > 0 && selectedOnPage.length < pageIds.length;
  }

  render() {
    const totalPages = Math.max(1, Math.ceil(this.rows.length / this.pageSize));
    const pageRows = this.currentPageRows();

    this.container.innerHTML = `
      <div class="table-responsive">
        <table class="table admin-table align-middle mb-0">
          <thead>
            <tr>
              ${this.selectable ? '<th style="width:40px;"><input type="checkbox" class="form-check-input" data-select-all aria-label="Select all rows on this page"></th>' : ''}
              ${this.columns.map((col) => this.renderHeaderCell(col)).join('')}
              ${this.rowActions.length ? '<th class="text-end">Actions</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${pageRows.length ? pageRows.map((row) => this.renderRow(row)).join('') : this.renderEmptyRow()}
          </tbody>
        </table>
      </div>
      ${this.renderPagination(totalPages)}`;

    if (this.selectable) this.updateSelectAllState();
  }

  renderHeaderCell(col) {
    if (!col.sortable) return `<th>${col.label}</th>`;

    const sortIndex = this.sortState.findIndex((s) => s.key === col.key);
    const isActive = sortIndex >= 0;
    const icon = isActive
      ? (this.sortState[sortIndex].direction === 'asc' ? 'bi-sort-up' : 'bi-sort-down')
      : 'bi-arrow-down-up';
    const order = isActive && this.sortState.length > 1 ? `<sup>${sortIndex + 1}</sup>` : '';

    return `
      <th role="button" data-sort-key="${col.key}" class="${isActive ? 'text-white' : ''}" title="Click to sort, Shift+click to add a secondary sort">
        ${col.label} <i class="bi ${icon} small ms-1" aria-hidden="true"></i>${order}
      </th>`;
  }

  renderRow(row) {
    const id = String(row.id);
    const checkbox = this.selectable
      ? `<td><input type="checkbox" class="form-check-input" data-row-select="${id}" ${this.selectedIds.has(id) ? 'checked' : ''} aria-label="Select row"></td>`
      : '';
    const cells = this.columns.map((col) => `<td>${col.render ? col.render(row) : (row[col.key] ?? '')}</td>`).join('');
    const actions = this.rowActions.length
      ? `<td class="text-end">
          <div class="btn-group btn-group-sm">
            ${this.rowActions
              .map(
                (action, i) => `
              <button type="button" class="btn btn-outline-light" data-row-action="${i}" title="${action.label}" aria-label="${action.label}">
                <i class="bi ${action.icon}" aria-hidden="true"></i>
              </button>`
              )
              .join('')}
          </div>
        </td>`
      : '';

    return `<tr data-row-id="${id}">${checkbox}${cells}${actions}</tr>`;
  }

  renderEmptyRow() {
    const colspan = this.columns.length + (this.rowActions.length ? 1 : 0) + (this.selectable ? 1 : 0);
    return `<tr><td colspan="${colspan}" class="text-center py-4" style="color: var(--admin-text-muted);">${this.emptyMessage}</td></tr>`;
  }

  renderPagination(totalPages) {
    if (totalPages <= 1) return '';

    const pageItem = (page, label = page, disabled = false, active = false) => `
      <li class="page-item ${disabled ? 'disabled' : ''} ${active ? 'active' : ''}">
        <button type="button" class="page-link" data-page="${page}" ${disabled ? 'disabled' : ''}>${label}</button>
      </li>`;

    let items = pageItem(this.currentPage - 1, 'Previous', this.currentPage === 1);
    for (let p = 1; p <= totalPages; p += 1) {
      items += pageItem(p, p, false, p === this.currentPage);
    }
    items += pageItem(this.currentPage + 1, 'Next', this.currentPage === totalPages);

    return `
      <nav class="mt-3" aria-label="Table pagination">
        <ul class="pagination pagination-sm justify-content-end mb-0">${items}</ul>
      </nav>`;
  }

  /** Remove event listeners — call from the owning view's destroy(). */
  destroy() {
    this.container.removeEventListener('click', this.handleContainerClick);
    this.container.removeEventListener('change', this.handleContainerChange);
  }
}
