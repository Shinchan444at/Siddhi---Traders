/**
 * ==========================================================================
 * SIDDHI TRADERS — ui.js
 * Small, page-specific UI behaviors that don't belong in app.js (global
 * chrome), products.js/search.js (catalog), or cart.js (cart). Currently
 * covers the contact.html form. Add future one-off page interactions here
 * rather than creating a new script file per page.
 *
 * Vanilla ES6+. No dependencies. Bootstrap 5 compatible.
 * ==========================================================================
 */
'use strict';

(() => {
  /**
   * ==========================================================================
   * CONFIG
   * ==========================================================================
   */
  const CONFIG = Object.freeze({
    // Store's WhatsApp number in international format, digits only.
    whatsappNumber: '919919215455',
    selectors: Object.freeze({
      contactForm: '#contact-form',
      contactSuccess: '#contact-form-success',
      nameInput: '#contact-name',
      phoneInput: '#contact-phone',
      emailInput: '#contact-email',
      subjectInput: '#contact-subject',
      messageInput: '#contact-message',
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
    on(target, type, handler, options = {}) {
      if (!target) return;
      target.addEventListener(type, handler, options);
    },
  };

  /**
   * ==========================================================================
   * UI MANAGER
   * ==========================================================================
   */
  class UIManager {
    /**
     * Public entry point. Safe to call once, after DOMContentLoaded.
     */
    initialize() {
      try {
        this.initContactForm();
      } catch (err) {
        this.logError('UIManager.initialize failed', err);
      }
    }

    /**
     * Wire up contact.html's form: validate, then hand off to WhatsApp
     * with a pre-filled message (same no-backend-yet pattern used by
     * checkout.js for orders).
     */
    initContactForm() {
      const form = Utils.qs(CONFIG.selectors.contactForm);
      if (!form) return; // Not on the contact page — no-op.

      Utils.on(form, 'submit', (event) => {
        event.preventDefault();

        if (!form.checkValidity()) {
          form.classList.add('was-validated');
          return;
        }

        const message = this.buildWhatsAppMessage();
        const url = `https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;

        window.open(url, '_blank', 'noopener');

        const successAlert = Utils.qs(CONFIG.selectors.contactSuccess);
        if (successAlert) successAlert.classList.remove('d-none');

        form.reset();
        form.classList.remove('was-validated');
      });
    }

    /**
     * Build the plain-text WhatsApp message from the contact form fields.
     * @returns {string}
     */
    buildWhatsAppMessage() {
      const name = Utils.qs(CONFIG.selectors.nameInput)?.value.trim() || '';
      const phone = Utils.qs(CONFIG.selectors.phoneInput)?.value.trim() || '';
      const email = Utils.qs(CONFIG.selectors.emailInput)?.value.trim() || '';
      const subject = Utils.qs(CONFIG.selectors.subjectInput)?.value.trim() || '';
      const message = Utils.qs(CONFIG.selectors.messageInput)?.value.trim() || '';

      const lines = [
        'New Contact Message - Siddhi Traders Website',
        '',
        `Name: ${name}`,
        `Phone: ${phone}`,
      ];

      if (email) lines.push(`Email: ${email}`);

      lines.push('', `Subject: ${subject}`, '', message);

      return lines.join('\n');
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
      const uiManager = new UIManager();
      uiManager.initialize();
      window.SiddhiTraders = Object.freeze({
        ...(window.SiddhiTraders || {}),
        ui: uiManager,
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders] Failed to bootstrap UIManager:', err);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();