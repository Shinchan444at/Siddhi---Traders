/**
 * ==========================================================================
 * SIDDHI TRADERS — js/repositories/brands-repository.js
 * Read-only Firestore access for brands, customer side. Mirrors
 * categories-repository.js — same entity shape, same caching approach.
 * ==========================================================================
 */

import { COLLECTIONS } from '../aws-config.js';
import { getAllDocs } from '../api-service.js';

let cachedBrands = null;

function isVisible(brand) {
  return brand.deleted !== true && (brand.status || 'active') === 'active';
}

/**
 * @returns {Promise<Array<Object>>} active, non-deleted brands.
 */
export async function getActiveBrands() {
  if (cachedBrands) return cachedBrands;
  const docs = await getAllDocs(COLLECTIONS.brands);
  cachedBrands = docs.filter(isVisible).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return cachedBrands;
}
