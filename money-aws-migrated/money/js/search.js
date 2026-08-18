/**
 * ==========================================================================
 * SIDDHI TRADERS — search.js
 * Search, filtering, sorting, and result-rendering for the product catalog.
 * Works on any page that exposes the markup hooks listed in CONFIG.selectors
 * (see products.html) — on pages without that markup (e.g. the homepage)
 * it degrades to a lightweight, self-contained search overlay reachable
 * from the navbar search icon.
 *
 * Now a native ES module: the catalog comes from Firestore via
 * js/repositories/products-repository.js (realtime), not
 * data/products.json. If products.js is also on the page, both share the
 * exact same underlying Firestore listener via that repository's
 * in-memory cache — no duplicate reads.
 * ==========================================================================
 */
'use strict';

import { subscribeToPublishedProducts } from './repositories/products-repository.js';

const CONFIG = Object.freeze({
  selectors: Object.freeze({
    // Full search/filter page (products.html)
    searchInput: '#search-input',
    searchForm: '#search-form',
    categoryFilter: '#filter-category',
    brandFilter: '#filter-brand',
    priceMinFilter: '#filter-price-min',
    priceMaxFilter: '#filter-price-max',
    ratingFilter: '#filter-rating',
    availabilityFilter: '#filter-availability',
    sortSelect: '#sort-select',
    resultsGrid: '#products-results',
    resultsCount: '#results-count',
    noResultsMessage: '#no-results-message',
    clearFiltersBtn: '#clear-filters-btn',
    activeFilterChips: '#active-filter-chips',

    // Lightweight navbar overlay (available on every page)
    navSearchTrigger: '.search-icon-link',
    overlayRoot: '#nav-search-overlay',
  }),

  classes: Object.freeze({
    overlayOpen: 'is-open',
    hidden: 'd-none',
  }),

  timing: Object.freeze({
    debounce: 300,
  }),
});

const Utils = {
  qs(selector, context = document) {
    return context.querySelector(selector);
  },
  qsa(selector, context = document) {
    return Array.from(context.querySelectorAll(selector));
  },
  on(target, type, handler, options = {}) {
    if (!target) return;
    target.addEventListener(type, handler, options);
  },
  debounce(fn, wait) {
    let timerId;
    return function debounced(...args) {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => fn.apply(this, args), wait);
    };
  },
  escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = String(str ?? '');
    return div.innerHTML;
  },
  formatPrice(value) {
    const num = Number(value) || 0;
    return `\u20B9${num.toLocaleString('en-IN')}`;
  },
  starsMarkup(rating) {
    const safeRating = Math.max(0, Math.min(5, Number(rating) || 0));
    const full = Math.floor(safeRating);
    const half = safeRating - full >= 0.5 ? 1 : 0;
    const empty = 5 - full - half;
    let html = '';
    for (let i = 0; i < full; i += 1) html += '<i class="bi bi-star-fill" aria-hidden="true"></i>';
    if (half) html += '<i class="bi bi-star-half" aria-hidden="true"></i>';
    for (let i = 0; i < empty; i += 1) html += '<i class="bi bi-star" aria-hidden="true"></i>';
    return html;
  },
};

class SearchManager {
  constructor() {
    /** @type {Array<Object>} full, unfiltered (but already published-only) catalog */
    this.products = [];
    /** @type {Array<Object>} current result set after search+filter+sort */
    this.results = [];
    /** @type {boolean} */
    this.hasFullUI = false;
    /** @type {boolean} whether bindFullUIEvents()/applyStateToControls() has run yet */
    this.controlsInitialized = false;

    this.state = {
      q: '', category: '', brand: '', priceMin: null, priceMax: null,
      rating: 0, availability: '', sort: '',
    };

    this.els = {};
    Object.entries(CONFIG.selectors).forEach(([key, selector]) => {
      this.els[key] = Utils.qs(selector);
    });

    this.hasFullUI = Boolean(this.els.resultsGrid);

    this.handleSearchInput = Utils.debounce(this.handleSearchInput.bind(this), CONFIG.timing.debounce);
  }

  /**
   * Public entry point. Safe to call once, after DOMContentLoaded.
   */
  initialize() {
    try {
      this.hydrateStateFromURL();

      subscribeToPublishedProducts((products) => {
        this.products = products;
        this.populateFilterOptions();

        if (this.hasFullUI) {
          if (!this.controlsInitialized) {
            this.bindFullUIEvents();
            this.applyStateToControls();
            this.controlsInitialized = true;
          }
          this.runPipeline();
        }
      });

      if (!this.hasFullUI) {
        this.bindOverlayTrigger();
      }
    } catch (err) {
      this.logError('SearchManager.initialize failed', err);
    }
  }

  /**
   * Text search across name, brand, category, and description.
   * @param {Array<Object>} products
   * @param {string} query
   * @returns {Array<Object>}
   */
  search(products, query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return products;
    const terms = q.split(/\s+/).filter(Boolean);
    return products.filter((product) => {
      const haystack = [product.name, product.brand, product.category, product.description]
        .filter(Boolean).join(' ').toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }

  /**
   * Apply category / brand / price / rating / availability filters.
   * @param {Array<Object>} products
   * @returns {Array<Object>}
   */
  filter(products) {
    const { category, brand, priceMin, priceMax, rating, availability } = this.state;
    return products.filter((product) => {
      if (category && product.category !== category) return false;
      if (brand && product.brand !== brand) return false;

      const effectivePrice = product.discountPrice > 0 ? product.discountPrice : product.price;
      if (priceMin !== null && effectivePrice < priceMin) return false;
      if (priceMax !== null && effectivePrice > priceMax) return false;

      if (rating > 0 && Number(product.rating || 0) < rating) return false;

      if (availability === 'in-stock' && !(Number(product.stock) > 0)) return false;
      if (availability === 'out-of-stock' && Number(product.stock) > 0) return false;

      return true;
    });
  }

  /**
   * Sort the result set (returns a new sorted array).
   * @param {Array<Object>} products
   * @returns {Array<Object>}
   */
  sort(products) {
    const sorted = [...products];
    const effectivePrice = (p) => (p.discountPrice > 0 ? p.discountPrice : p.price);

    switch (this.state.sort) {
      case 'price-low-high':
        sorted.sort((a, b) => effectivePrice(a) - effectivePrice(b));
        break;
      case 'price-high-low':
        sorted.sort((a, b) => effectivePrice(b) - effectivePrice(a));
        break;
      case 'rating':
        sorted.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
        break;
      case 'name-a-z':
        sorted.sort((a, b) => String(a.name).localeCompare(String(b.name)));
        break;
      default:
        break;
    }
    return sorted;
  }

  /**
   * Run search -> filter -> sort and render the result set.
   */
  runPipeline() {
    let list = this.search(this.products, this.state.q);
    list = this.filter(list);
    list = this.sort(list);
    this.results = list;
    this.renderResults(list);
    this.updateURL();
  }

  /**
   * Render results into the results grid, or show the "no results" state.
   * @param {Array<Object>} products
   */
  renderResults(products) {
    if (!this.hasFullUI) return;
    const grid = this.els.resultsGrid;
    const countEl = this.els.resultsCount;
    const noResultsEl = this.els.noResultsMessage;

    if (countEl) {
      countEl.textContent = `${products.length} product${products.length === 1 ? '' : 's'} found`;
    }

    if (!products.length) {
      grid.innerHTML = '';
      if (noResultsEl) noResultsEl.classList.remove(CONFIG.classes.hidden);
      return;
    }

    if (noResultsEl) noResultsEl.classList.add(CONFIG.classes.hidden);
    grid.innerHTML = products.map((p) => this.createCardMarkup(p)).join('');
  }

  /**
   * Build a single product card's markup. Mirrors the homepage card
   * structure so style.css applies without changes.
   * @param {Object} product
   * @returns {string}
   */
  createCardMarkup(product) {
    const { id, name, brand, price, discountPrice, rating, stock, image, imageUrl } = product;
    const hasDiscount = Number(discountPrice) > 0 && Number(discountPrice) < Number(price);
    const displayPrice = hasDiscount ? discountPrice : price;
    const outOfStock = !(Number(stock) > 0);
    const imgSrc = imageUrl || image || 'images/products/placeholder.jpg';

    return `
      <div class="col">
        <article class="product-card card h-100 border-0 shadow-sm" data-product-id="${Utils.escapeHTML(id)}">
          ${hasDiscount ? '<span class="product-discount-badge">Sale</span>' : ''}
          <img src="${Utils.escapeHTML(imgSrc)}" class="card-img-top product-img" alt="${Utils.escapeHTML(name)}" loading="lazy">
          <div class="card-body d-flex flex-column">
            <p class="product-brand text-muted mb-1">${Utils.escapeHTML(brand)}</p>
            <h3 class="product-name card-title h6">
              <a href="product.html?id=${encodeURIComponent(id)}" class="text-decoration-none text-reset stretched-link">${Utils.escapeHTML(name)}</a>
            </h3>
            <div class="product-rating mb-2" aria-label="Rated ${Utils.escapeHTML(rating)} out of 5">
              ${Utils.starsMarkup(rating)}
              <span class="rating-value ms-1">${Utils.escapeHTML(rating)}</span>
            </div>
            <p class="product-price fw-bold mt-auto mb-1">
              ${Utils.formatPrice(displayPrice)}
              ${hasDiscount ? `<span class="product-price-old">${Utils.formatPrice(price)}</span>` : ''}
            </p>
            ${outOfStock ? '<p class="text-danger small mb-2">Out of stock</p>' : ''}
            <button type="button" class="btn btn-primary add-to-cart-btn w-100 position-relative" data-product-id="${Utils.escapeHTML(id)}" ${outOfStock ? 'disabled' : ''}>
              Add to Cart
            </button>
          </div>
        </article>
      </div>`;
  }

  /**
   * Read initial state from the URL's query string.
   */
  hydrateStateFromURL() {
    const params = new URLSearchParams(window.location.search);
    this.state.q = params.get('q') || '';
    this.state.category = params.get('category') || '';
    this.state.brand = params.get('brand') || '';
    this.state.priceMin = params.has('priceMin') ? Number(params.get('priceMin')) : null;
    this.state.priceMax = params.has('priceMax') ? Number(params.get('priceMax')) : null;
    this.state.rating = params.has('rating') ? Number(params.get('rating')) : 0;
    this.state.availability = params.get('availability') || '';
    this.state.sort = params.get('sort') || '';
  }

  /**
   * Write current state to the URL (without a full page reload).
   */
  updateURL() {
    const params = new URLSearchParams();
    if (this.state.q) params.set('q', this.state.q);
    if (this.state.category) params.set('category', this.state.category);
    if (this.state.brand) params.set('brand', this.state.brand);
    if (this.state.priceMin !== null) params.set('priceMin', String(this.state.priceMin));
    if (this.state.priceMax !== null) params.set('priceMax', String(this.state.priceMax));
    if (this.state.rating > 0) params.set('rating', String(this.state.rating));
    if (this.state.availability) params.set('availability', this.state.availability);
    if (this.state.sort) params.set('sort', this.state.sort);

    const query = params.toString();
    const newUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
    window.history.replaceState(this.state, '', newUrl);
  }

  /**
   * Populate <select> filter options (category/brand) dynamically from
   * the loaded catalog.
   */
  populateFilterOptions() {
    if (!this.hasFullUI) return;

    const buildOptions = (selectEl, values, allLabel) => {
      if (!selectEl) return;
      const current = selectEl.value;
      const unique = Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
      selectEl.innerHTML = [
        `<option value="">${allLabel}</option>`,
        ...unique.map((v) => `<option value="${Utils.escapeHTML(v)}">${Utils.escapeHTML(v)}</option>`),
      ].join('');
      if (unique.includes(current)) selectEl.value = current;
    };

    buildOptions(this.els.categoryFilter, this.products.map((p) => p.category), 'All Categories');
    buildOptions(this.els.brandFilter, this.products.map((p) => p.brand), 'All Brands');
  }

  /**
   * Reflect current state onto the filter controls (once at startup).
   */
  applyStateToControls() {
    if (this.els.searchInput) this.els.searchInput.value = this.state.q;
    if (this.els.categoryFilter) this.els.categoryFilter.value = this.state.category;
    if (this.els.brandFilter) this.els.brandFilter.value = this.state.brand;
    if (this.els.priceMinFilter && this.state.priceMin !== null) this.els.priceMinFilter.value = this.state.priceMin;
    if (this.els.priceMaxFilter && this.state.priceMax !== null) this.els.priceMaxFilter.value = this.state.priceMax;
    if (this.els.ratingFilter) this.els.ratingFilter.value = String(this.state.rating || '');
    if (this.els.availabilityFilter) this.els.availabilityFilter.value = this.state.availability;
    if (this.els.sortSelect) this.els.sortSelect.value = this.state.sort;
  }

  /**
   * Wire up every control on the full search/filter page.
   */
  bindFullUIEvents() {
    const {
      searchInput, searchForm, categoryFilter, brandFilter,
      priceMinFilter, priceMaxFilter, ratingFilter, availabilityFilter,
      sortSelect, clearFiltersBtn,
    } = this.els;

    if (searchForm) Utils.on(searchForm, 'submit', (event) => event.preventDefault());

    if (searchInput) {
      Utils.on(searchInput, 'input', (event) => {
        this.state.q = event.target.value;
        this.handleSearchInput();
      });
      Utils.on(searchInput, 'keydown', (event) => {
        if (event.key === 'Escape') {
          searchInput.value = '';
          this.state.q = '';
          this.runPipeline();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          this.runPipeline();
        }
      });
    }

    [
      [categoryFilter, 'category'],
      [brandFilter, 'brand'],
      [ratingFilter, 'rating', true],
      [availabilityFilter, 'availability'],
    ].forEach(([el, key, numeric]) => {
      if (!el) return;
      Utils.on(el, 'change', (event) => {
        this.state[key] = numeric ? Number(event.target.value) || 0 : event.target.value;
        this.runPipeline();
      });
    });

    [priceMinFilter, priceMaxFilter].forEach((el) => {
      if (!el) return;
      Utils.on(el, 'change', () => {
        this.state.priceMin = priceMinFilter && priceMinFilter.value !== '' ? Number(priceMinFilter.value) : null;
        this.state.priceMax = priceMaxFilter && priceMaxFilter.value !== '' ? Number(priceMaxFilter.value) : null;
        this.runPipeline();
      });
    });

    if (sortSelect) {
      Utils.on(sortSelect, 'change', (event) => {
        this.state.sort = event.target.value;
        this.runPipeline();
      });
    }

    if (clearFiltersBtn) Utils.on(clearFiltersBtn, 'click', () => this.clearFilters());
  }

  handleSearchInput() {
    this.runPipeline();
  }

  /**
   * Reset all filters (keeps the current search query intact) and
   * re-render.
   */
  clearFilters() {
    this.state.category = '';
    this.state.brand = '';
    this.state.priceMin = null;
    this.state.priceMax = null;
    this.state.rating = 0;
    this.state.availability = '';
    this.state.sort = '';
    this.applyStateToControls();
    this.runPipeline();
  }

  /**
   * On pages without the full search/filter UI, clicking the navbar
   * search icon sends the visitor to the full search experience.
   */
  bindOverlayTrigger() {
    const trigger = this.els.navSearchTrigger;
    if (!trigger) return;
    Utils.on(trigger, 'click', (event) => {
      event.preventDefault();
      this.openQuickSearchOverlay();
    });
  }

  /**
   * Build (once) and open a minimal, accessible search overlay.
   */
  openQuickSearchOverlay() {
    let overlay = Utils.qs(CONFIG.selectors.overlayRoot);

    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'nav-search-overlay';
      overlay.className = 'nav-search-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Search products');
      overlay.innerHTML = `
        <div class="nav-search-overlay-backdrop" data-overlay-close></div>
        <div class="nav-search-overlay-panel">
          <form class="nav-search-overlay-form" role="search">
            <input
              type="search"
              class="form-control nav-search-overlay-input"
              placeholder="Search paints, brands, hardware..."
              aria-label="Search products"
            >
            <button type="submit" class="btn btn-primary">Search</button>
            <button type="button" class="btn btn-outline-secondary" data-overlay-close aria-label="Close search">
              <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </form>
        </div>`;
      document.body.appendChild(overlay);

      const form = Utils.qs('.nav-search-overlay-form', overlay);
      const input = Utils.qs('.nav-search-overlay-input', overlay);

      Utils.on(form, 'submit', (event) => {
        event.preventDefault();
        const q = input.value.trim();
        window.location.href = `products.html${q ? `?q=${encodeURIComponent(q)}` : ''}`;
      });

      Utils.qsa('[data-overlay-close]', overlay).forEach((el) => {
        Utils.on(el, 'click', () => this.closeQuickSearchOverlay());
      });

      Utils.on(document, 'keydown', (event) => {
        if (event.key === 'Escape' && overlay.classList.contains(CONFIG.classes.overlayOpen)) {
          this.closeQuickSearchOverlay();
        }
      });
    }

    overlay.classList.add(CONFIG.classes.overlayOpen);
    const input = Utils.qs('.nav-search-overlay-input', overlay);
    if (input) window.setTimeout(() => input.focus(), 50);
  }

  closeQuickSearchOverlay() {
    const overlay = Utils.qs(CONFIG.selectors.overlayRoot);
    if (!overlay) return;
    overlay.classList.remove(CONFIG.classes.overlayOpen);
    const trigger = this.els.navSearchTrigger;
    if (trigger) trigger.focus();
  }

  logError(context, error) {
    // eslint-disable-next-line no-console
    console.error(`[Siddhi Traders] ${context}:`, error);
  }
}

const bootstrap = () => {
  try {
    const searchManager = new SearchManager();
    searchManager.initialize();
    window.SiddhiTraders = Object.freeze({
      ...(window.SiddhiTraders || {}),
      search: searchManager,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders] Failed to bootstrap SearchManager:', err);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
