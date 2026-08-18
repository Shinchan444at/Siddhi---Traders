/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/stat-card.js
 * Reusable glassmorphism stat card (icon + value + label), used by the
 * dashboard for Total Products, Low Stock, Inventory Value, etc.
 * ==========================================================================
 */

/**
 * Build a single stat card's HTML.
 * @param {{label: string, value: string|number, icon: string, colorVariant?: 'primary'|'success'|'warning'|'danger'|'info'|'accent'}} options
 * @returns {string}
 */
export function renderStatCard({ label, value, icon, colorVariant = 'primary' }) {
  return `
    <div class="glass-card glass-card--interactive stat-card h-100">
      <div class="stat-card-icon stat-card-icon--${colorVariant}">
        <i class="bi ${icon}" aria-hidden="true"></i>
      </div>
      <div>
        <div class="stat-card-value">${value}</div>
        <div class="stat-card-label">${label}</div>
      </div>
    </div>`;
}

/**
 * Build a row of stat cards inside a Bootstrap grid.
 * @param {Array<Parameters<typeof renderStatCard>[0]>} cards
 * @param {string} [colClasses='col-6 col-lg-4 col-xl-2']
 * @returns {string}
 */
export function renderStatCardRow(cards, colClasses = 'col-6 col-lg-4 col-xl-2') {
  return `
    <div class="row g-3">
      ${cards.map((card) => `<div class="${colClasses}">${renderStatCard(card)}</div>`).join('')}
    </div>`;
}
