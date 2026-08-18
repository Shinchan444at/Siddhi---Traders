/**
 * ==========================================================================
 * SIDDHI TRADERS — product-detail.js
 * Page-specific logic for product.html: reads ?id= from the URL, loads
 * that product directly from Firestore (js/repositories/
 * products-repository.js — no more waiting on ProductManager/CartManager
 * to finish their own catalog loads), renders details + related
 * products, and wires the quantity selector + Add to Cart action.
 *
 * Visibility rule: only `status: "published"` products are shown to
 * customers. A product that exists but is draft/hidden/archived (or
 * doesn't exist / was deleted) renders the same "not found" state —
 * customers have no way to distinguish "never existed" from
 * "temporarily unavailable", which is the correct behavior here.
 *
 * Now a native ES module. Depends on CartManager (cart.js) for adding to
 * cart — waits briefly for window.SiddhiTraders.cart the same way it
 * previously waited for ProductManager, since cart.js still bootstraps
 * independently on DOMContentLoaded.
 * ==========================================================================
 */
'use strict';

import { getProductById, getPublishedProducts } from './repositories/products-repository.js';

const CONFIG = Object.freeze({
  selectors: Object.freeze({
    root: '#product-detail',
    loading: '#product-detail-loading',
    notFound: '#product-not-found',
    image: '#pd-image',
    brand: '#pd-brand',
    name: '#pd-name',
    ratingStars: '#pd-rating-stars',
    ratingValue: '#pd-rating-value',
    price: '#pd-price',
    oldPrice: '#pd-old-price',
    stockStatus: '#pd-stock-status',
    description: '#pd-description',
    quantityInput: '#pd-quantity-input',
    quantityDecrease: '#pd-quantity-decrease',
    quantityIncrease: '#pd-quantity-increase',
    addToCartBtn: '#pd-add-to-cart-btn',
    breadcrumbCategory: '#pd-breadcrumb-category',
    breadcrumbName: '#pd-breadcrumb-name',
    relatedContainer: '#pd-related-products',
    relatedSection: '#pd-related-section',
  }),
  relatedLimit: 4,
  maxWaitMs: 4000,
  pollMs: 50,
});

const Utils = {
  qs(selector, context = document) {
    return context.querySelector(selector);
  },
  on(target, type, handler, options = {}) {
    if (!target) return;
    target.addEventListener(type, handler, options);
  },
  formatPrice(value) {
    const num = Number(value) || 0;
    return `\u20B9${num.toLocaleString('en-IN')}`;
  },
};

class ProductDetailPage {
  constructor() {
    this.els = {};
    Object.entries(CONFIG.selectors).forEach(([key, selector]) => {
      this.els[key] = Utils.qs(selector);
    });
    this.product = null;
    this.quantity = 1;
  }

  async initialize() {
    if (!this.els.root) return; // Not on product.html

    try {
      const id = new URLSearchParams(window.location.search).get('id');
      const [product, cartManager] = await Promise.all([
        id ? getProductById(id) : Promise.resolve(null),
        this.waitForCart(),
      ]);

      this.cartManager = cartManager;

      // Only a published product is visible to customers — draft/hidden/
      // archived/deleted/missing all render the same "not found" state.
      this.product = product && product.status === 'published' ? product : null;

      if (this.els.loading) this.els.loading.classList.add('d-none');

      if (!this.product) {
        if (this.els.notFound) this.els.notFound.classList.remove('d-none');
        return;
      }

      this.render();
      this.bindQuantityControls();
      this.bindAddToCart();
      await this.renderRelatedProducts();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders] ProductDetailPage.initialize failed:', err);
      if (this.els.loading) this.els.loading.classList.add('d-none');
      if (this.els.notFound) this.els.notFound.classList.remove('d-none');
    }
  }

  /**
   * cart.js bootstraps independently on DOMContentLoaded. This polls
   * briefly for window.SiddhiTraders.cart before this page tries to use
   * it for Add to Cart.
   * @returns {Promise<Object>}
   */
  waitForCart() {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const check = () => {
        const st = window.SiddhiTraders;
        if (st && st.cart) {
          resolve(st.cart);
          return;
        }
        if (Date.now() - start > CONFIG.maxWaitMs) {
          reject(new Error('Timed out waiting for CartManager'));
          return;
        }
        window.setTimeout(check, CONFIG.pollMs);
      };
      check();
    });
  }

  render() {
    const { name, brand, category, price, discountPrice, rating, stock, description, image, imageUrl, id } = this.product;
    const hasDiscount = Number(discountPrice) > 0 && Number(discountPrice) < Number(price);
    const displayPrice = hasDiscount ? discountPrice : price;
    const inStock = Number(stock) > 0;

    document.title = `${name} | Siddhi Traders`;

    if (this.els.image) {
      this.els.image.src = imageUrl || image || 'images/products/placeholder.jpg';
      this.els.image.alt = name;
    }
    if (this.els.brand) this.els.brand.textContent = brand;
    if (this.els.name) this.els.name.textContent = name;
    if (this.els.ratingStars) this.els.ratingStars.innerHTML = this.starsMarkup(rating);
    if (this.els.ratingValue) this.els.ratingValue.textContent = rating;
    if (this.els.price) this.els.price.textContent = Utils.formatPrice(displayPrice);
    if (this.els.oldPrice) {
      if (hasDiscount) {
        this.els.oldPrice.textContent = Utils.formatPrice(price);
        this.els.oldPrice.classList.remove('d-none');
      } else {
        this.els.oldPrice.classList.add('d-none');
      }
    }
    if (this.els.stockStatus) {
      this.els.stockStatus.textContent = inStock ? `In Stock (${stock} available)` : 'Out of Stock';
      this.els.stockStatus.classList.toggle('text-success', inStock);
      this.els.stockStatus.classList.toggle('text-danger', !inStock);
    }
    if (this.els.description) this.els.description.textContent = description || '';
    if (this.els.breadcrumbCategory) {
      this.els.breadcrumbCategory.textContent = category;
      this.els.breadcrumbCategory.setAttribute('href', `products.html?category=${encodeURIComponent(category)}`);
    }
    if (this.els.breadcrumbName) this.els.breadcrumbName.textContent = name;

    if (this.els.quantityInput) {
      this.els.quantityInput.max = stock || 99;
      this.els.quantityInput.value = 1;
    }
    if (this.els.addToCartBtn) {
      this.els.addToCartBtn.disabled = !inStock;
      this.els.addToCartBtn.setAttribute('data-product-id', String(id));
    }
  }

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
  }

  bindQuantityControls() {
    const { quantityInput, quantityDecrease, quantityIncrease } = this.els;
    const stock = Number(this.product.stock) || 99;
    const clamp = (val) => Math.max(1, Math.min(stock, val));

    Utils.on(quantityDecrease, 'click', () => {
      this.quantity = clamp(this.quantity - 1);
      if (quantityInput) quantityInput.value = this.quantity;
    });
    Utils.on(quantityIncrease, 'click', () => {
      this.quantity = clamp(this.quantity + 1);
      if (quantityInput) quantityInput.value = this.quantity;
    });
    Utils.on(quantityInput, 'change', () => {
      this.quantity = clamp(parseInt(quantityInput.value, 10) || 1);
      quantityInput.value = this.quantity;
    });
  }

  bindAddToCart() {
    const btn = this.els.addToCartBtn;
    if (!btn) return;

    Utils.on(btn, 'click', () => {
      if (btn.disabled) return;
      this.cartManager.addItem(this.product.id, this.quantity);

      const original = btn.dataset.originalLabel || btn.textContent.trim();
      btn.dataset.originalLabel = original;
      btn.textContent = 'Added ✓';
      btn.disabled = true;
      window.setTimeout(() => {
        btn.textContent = original;
        btn.disabled = false;
      }, 1200);
    });
  }

  async renderRelatedProducts() {
    const container = this.els.relatedContainer;
    if (!container) return;

    const catalog = await getPublishedProducts();
    const related = catalog
      .filter((p) => p.category === this.product.category && String(p.id) !== String(this.product.id))
      .slice(0, CONFIG.relatedLimit);

    if (!related.length) {
      if (this.els.relatedSection) this.els.relatedSection.classList.add('d-none');
      return;
    }

    container.innerHTML = related.map((p) => this.createRelatedCard(p)).join('');
  }

  createRelatedCard(product) {
    const { id, name, brand, price, discountPrice, rating, stock, image, imageUrl } = product;
    const hasDiscount = Number(discountPrice) > 0 && Number(discountPrice) < Number(price);
    const displayPrice = hasDiscount ? discountPrice : price;
    const outOfStock = !(Number(stock) > 0);
    const imgSrc = imageUrl || image || 'images/products/placeholder.jpg';

    return `
      <div class="col">
        <article class="product-card card h-100 border-0 shadow-sm" data-product-id="${id}">
          ${hasDiscount ? '<span class="product-discount-badge">Sale</span>' : ''}
          <img src="${imgSrc}" class="card-img-top product-img" alt="${name}" loading="lazy">
          <div class="card-body d-flex flex-column">
            <p class="product-brand text-muted mb-1">${brand}</p>
            <h3 class="product-name card-title h6">
              <a href="product.html?id=${encodeURIComponent(id)}" class="text-decoration-none text-reset stretched-link">${name}</a>
            </h3>
            <div class="product-rating mb-2">${this.starsMarkup(rating)} <span class="rating-value ms-1">${rating}</span></div>
            <p class="product-price fw-bold mt-auto mb-1">
              ${Utils.formatPrice(displayPrice)}
              ${hasDiscount ? `<span class="product-price-old">${Utils.formatPrice(price)}</span>` : ''}
            </p>
            <button type="button" class="btn btn-primary add-to-cart-btn w-100" data-product-id="${id}" ${outOfStock ? 'disabled' : ''}>
              Add to Cart
            </button>
          </div>
        </article>
      </div>`;
  }
}

const bootstrap = () => {
  const page = new ProductDetailPage();
  page.initialize();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
