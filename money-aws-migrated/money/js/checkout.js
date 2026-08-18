/**
 * ==========================================================================
 * SIDDHI TRADERS — checkout.js
 * Page-specific logic for checkout.html: renders a read-only order summary
 * from the cart, validates the customer details form, and builds a
 * "Place Order on WhatsApp" deep link with the full order encoded as a
 * pre-filled message to the store's WhatsApp number.
 *
 * Now a native ES module: the store's WhatsApp number and delivery charge
 * come from Firestore via js/repositories/settings-repository.js instead
 * of being hardcoded — set once on the admin Settings page, reflected
 * here automatically. Depends on CartManager (cart.js) already being
 * initialized via window.SiddhiTraders.
 *
 * Vanilla ES6+. Bootstrap 5 compatible.
 * ==========================================================================
 */
'use strict';

import { getStoreSettings } from './repositories/settings-repository.js';

(() => {
  const CONFIG = Object.freeze({
    selectors: Object.freeze({
      form: '#checkout-form',
      name: '#checkout-name',
      phone: '#checkout-phone',
      address: '#checkout-address',
      paymentRadios: 'input[name="payment-method"]',
      orderSummary: '#checkout-order-summary',
      orderTotal: '#checkout-order-total',
      emptyMessage: '#checkout-empty-message',
      formWrapper: '#checkout-form-wrapper',
      submitBtn: '#place-order-whatsapp-btn',
    }),
    maxWaitMs: 4000,
    pollMs: 50,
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
    formatPrice(value) {
      const num = Number(value) || 0;
      return `\u20B9${num.toLocaleString('en-IN')}`;
    },
  };

  class CheckoutPage {
    constructor() {
      this.els = {};
      Object.entries(CONFIG.selectors).forEach(([key, selector]) => {
        this.els[key] = key === 'paymentRadios' ? Utils.qsa(selector) : Utils.qs(selector);
      });
      this.cartManager = null;
      this.settings = null;
    }

    async initialize() {
      if (!this.els.form) return; // Not on checkout.html

      try {
        const [cartManager, settings] = await Promise.all([this.waitForCart(), getStoreSettings()]);
        this.cartManager = cartManager;
        this.settings = settings;
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[Siddhi Traders] CheckoutPage.initialize failed:', err);
        return;
      }

      this.renderOrderSummary();
      Utils.on(this.els.form, 'submit', (event) => this.handleSubmit(event));
    }

    /**
     * cart.js bootstraps asynchronously on DOMContentLoaded. This polls
     * briefly for window.SiddhiTraders.cart before rendering the summary.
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

    /**
     * Render the read-only list of cart items and the total, or show the
     * empty-cart state and disable the form if there's nothing to order.
     */
    renderOrderSummary() {
      const items = this.cartManager.getCart();
      const { subtotal } = this.cartManager.calculateTotal();
      const deliveryCharge = Number(this.settings?.deliveryCharge) || 0;
      const total = subtotal + deliveryCharge;

      if (this.els.orderSummary) {
        if (!items.length) {
          this.els.orderSummary.innerHTML = '';
        } else {
          const itemLines = items.map((item) => `
            <div class="d-flex justify-content-between py-2 border-bottom">
              <span>${this.escapeHTML(item.name)} <span class="text-muted">x${item.quantity}</span></span>
              <span class="fw-semibold">${Utils.formatPrice(item.price * item.quantity)}</span>
            </div>`).join('');

          const deliveryLine = deliveryCharge > 0 ? `
            <div class="d-flex justify-content-between py-2 border-bottom">
              <span class="text-muted">Delivery</span>
              <span class="fw-semibold">${Utils.formatPrice(deliveryCharge)}</span>
            </div>` : '';

          this.els.orderSummary.innerHTML = itemLines + deliveryLine;
        }
      }

      if (this.els.orderTotal) this.els.orderTotal.textContent = Utils.formatPrice(total);

      const isEmpty = !items.length;
      if (this.els.emptyMessage) this.els.emptyMessage.classList.toggle('d-none', !isEmpty);
      if (this.els.formWrapper) this.els.formWrapper.classList.toggle('d-none', isEmpty);

      this.subtotal = subtotal;
      this.deliveryCharge = deliveryCharge;
      this.total = total;
    }

    escapeHTML(str) {
      const div = document.createElement('div');
      div.textContent = String(str ?? '');
      return div.innerHTML;
    }

    handleSubmit(event) {
      event.preventDefault();

      const form = this.els.form;
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const items = this.cartManager.getCart();
      if (!items.length) return;

      const name = this.els.name.value.trim();
      const phone = this.els.phone.value.trim();
      const address = this.els.address.value.trim();
      const paymentEl = this.els.paymentRadios.find((r) => r.checked);
      const paymentLabel = paymentEl ? (paymentEl.dataset.label || paymentEl.value) : 'Not specified';

      const message = this.buildWhatsAppMessage({
        name, phone, address, paymentLabel, items, deliveryCharge: this.deliveryCharge, total: this.total,
      });
      const whatsAppNumber = (this.settings?.whatsapp || '919919215455').replace(/[^0-9]/g, '');
      const url = `https://wa.me/${whatsAppNumber}?text=${encodeURIComponent(message)}`;

      window.open(url, '_blank', 'noopener');
    }

    /**
     * Build the plain-text order message sent via WhatsApp.
     * @param {{name:string, phone:string, address:string, paymentLabel:string, items:Array<Object>, deliveryCharge:number, total:number}} order
     * @returns {string}
     */
    buildWhatsAppMessage({ name, phone, address, paymentLabel, items, deliveryCharge, total }) {
      const lines = [
        'New Order — Siddhi Traders',
        '',
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Address: ${address}`,
        `Payment Method: ${paymentLabel}`,
        '',
        'Items:',
        ...items.map((item, i) => `${i + 1}. ${item.name} x${item.quantity} — ${Utils.formatPrice(item.price * item.quantity)}`),
        '',
        ...(deliveryCharge > 0 ? [`Delivery: ${Utils.formatPrice(deliveryCharge)}`] : []),
        `Total: ${Utils.formatPrice(total)}`,
      ];
      return lines.join('\n');
    }
  }

  const bootstrap = () => {
    const page = new CheckoutPage();
    page.initialize();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
