/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/stock-history-repository.js
 * All database access for the "stockHistory" collection. Every stock
 * change made through the Products feature (creation, manual edit, bulk
 * action) writes one entry here — a durable audit trail independent of
 * the human-readable Recent Activity feed.
 * ==========================================================================
 */

import { COLLECTIONS } from '../../../js/aws-config.js';
import { addDocument, subscribeToCollection, queryByField } from '../services/api-service.js';

/**
 * Record a stock change.
 * @param {{productId: string, productName: string, previousStock: number, newStock: number, reason: string, changedBy: string}} entry
 */
export function addStockHistoryEntry(entry) {
  return addDocument(COLLECTIONS.stockHistory, {
    ...entry,
    change: entry.newStock - entry.previousStock,
  });
}

/**
 * Subscribe to the most recent stock-history entries across all products.
 * @param {(entries: Array<Object>) => void} callback
 * @param {number} [count=20]
 * @returns {Function} unsubscribe
 */
export function subscribeToRecentStockHistory(callback, count = 20) {
  return subscribeToCollection(COLLECTIONS.stockHistory, callback, {
    orderByField: 'createdAt',
    direction: 'desc',
    limitCount: count,
  });
}

/**
 * @param {string} productId
 * @returns {Promise<Array<Object>>}
 */
export function getStockHistoryForProduct(productId) {
  return queryByField(COLLECTIONS.stockHistory, 'productId', productId);
}
