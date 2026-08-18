/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — utils/sku.js
 * Generates a readable, likely-unique starting SKU from a product's name
 * and category, so the form field is never blank — the admin can still
 * edit it before saving. Uniqueness is enforced separately, at save time,
 * by the products repository (checkSkuExists).
 * ==========================================================================
 */

/**
 * @param {string} name
 * @param {string} [category]
 * @returns {string} e.g. "INT-ROYALEEMU-4821"
 */
export function generateSku(name, category = '') {
  const categoryPrefix = (category || 'GEN')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'GEN';

  const namePart = (name || 'ITEM')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 10)
    .toUpperCase() || 'ITEM';

  const suffix = Math.floor(1000 + Math.random() * 9000);

  return `${categoryPrefix}-${namePart}-${suffix}`;
}
