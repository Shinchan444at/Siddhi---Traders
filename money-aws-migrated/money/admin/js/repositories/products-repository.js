/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/products-repository.js
 * All database access for the "products" collection. Feature modules
 * never call firestore-service directly for products, and never
 * reference the "products" collection name as a string. This repository,
 * in turn, never imports the Firebase SDK directly — every operation
 * goes through services/api-service.js, per the established
 * layering (services = Firebase SDK, repositories = collection-specific
 * access, features = business logic).
 *
 * Soft delete: products are never hard-deleted from Firestore. Deleting
 * sets `deleted: true` + `deletedAt`/`deletedBy`; subscribeToProducts()
 * filters those out so the UI never sees them, while the data remains
 * recoverable directly in Firestore if needed.
 * ==========================================================================
 */

import { COLLECTIONS } from '../../../js/aws-config.js';
import {
  getAllDocs,
  getDocById,
  addDocument,
  updateDocument,
  subscribeToCollection,
  queryByField,
  batchUpdateDocuments,
} from '../services/api-service.js';

/**
 * Subscribe to the active (non-deleted) product catalog in realtime,
 * newest first.
 * @param {(products: Array<Object>) => void} callback
 * @returns {Function} unsubscribe
 */
export function subscribeToProducts(callback) {
  return subscribeToCollection(
    COLLECTIONS.products,
    (docs) => callback(docs.filter((p) => p.deleted !== true)),
    { orderByField: 'createdAt', direction: 'desc' }
  );
}

/** @returns {Promise<Array<Object>>} active (non-deleted) products. */
export async function getAllProducts() {
  const docs = await getAllDocs(COLLECTIONS.products);
  return docs.filter((p) => p.deleted !== true);
}

/**
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export function getProductById(id) {
  return getDocById(COLLECTIONS.products, id);
}

/**
 * Check whether a SKU is already in use by another active product.
 * @param {string} sku
 * @param {string} [excludeId] - the current product's id, when editing.
 * @returns {Promise<boolean>}
 */
export async function skuExists(sku, excludeId = null) {
  if (!sku) return false;
  const matches = await queryByField(COLLECTIONS.products, 'sku', sku);
  return matches.some((p) => p.id !== excludeId && p.deleted !== true);
}

/**
 * @param {Object} data
 * @returns {Promise<string>} new product id
 */
export function addProduct(data) {
  return addDocument(COLLECTIONS.products, { ...data, deleted: false, deletedAt: null, deletedBy: null });
}

/**
 * @param {string} id
 * @param {Object} data
 */
export function updateProduct(id, data) {
  return updateDocument(COLLECTIONS.products, id, data);
}

/**
 * Soft-delete a single product.
 * @param {string} id
 * @param {string} adminEmail
 */
export function softDeleteProduct(id, adminEmail) {
  return updateDocument(COLLECTIONS.products, id, {
    deleted: true,
    deletedAt: new Date(),
    deletedBy: adminEmail,
  });
}

/**
 * Apply the same field update to many products at once (bulk actions:
 * publish/hide/archive/feature/unfeature). One atomic batch write.
 * @param {Array<string>} ids
 * @param {Object} data
 * @param {string} adminEmail
 */
export function bulkUpdateProducts(ids, data, adminEmail) {
  return batchUpdateDocuments(COLLECTIONS.products, ids, { ...data, updatedBy: adminEmail });
}

/**
 * Soft-delete many products at once.
 * @param {Array<string>} ids
 * @param {string} adminEmail
 */
export function bulkSoftDeleteProducts(ids, adminEmail) {
  return batchUpdateDocuments(COLLECTIONS.products, ids, {
    deleted: true,
    deletedAt: new Date(),
    deletedBy: adminEmail,
  });
}
