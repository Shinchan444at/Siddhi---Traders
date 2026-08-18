/**
 * ==========================================================================
 * SIDDHI TRADERS — js/repositories/settings-repository.js
 * Read-only Firestore access for the single settings/store document.
 * One-time, cached read. Falls back to the store's original hardcoded
 * defaults if the settings document doesn't exist yet (e.g. before the
 * admin has saved anything on the Settings page), so the site never
 * shows blank contact info.
 * ==========================================================================
 */

import { COLLECTIONS } from '../aws-config.js';
import { getDocById } from '../api-service.js';

const SETTINGS_DOC_ID = 'store';

const DEFAULT_SETTINGS = Object.freeze({
  storeName: 'Siddhi Traders',
  phone: '+919919215455',
  whatsapp: '919919215455',
  email: 'suryanshg2680@gmail.com',
  address: 'Shivaji Nagar, Bagha Baba Road, Rustampur, Gorakhpur, Uttar Pradesh 273016',
  businessHours: '9:00 AM - 8:00 PM, Open Every Day',
  deliveryCharge: 0,
  currency: 'INR',
  socialFacebook: '',
  socialInstagram: '',
  logo: '',
});

let cachedSettings = null;

/**
 * @returns {Promise<Object>} store settings, merged over safe defaults so
 *   every field is always present even if the admin hasn't set it yet.
 */
export async function getStoreSettings() {
  if (cachedSettings) return cachedSettings;

  try {
    const doc = await getDocById(COLLECTIONS.settings, SETTINGS_DOC_ID);
    cachedSettings = { ...DEFAULT_SETTINGS, ...(doc || {}) };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders] Failed to load store settings, using defaults:', err);
    cachedSettings = { ...DEFAULT_SETTINGS };
  }

  return cachedSettings;
}
