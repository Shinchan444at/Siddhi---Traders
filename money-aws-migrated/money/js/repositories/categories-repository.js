/**
 * ==========================================================================
 * SIDDHI TRADERS — js/repositories/categories-repository.js
 * Read-only Firestore access for categories, customer side. One-time,
 * cached read — category lists change rarely, so a realtime listener
 * wouldn't add real value here (unlike products).
 * ==========================================================================
 */

import { COLLECTIONS } from '../aws-config.js';
import { getAllDocs } from '../api-service.js';

let cachedCategories = null;

function isVisible(category) {
  return category.deleted !== true && (category.status || 'active') === 'active';
}

/**
 * @returns {Promise<Array<Object>>} active, non-deleted categories.
 */
export async function getActiveCategories() {
  if (cachedCategories) return cachedCategories;
  const docs = await getAllDocs(COLLECTIONS.categories);
  cachedCategories = docs.filter(isVisible).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return cachedCategories;
}
