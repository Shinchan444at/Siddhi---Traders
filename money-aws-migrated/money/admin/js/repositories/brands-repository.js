/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/brands-repository.js
 * All database access for the "brands" collection. Identical shape to
 * repositories/categories-repository.js — brands and categories are
 * structurally the same kind of "simple named entity with an image and a
 * status", so the repository pattern is intentionally reused rather than
 * reinvented.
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
 * Subscribe to the active (non-deleted) brand list in realtime,
 * alphabetical by name.
 * @param {(brands: Array<Object>) => void} callback
 * @returns {Function} unsubscribe
 */
export function subscribeToBrands(callback) {
  return subscribeToCollection(COLLECTIONS.brands, (docs) => {
    callback(
      docs
        .filter((b) => b.deleted !== true)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    );
  });
}

/** @returns {Promise<Array<Object>>} active (non-deleted) brands. */
export async function getAllBrands() {
  const docs = await getAllDocs(COLLECTIONS.brands);
  return docs.filter((b) => b.deleted !== true);
}

/**
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export function getBrandById(id) {
  return getDocById(COLLECTIONS.brands, id);
}

/**
 * @param {Object} data
 * @returns {Promise<string>} new brand id
 */
export function addBrand(data) {
  return addDocument(COLLECTIONS.brands, { ...data, deleted: false, deletedAt: null, deletedBy: null });
}

/**
 * @param {string} id
 * @param {Object} data
 */
export function updateBrand(id, data) {
  return updateDocument(COLLECTIONS.brands, id, data);
}

/**
 * Soft-delete a brand.
 * @param {string} id
 * @param {string} adminEmail
 */
export function softDeleteBrand(id, adminEmail) {
  return updateDocument(COLLECTIONS.brands, id, {
    deleted: true,
    deletedAt: new Date(),
    deletedBy: adminEmail,
  });
}
