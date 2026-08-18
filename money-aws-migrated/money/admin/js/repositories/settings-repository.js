/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/settings-repository.js
 * Database access for the single-document "settings" collection (the
 * document id is always "store"). Unlike products/categories/brands,
 * there's no list, no soft delete, no add — just read and save.
 * ==========================================================================
 */

import { COLLECTIONS } from '../../../js/aws-config.js';
import { subscribeToDocument, setDocument, getDocById } from '../services/api-service.js';

const SETTINGS_DOC_ID = 'store';

/** @returns {Promise<Object|null>} */
export function getSettings() {
  return getDocById(COLLECTIONS.settings, SETTINGS_DOC_ID);
}

/**
 * @param {(settings: Object|null) => void} callback
 * @returns {Function} unsubscribe
 */
export function subscribeToSettings(callback) {
  return subscribeToDocument(COLLECTIONS.settings, SETTINGS_DOC_ID, callback);
}

/**
 * @param {Object} data
 */
export function saveSettings(data) {
  return setDocument(COLLECTIONS.settings, SETTINGS_DOC_ID, data, true);
}
