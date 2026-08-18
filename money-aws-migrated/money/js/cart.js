/**
 * ==========================================================================
 * SIDDHI TRADERS — cart.js
 * Shopping cart backed by localStorage. Handles add/remove/quantity/totals,
 * keeps the navbar cart-count badge in sync, and listens for "Add to Cart"
 * clicks anywhere on the page via event delegation — so it works with
 * static homepage cards AND cards rendered by products.js/search.js
 * without any of those files needing to know cart.js exists.
 *
 * Now a native ES module: catalog enrichment (looking up a product's
 * name/price/image when adding by id) reads from Firestore via
 * js/repositories/products-repository.js instead of data/products.json.
 * Reuses that repository's in-memory cache, so this doesn't trigger a
 * second Firestore read if products.js/search.js already loaded the
 * catalog on the same page.
 *
 * Vanilla ES6+. No dependencies. Bootstrap 5 compatible.
 * ==========================================================================
 */
'use strict';

import { getPublishedProducts } from './repositories/products-repository.js';

(() => {
  /**
   * ==========================================================================
   * CONFIG
   * ==========================================================================
   */
  const CONFIG = Object.freeze({
    storageKey: 'siddhi-traders-cart',
    selectors: Object.freeze({
      addToCartBtn: '.add-to-cart-btn',
      cartCountBadge: '.cart-count',
      // Optional cart-page hooks (see cart.html, File 7)
      cartItemsContainer: '#cart-items-container',
      cartEmptyMessage: '#cart-empty-message',
      cartSubtotal: '#cart-subtotal',
      cartTotal: '#cart-total',
      cartClearBtn: '#cart-clear-btn',
    }),
    events: Object.freeze({
      changed: 'cart:changed',
    }),
  });

  /**
   * ==========================================================================
   * UTILITIES
   * ==========================================================================
   */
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
    escapeHTML(str) {
      const div = document.createElement('div');
      div.textContent = String(str ?? '');
      return div.innerHTML;
    },
    formatPrice(value) {
      const num = Number(value) || 0;
      return `\u20B9${num.toLocaleString('en-IN')}`;
    },
  };

  /**
   * ==========================================================================
   * CART MANAGER
   * ==========================================================================
   */
  class CartManager {
    constructor() {
      /** @type {Array<{id:string, name:string, brand:string, price:number, image:string, quantity:number}>} */
      this.items = [];
      /** @type {Map<string, Object>} product catalog, for enriching add-by-id calls */
      this.catalogById = new Map();

      this.handleDocumentClick = this.handleDocumentClick.bind(this);
    }

    /**
     * Public entry point. Safe to call once, after DOMContentLoaded.
     */
    async initialize() {
      try {
        this.items = this.getCart();
        await this.loadCatalogForEnrichment();
        this.bindAddToCartDelegation();
        this.bindCartPageControls();
        this.updateCartCounter();
        this.renderCartPage();
      } catch (err) {
        this.logError('CartManager.initialize failed', err);
      }
    }

    /**
     * Best-effort load of the published catalog (from Firestore, via
     * products-repository.js) so addItem() can accept a bare product id
     * from a card that only carries `data-product-id` (rather than
     * requiring every caller to pass full product details). Cart still
     * works even if this fails — addItem() falls back to whatever the
     * DOM element itself provides.
     */
    async loadCatalogForEnrichment() {
      try {
        const products = await getPublishedProducts();
        this.catalogById = new Map(products.map((p) => [String(p.id), p]));
      } catch (err) {
        // Non-fatal: enrichment is a convenience, not a requirement.
        this.logError('loadCatalogForEnrichment failed (non-fatal)', err);
      }
    }

    /**
     * Add a product to the cart, or increment its quantity if already
     * present.
     * @param {string|number} id
     * @param {number} [quantity=1]
     * @param {{name?:string, brand?:string, price?:number, image?:string}|null} [details=null]
     *   Optional explicit product details, used when the id doesn't exist
     *   in data/products.json — e.g. static homepage cards that aren't
     *   rendered from the catalog. Falls back to the catalog, then to
     *   generic placeholders, when omitted.
     */
    addItem(id, quantity = 1, details = null) {
      const key = String(id);
      const existing = this.items.find((item) => item.id === key);

      if (existing) {
        existing.quantity += quantity;
      } else {
        const product = this.catalogById.get(key);
        this.items.push({
          id: key,
          name: (details && details.name) || (product && product.name) || 'Product',
          brand: (details && details.brand) || (product && product.brand) || '',
          price: (details && details.price != null)
            ? details.price
            : (product ? (product.discountPrice > 0 ? product.discountPrice : product.price) : 0),
          image: (details && details.image) || (product && (product.imageUrl || product.image)) || '',
          quantity: Math.max(1, quantity),
        });
      }

      this.saveCart();
    }

    /**
     * Remove a product from the cart entirely.
     * @param {string|number} id
     */
    removeItem(id) {
      const key = String(id);
      this.items = this.items.filter((item) => item.id !== key);
      this.saveCart();
    }

    /**
     * Set a product's quantity directly. Removes the item if the new
     * quantity is zero or less.
     * @param {string|number} id
     * @param {number} quantity
     */
    updateQuantity(id, quantity) {
      const key = String(id);
      const item = this.items.find((i) => i.id === key);
      if (!item) return;

      if (quantity <= 0) {
        this.removeItem(id);
        return;
      }

      item.quantity = quantity;
      this.saveCart();
    }

    /**
     * Read the cart from localStorage.
     * @returns {Array<Object>}
     */
    getCart() {
      try {
        const raw = window.localStorage.getItem(CONFIG.storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (err) {
        this.logError('getCart failed — resetting cart', err);
        return [];
      }
    }

    /**
     * Persist the current cart to localStorage and notify the rest of the
     * page (badge, cart page render) that something changed.
     */
    saveCart() {
      try {
        window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.items));
      } catch (err) {
        this.logError('saveCart failed', err);
      }
      this.updateCartCounter();
      this.renderCartPage();
      document.dispatchEvent(new CustomEvent(CONFIG.events.changed, { detail: { items: this.items } }));
    }

    /**
     * @returns {{subtotal: number, total: number, itemCount: number}}
     */
    calculateTotal() {
      const subtotal = this.items.reduce((sum, item) => sum + (Number(item.price) || 0) * item.quantity, 0);
      const itemCount = this.items.reduce((sum, item) => sum + item.quantity, 0);
      // No separate shipping/tax logic defined yet — total mirrors subtotal
      // until checkout.html (File 8) introduces those rules.
      return { subtotal, total: subtotal, itemCount };
    }

    /**
     * Empty the cart completely.
     */
    clearCart() {
      this.items = [];
      this.saveCart();
    }

    /**
     * Update every `.cart-count` badge on the page (there's one in the
     * navbar today; supports more if added later) with the current item
     * count, hiding it when the cart is empty.
     */
    updateCartCounter() {
      const { itemCount } = this.calculateTotal();
      Utils.qsa(CONFIG.selectors.cartCountBadge).forEach((badge) => {
        badge.textContent = String(itemCount);
        badge.closest('.cart-icon-link')?.setAttribute('aria-label', `View shopping cart, ${itemCount} item${itemCount === 1 ? '' : 's'}`);
        badge.classList.toggle('d-none', itemCount === 0);
      });
    }

    /**
     * Listen for clicks on any `.add-to-cart-btn`, wherever it exists in
     * the document (static or dynamically rendered), and add that
     * product's id to the cart.
     */
    bindAddToCartDelegation() {
      Utils.on(document, 'click', this.handleDocumentClick);
      // Keyboard accessibility: Enter/Space on a focused button already
      // triggers a native click event, so no extra keydown handling is
      // needed here for buttons — only for non-button elements, which
      // this project doesn't use for Add to Cart.
    }

    handleDocumentClick(event) {
      const btn = event.target.closest(CONFIG.selectors.addToCartBtn);
      if (!btn || btn.disabled) return;

      event.preventDefault();
      const id = btn.getAttribute('data-product-id');
      if (!id) {
        this.logError('handleDocumentClick', new Error('Add to Cart button missing data-product-id'));
        return;
      }

      this.addItem(id, 1, this.extractDetailsFromButton(btn));
      this.showAddedFeedback(btn);
    }

    /**
     * Read optional data-product-name / -brand / -price / -image
     * attributes off an Add to Cart button, for static cards (like the
     * homepage's hand-written product cards) that aren't rendered from
     * data/products.json and so wouldn't otherwise be found by id.
     * @param {Element} btn
     * @returns {{name?:string, brand?:string, price?:number, image?:string}|null}
     */
    extractDetailsFromButton(btn) {
      const name = btn.getAttribute('data-product-name');
      const brand = btn.getAttribute('data-product-brand');
      const priceAttr = btn.getAttribute('data-product-price');
      const image = btn.getAttribute('data-product-image');

      if (!name && !brand && !priceAttr && !image) return null;

      return {
        name: name || undefined,
        brand: brand || undefined,
        price: priceAttr !== null ? Number(priceAttr) : undefined,
        image: image || undefined,
      };
    }

    /**
     * Brief, non-blocking visual confirmation on the button itself so the
     * user gets feedback without a disruptive alert().
     * @param {Element} btn
     */
    showAddedFeedback(btn) {
      const original = btn.dataset.originalLabel || btn.textContent.trim();
      btn.dataset.originalLabel = original;
      btn.textContent = 'Added ✓';
      btn.disabled = true;

      window.setTimeout(() => {
        btn.textContent = original;
        btn.disabled = false;
      }, 1200);
    }

    /**
     * Wire up controls that only exist on cart.html (quantity +/-,
     * remove, clear cart). No-ops gracefully on every other page.
     */
    bindCartPageControls() {
      const clearBtn = Utils.qs(CONFIG.selectors.cartClearBtn);
      if (clearBtn) {
        Utils.on(clearBtn, 'click', () => {
          if (window.confirm('Remove all items from your cart?')) {
            this.clearCart();
          }
        });
      }

      const container = Utils.qs(CONFIG.selectors.cartItemsContainer);
      if (!container) return;

      Utils.on(container, 'click', (event) => {
        const removeBtn = event.target.closest('[data-cart-remove]');
        const incBtn = event.target.closest('[data-cart-increase]');
        const decBtn = event.target.closest('[data-cart-decrease]');

        if (removeBtn) {
          this.removeItem(removeBtn.getAttribute('data-cart-remove'));
        } else if (incBtn) {
          const id = incBtn.getAttribute('data-cart-increase');
          const item = this.items.find((i) => i.id === id);
          if (item) this.updateQuantity(id, item.quantity + 1);
        } else if (decBtn) {
          const id = decBtn.getAttribute('data-cart-decrease');
          const item = this.items.find((i) => i.id === id);
          if (item) this.updateQuantity(id, item.quantity - 1);
        }
      });

      Utils.on(container, 'change', (event) => {
        const qtyInput = event.target.closest('[data-cart-quantity]');
        if (!qtyInput) return;
        const id = qtyInput.getAttribute('data-cart-quantity');
        const quantity = Math.max(0, parseInt(qtyInput.value, 10) || 0);
        this.updateQuantity(id, quantity);
      });
    }

    /**
     * Render the cart items list + totals on cart.html. No-ops on every
     * other page (container won't exist there).
     */
    renderCartPage() {
      const container = Utils.qs(CONFIG.selectors.cartItemsContainer);
      if (!container) return;

      const emptyMessage = Utils.qs(CONFIG.selectors.cartEmptyMessage);
      const subtotalEl = Utils.qs(CONFIG.selectors.cartSubtotal);
      const totalEl = Utils.qs(CONFIG.selectors.cartTotal);
      const { subtotal, total } = this.calculateTotal();

      if (subtotalEl) subtotalEl.textContent = Utils.formatPrice(subtotal);
      if (totalEl) totalEl.textContent = Utils.formatPrice(total);

      if (!this.items.length) {
        container.innerHTML = '';
        if (emptyMessage) emptyMessage.classList.remove('d-none');
        return;
      }

      if (emptyMessage) emptyMessage.classList.add('d-none');

      container.innerHTML = this.items.map((item) => `
        <div class="cart-item d-flex align-items-center gap-3 py-3 border-bottom" data-cart-item-id="${Utils.escapeHTML(item.id)}">
          <img src="${Utils.escapeHTML(item.image || 'images/products/placeholder.jpg')}" alt="${Utils.escapeHTML(item.name)}" class="cart-item-img" width="72" height="72">
          <div class="cart-item-details flex-grow-1">
            <p class="cart-item-brand text-muted small mb-0">${Utils.escapeHTML(item.brand)}</p>
            <h3 class="cart-item-name h6 mb-1">${Utils.escapeHTML(item.name)}</h3>
            <p class="cart-item-price fw-semibold mb-0">${Utils.formatPrice(item.price)}</p>
          </div>
          <div class="cart-item-qty d-flex align-items-center gap-2">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-cart-decrease="${Utils.escapeHTML(item.id)}" aria-label="Decrease quantity">−</button>
            <input type="number" min="0" class="form-control form-control-sm text-center cart-qty-input" style="width:3.5rem" value="${item.quantity}" data-cart-quantity="${Utils.escapeHTML(item.id)}" aria-label="Quantity for ${Utils.escapeHTML(item.name)}">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-cart-increase="${Utils.escapeHTML(item.id)}" aria-label="Increase quantity">+</button>
          </div>
          <p class="cart-item-line-total fw-bold mb-0" style="min-width:6rem; text-align:right;">${Utils.formatPrice(item.price * item.quantity)}</p>
          <button type="button" class="btn btn-sm btn-outline-danger" data-cart-remove="${Utils.escapeHTML(item.id)}" aria-label="Remove ${Utils.escapeHTML(item.name)} from cart">
            <i class="bi bi-trash" aria-hidden="true"></i>
          </button>
        </div>`).join('');
    }

    /**
     * Central error logger — keeps failures from surfacing to the user
     * while leaving a clear trail for developers.
     * @param {string} context
     * @param {unknown} error
     */
    logError(context, error) {
      // eslint-disable-next-line no-console
      console.error(`[Siddhi Traders] ${context}:`, error);
    }
  }

  /**
   * ==========================================================================
   * INITIALIZATION
   * ==========================================================================
   */
  const bootstrap = () => {
    try {
      const cartManager = new CartManager();
      cartManager.initialize();
      window.SiddhiTraders = Object.freeze({
        ...(window.SiddhiTraders || {}),
        cart: cartManager,
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders] Failed to bootstrap CartManager:', err);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
