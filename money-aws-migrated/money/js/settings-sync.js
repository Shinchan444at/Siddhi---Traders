/**
 * ==========================================================================
 * SIDDHI TRADERS — settings-sync.js
 * Applies store settings (js/repositories/settings-repository.js) to the
 * existing static contact/footer markup on every customer page — phone
 * links, email links, business hours text, and the WhatsApp social link.
 * Pure content sync: no markup, classes, or layout are added or changed,
 * only text/href on elements that already exist (matched by their
 * existing, stable selectors — tel:/mailto: links and the
 * [aria-label="Business hours"] span already present in the navbar).
 *
 * Deliberately conservative: fields without a reliable existing selector
 * (e.g. the street address, which isn't individually marked up) are left
 * as their original static text rather than risk mismatched replacement.
 * ==========================================================================
 */
'use strict';

import { getStoreSettings } from './repositories/settings-repository.js';

function applySettingsToDom(settings) {
  // Phone links (top contact bar + footer)
  document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
    link.setAttribute('href', `tel:${settings.phone.replace(/[^0-9+]/g, '')}`);
    // Preserve any icon inside the link; only replace the trailing text node.
    const textNode = Array.from(link.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (textNode) textNode.textContent = ` ${settings.phone}`;
  });

  // Email links (top contact bar + footer)
  document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
    link.setAttribute('href', `mailto:${settings.email}`);
    const textNode = Array.from(link.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (textNode) textNode.textContent = settings.email;
  });

  // Business hours (top contact bar)
  document.querySelectorAll('[aria-label="Business hours"]').forEach((el) => {
    const textNode = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (textNode) textNode.textContent = ` ${settings.businessHours}`;
  });

  // WhatsApp social icon links
  if (settings.whatsapp) {
    const waNumber = settings.whatsapp.replace(/[^0-9]/g, '');
    document.querySelectorAll('a[aria-label*="WhatsApp" i]').forEach((link) => {
      link.setAttribute('href', `https://wa.me/${waNumber}`);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
    });
  }

  // Facebook / Instagram social links, only if configured in Settings.
  if (settings.socialFacebook) {
    document.querySelectorAll('a[aria-label*="Facebook" i]').forEach((link) => {
      link.setAttribute('href', settings.socialFacebook);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
    });
  }
  if (settings.socialInstagram) {
    document.querySelectorAll('a[aria-label*="Instagram" i]').forEach((link) => {
      link.setAttribute('href', settings.socialInstagram);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
    });
  }

  // Footer copyright store name + owner line, if present.
  const copyrightEl = document.querySelector('.footer-copyright');
  if (copyrightEl && settings.storeName) {
    copyrightEl.innerHTML = copyrightEl.innerHTML.replace(/Siddhi Traders/g, settings.storeName);
  }
}

async function init() {
  try {
    const settings = await getStoreSettings();
    applySettingsToDom(settings);
  } catch (err) {
    // Non-fatal: the page already has sensible static fallback content.
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders] settings-sync failed (non-fatal):', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
