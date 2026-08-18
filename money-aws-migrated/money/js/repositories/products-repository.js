/**
 * ==========================================================================
 * SIDDHI TRADERS — js/repositories/products-repository.js
 * All Firestore access for products, from the customer site's side. Only
 * `status: "published"` and non-deleted products are ever returned —
 * draft/hidden/archived/deleted products are invisible to shoppers.
 *
 * Caching: this module holds the current product list in memory
 * (`cachedProducts`) and multiplexes ONE realtime Firestore listener
 * across every caller on the page. Whether products.js, search.js, and
 * cart.js all run on the same page (they do, e.g. on products.html),
 * they share this single subscription instead of each opening their own
 * — satisfying "avoid duplicate Firestore reads" for the common case.
 * ==========================================================================
 */

import { COLLECTIONS } from '../aws-config.js';
import { getAllDocs, getDocById, subscribeToCollection } from '../api-service.js';

let cachedProducts = null;
let activeUnsubscribe = null;
const subscribers = new Set();

function isVisible(product) {
  return product.status === 'published' && product.deleted !== true;
}

function notifySubscribers() {
  subscribers.forEach((cb) => cb(cachedProducts));
}

/**
 * Subscribe to the live, published product catalog. Realtime is used
 * here (rather than a one-time read) because catalog browsing pages
 * genuinely benefit from admin edits (price/stock/status) appearing
 * immediately, without a refresh.
 * @param {(products: Array<Object>) => void} callback
 * @returns {Function} unsubscribe
 */
export function subscribeToPublishedProducts(callback) {
  subscribers.add(callback);
  if (cachedProducts) callback(cachedProducts); // replay current data to a late subscriber

  if (!activeUnsubscribe) {
    activeUnsubscribe = subscribeToCollection(COLLECTIONS.products, (docs) => {
      cachedProducts = docs.filter(isVisible);
      notifySubscribers();
    });
  }

  return () => {
    subscribers.delete(callback);
    if (subscribers.size === 0 && activeUnsubscribe) {
      activeUnsubscribe();
      activeUnsubscribe = null;
      cachedProducts = null;
    }
  };
}

/**
 * One-time read of the published catalog. Reuses the in-memory cache if
 * a realtime subscription (or a prior call to this function) already
 * populated it — callers that just need a lookup (e.g. cart enrichment)
 * don't need their own realtime listener.
 * @returns {Promise<Array<Object>>}
 */
export async function getPublishedProducts() {
  if (cachedProducts) return cachedProducts;
  const docs = await getAllDocs(COLLECTIONS.products);
  cachedProducts = docs.filter(isVisible);
  return cachedProducts;
}

/**
 * Fetch a single product by its Firestore document id. Returns it
 * regardless of status/deleted state — the caller (product-detail page)
 * decides how to handle a non-published product, since "not found" vs
 * "not currently available" may be shown differently.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getProductById(id) {
  if (cachedProducts) {
    const cached = cachedProducts.find((p) => String(p.id) === String(id));
    if (cached) return cached;
  }
  return getDocById(COLLECTIONS.products, id);
}
