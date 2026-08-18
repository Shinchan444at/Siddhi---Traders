/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/categories-repository.js
 * All database access for the "categories" collection. Follows the same
 * shape as products-repository.js: realtime subscribe (filtering soft-
 * deleted docs), one-off reads, add/update, and soft delete. No Firebase
 * SDK usage here — everything routes through services/api-service.js.
 * ==========================================================================
 */

import { COLLECTIONS } from '../../../js/aws-config.js';
import {
  getAllDocs,
  getDocById,
  addDocument,
  updateDocument,
  subscribeToCollection,
} from '../services/api-service.js';

/**
 * Subscribe to the active (non-deleted) category list in realtime,
 * alphabetical by name.
 * @param {(categories: Array<Object>) => void} callback
 * @returns {Function} unsubscribe
 */
export function subscribeToCategories(callback) {
  return subscribeToCollection(COLLECTIONS.categories, (docs) => {
    callback(
      docs
        .filter((c) => c.deleted !== true)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    );
  });
}

/** @returns {Promise<Array<Object>>} active (non-deleted) categories. */
export async function getAllCategories() {
  const docs = await getAllDocs(COLLECTIONS.categories);
  return docs.filter((c) => c.deleted !== true);
}

/**
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export function getCategoryById(id) {
  return getDocById(COLLECTIONS.categories, id);
}

/**
 * @param {Object} data
 * @returns {Promise<string>} new category id
 */
export function addCategory(data) {
  return addDocument(COLLECTIONS.categories, { ...data, deleted: false, deletedAt: null, deletedBy: null });
}

/**
 * @param {string} id
 * @param {Object} data
 */
export function updateCategory(id, data) {
  return updateDocument(COLLECTIONS.categories, id, data);
}

/**
 * Soft-delete a category.
 * @param {string} id
 * @param {string} adminEmail
 */
export function softDeleteCategory(id, adminEmail) {
  return updateDocument(COLLECTIONS.categories, id, {
    deleted: true,
    deletedAt: new Date(),
    deletedBy: adminEmail,
  });
}
