/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/filter-bar.js
 * Reusable "global search + N dropdown filters + clear" bar, driven by a
 * filter config. Used by the Products list today; shaped generically so
 * Categories/Brands list views can reuse it later without rebuilding
 * the same search+filter markup.
 * ==========================================================================
 */

import { debounce } from '../utils/debounce.js';
import { SEARCH_DEBOUNCE_MS } from '../constants.js';

export class FilterBar {
  /**
   * @param {{
   *   container: Element,
   *   searchPlaceholder?: string,
   *   filters: Array<{key: string, label: string, options: Array<{value: string, label: string}>}>,
   *   onChange: (state: Object) => void,
   * }} options
   */
  constructor({ container, searchPlaceholder = 'Search...', filters = [], onChange }) {
    this.container = container;
    this.searchPlaceholder = searchPlaceholder;
    this.filters = filters;
    this.onChange = onChange;

    this.state = { search: '', ...Object.fromEntries(filters.map((f) => [f.key, ''])) };
    this.emitDebounced = debounce(() => this.emit(), SEARCH_DEBOUNCE_MS);

    this.handleInput = this.handleInput.bind(this);
    this.handleChange = this.handleChange.bind(this);
    this.handleClick = this.handleClick.bind(this);

    this.render();
    this.container.addEventListener('input', this.handleInput);
    this.container.addEventListener('change', this.handleChange);
    this.container.addEventListener('click', this.handleClick);
  }

  render() {
    this.container.innerHTML = `
      <div class="glass-card p-3 mb-3">
        <div class="row g-2 align-items-center">
          <div class="col-12 col-lg-3">
            <div class="input-group">
              <span class="input-group-text bg-transparent border-end-0" style="border-color: var(--admin-border); color: var(--admin-text-muted);">
                <i class="bi bi-search" aria-hidden="true"></i>
              </span>
              <input type="search" class="form-control border-start-0" id="filter-bar-search" placeholder="${this.searchPlaceholder}" aria-label="Search">
            </div>
          </div>
          ${this.filters.map((f) => `
            <div class="col-6 col-lg-auto flex-lg-grow-1">
              <select class="form-select" data-filter-key="${f.key}" aria-label="${f.label}">
                <option value="">${f.label}: All</option>
                ${f.options.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}
              </select>
            </div>`).join('')}
          <div class="col-auto ms-lg-auto">
            <button type="button" class="btn btn-outline-light btn-sm" id="filter-bar-clear">
              <i class="bi bi-x-lg me-1" aria-hidden="true"></i>Clear
            </button>
          </div>
        </div>
      </div>`;
  }

  handleInput(event) {
    if (event.target.id !== 'filter-bar-search') return;
    this.state.search = event.target.value;
    this.emitDebounced();
  }

  handleChange(event) {
    const key = event.target.getAttribute('data-filter-key');
    if (!key) return;
    this.state[key] = event.target.value;
    this.emit();
  }

  handleClick(event) {
    if (!event.target.closest('#filter-bar-clear')) return;
    this.state = { search: '', ...Object.fromEntries(this.filters.map((f) => [f.key, ''])) };
    this.render();
    this.emit();
  }

  emit() {
    if (typeof this.onChange === 'function') this.onChange({ ...this.state });
  }

  destroy() {
    this.container.removeEventListener('input', this.handleInput);
    this.container.removeEventListener('change', this.handleChange);
    this.container.removeEventListener('click', this.handleClick);
  }
}
