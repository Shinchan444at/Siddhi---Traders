/**
 * ==========================================================================
 * SIDDHI TRADERS — products.js
 * Loads the product catalog from Firestore (via js/repositories/
 * products-repository.js) and renders it into any container on the page
 * that opts in via a `data-product-source` attribute. Same opt-in
 * rendering behavior as before — this file no longer touches
 * data/products.json at all.
 *
 * Now a native ES module (Firestore access requires it). Cart actions
 * (Add to Cart clicks) are still handled separately by cart.js via
 * event delegation on data-product-id — this file only renders markup.
 * ==========================================================================
 */
'use strict';

import { subscribeToPublishedProducts } from './repositories/products-repository.js';

/**
 * Opt-in rendering: any element with a `data-product-source` attribute is
 * treated as a dynamic mount point. Supported values:
 *   "featured"          -> products where featured === true
 *   "best-sellers"      -> products where bestSeller === true
 *   "category:<Name>"   -> products where category === "<Name>"
 *   "all"               -> the full published catalog
 * Optional `data-product-limit="8"` caps how many cards are rendered.
 * Existing static markup (e.g. the homepage's hand-written cards) is
 * left alone unless a container carries these attributes.
 */
const CONFIG = Object.freeze({
  selectors: Object.freeze({
    dynamicContainers: '[data-product-source]',
  }),
  attrs: Object.freeze({
    source: 'data-product-source',
    limit: 'data-product-limit',
  }),
});

const Utils = {
  qs(selector, context = document) {
    return context.querySelector(selector);
  },
  qsa(selector, context = document) {
    return Array.from(context.querySelectorAll(selector));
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

class ProductManager {
  constructor() {
    /** @type {Array<Object>} */
    this.products = [];
    /** @type {Map<string, Object>} id -> product, for O(1) lookups */
    this.byId = new Map();
    /** @type {Function|null} unsubscribe from the realtime subscription */
    this.unsubscribe = null;
  }

  /**
   * Public entry point. Safe to call once, after DOMContentLoaded.
   * Subscribes to the live catalog so admin changes (price, stock,
   * status) appear on the homepage without a refresh.
   */
  initialize() {
    try {
      this.unsubscribe = subscribeToPublishedProducts((products) => {
        this.products = products;
        this.byId = new Map(products.map((p) => [String(p.id), p]));
        this.renderAllDynamicContainers();
      });
    } catch (err) {
      this.logError('ProductManager.initialize failed', err);
    }
  }

  /**
   * Find every element on the page that has opted in to dynamic
   * rendering (`data-product-source`) and render its matching products.
   */
  renderAllDynamicContainers() {
    const containers = Utils.qsa(CONFIG.selectors.dynamicContainers);
    containers.forEach((container) => {
      const source = container.getAttribute(CONFIG.attrs.source) || '';
      const limitAttr = container.getAttribute(CONFIG.attrs.limit);
      const limit = limitAttr ? Number(limitAttr) : null;

      let list = this.filterProducts(source);
      if (limit && limit > 0) list = list.slice(0, limit);

      this.renderProducts(list, container);
    });
  }

  /**
   * Return products matching a `data-product-source` value.
   * @param {string} source - "featured" | "best-sellers" | "category:<Name>" | "all"
   * @returns {Array<Object>}
   */
  filterProducts(source) {
    if (!source || source === 'all') return this.products;
    if (source === 'featured') return this.products.filter((p) => p.featured === true);
    if (source === 'best-sellers') return this.products.filter((p) => p.bestSeller === true);
    if (source.startsWith('category:')) {
      const category = source.slice('category:'.length);
      return this.products.filter((p) => p.category === category);
    }
    this.logError('filterProducts', new Error(`Unrecognized data-product-source: "${source}"`));
    return [];
  }

  /**
   * Render a list of products into a container element, replacing its
   * current contents.
   * @param {Array<Object>} products
   * @param {Element} container
   */
  renderProducts(products, container) {
    if (!container) return;
    if (!products.length) {
      container.innerHTML = '<p class="text-muted text-center w-100 py-4">No products to show yet.</p>';
      return;
    }
    container.innerHTML = products.map((p) => this.createCard(p)).join('');
  }

  /**
   * Build a single product card's markup (`.col` > `.product-card`).
   * @param {Object} product
   * @returns {string}
   */
  createCard(product) {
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
            <h3 class="product-name card-title h6">${Utils.escapeHTML(name)}</h3>
            <div class="product-rating mb-2" aria-label="Rated ${Utils.escapeHTML(rating)} out of 5">
              ${Utils.starsMarkup(rating)}
              <span class="rating-value ms-1">${Utils.escapeHTML(rating)}</span>
            </div>
            <p class="product-price fw-bold mt-auto mb-1">
              ${Utils.formatPrice(displayPrice)}
              ${hasDiscount ? `<span class="product-price-old">${Utils.formatPrice(price)}</span>` : ''}
            </p>
            ${outOfStock ? '<p class="text-danger small mb-2">Out of stock</p>' : ''}
            <div class="d-flex gap-2 mt-auto">
              <button type="button" class="btn btn-primary add-to-cart-btn flex-grow-1" data-product-id="${Utils.escapeHTML(id)}" ${outOfStock ? 'disabled' : ''}>
                Add to Cart
              </button>
              <a href="product.html?id=${encodeURIComponent(id)}" class="btn btn-outline-secondary view-details-btn" aria-label="View details for ${Utils.escapeHTML(name)}">
                <i class="bi bi-eye" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </article>
      </div>`;
  }

  /**
   * Look up a single product by id from the currently loaded catalog.
   * @param {string|number} id
   * @returns {Object|undefined}
   */
  getProductById(id) {
    return this.byId.get(String(id));
  }

  logError(context, error) {
    // eslint-disable-next-line no-console
    console.error(`[Siddhi Traders] ${context}:`, error);
  }
}

const bootstrap = () => {
  try {
    const productManager = new ProductManager();
    productManager.initialize();
    window.SiddhiTraders = Object.freeze({
      ...(window.SiddhiTraders || {}),
      products: productManager,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders] Failed to bootstrap ProductManager:', err);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
