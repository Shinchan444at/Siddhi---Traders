/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/dashboard/dashboard.js
 * Dashboard feature module — the router mounts this at #/dashboard.
 *
 * Layering (per the established architecture):
 *   - repositories/products-repository.js, repositories/activity-repository.js
 *     -> the ONLY database access this feature performs.
 *   - components/stat-card.js -> renders the metric cards.
 *   - This file -> ALL business logic (stat computation, chart data
 *     shaping, activity/product-list formatting). No Firebase SDK calls
 *     happen here, and no raw Firestore collection names are referenced.
 * ==========================================================================
 */

import { setPageTitle } from '../../components/topbar.js';
import { renderStatCardRow } from '../../components/stat-card.js';
import { STOCK_THRESHOLDS, ACTIVITY_DISPLAY } from '../../constants.js';
import { formatCurrency, formatRelativeTime } from '../../utils/format.js';
import { subscribeToProducts } from '../../repositories/products-repository.js';
import { subscribeToRecentActivity } from '../../repositories/activity-repository.js';

let unsubscribeFns = [];
let stockStatusChart = null;
let categoryChart = null;

/* ==========================================================================
   BUSINESS LOGIC — derived entirely from repository data, no DOM/Firebase.
   ========================================================================== */

/**
 * @param {Array<Object>} products
 * @returns {{total:number, featured:number, bestSellers:number, lowStock:number, outOfStock:number, inventoryValue:number}}
 */
function computeStats(products) {
  let featured = 0;
  let bestSellers = 0;
  let lowStock = 0;
  let outOfStock = 0;
  let inventoryValue = 0;

  products.forEach((p) => {
    const stock = Number(p.stock) || 0;
    const effectivePrice = Number(p.discountPrice) > 0 ? Number(p.discountPrice) : Number(p.price) || 0;

    if (p.featured) featured += 1;
    if (p.bestSeller) bestSellers += 1;
    if (stock === 0) outOfStock += 1;
    else if (stock <= STOCK_THRESHOLDS.low) lowStock += 1;

    inventoryValue += effectivePrice * stock;
  });

  return { total: products.length, featured, bestSellers, lowStock, outOfStock, inventoryValue };
}

/**
 * @param {Array<Object>} products
 * @returns {{inStock:number, lowStock:number, outOfStock:number}}
 */
function computeStockBreakdown(products) {
  let inStock = 0;
  let lowStock = 0;
  let outOfStock = 0;

  products.forEach((p) => {
    const stock = Number(p.stock) || 0;
    if (stock === 0) outOfStock += 1;
    else if (stock <= STOCK_THRESHOLDS.low) lowStock += 1;
    else inStock += 1;
  });

  return { inStock, lowStock, outOfStock };
}

/**
 * @param {Array<Object>} products
 * @returns {{labels: string[], counts: number[]}} top 6 categories by product count.
 */
function computeCategoryBreakdown(products) {
  const counts = new Map();
  products.forEach((p) => {
    const category = p.category || 'Uncategorized';
    counts.set(category, (counts.get(category) || 0) + 1);
  });

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return { labels: sorted.map(([label]) => label), counts: sorted.map(([, count]) => count) };
}

/**
 * @param {Array<Object>} products
 * @param {number} [limit=5]
 * @returns {Array<Object>}
 */
function getLatestProducts(products, limit = 5) {
  // products arrive pre-sorted newest-first from the repository's
  // subscribeToProducts (orderBy createdAt desc) — just take the head.
  return products.slice(0, limit);
}

/* ==========================================================================
   RENDERING
   ========================================================================== */

function buildSkeleton() {
  return `
    <div id="dashboard-stats" class="mb-4">
      <div class="row g-3">
        ${Array.from({ length: 6 }).map(() => '<div class="col-6 col-lg-4 col-xl-2"><div class="glass-card stat-card placeholder-glow"><span class="placeholder col-8" style="height:2.5rem;"></span></div></div>').join('')}
      </div>
    </div>

    <div class="row g-4 mb-4">
      <div class="col-lg-7">
        <div class="glass-card chart-card h-100">
          <h2 class="chart-card-title">Stock Status</h2>
          <div class="chart-canvas-wrapper">
            <canvas id="stock-status-chart" role="img" aria-label="Stock status breakdown chart"></canvas>
          </div>
        </div>
      </div>
      <div class="col-lg-5">
        <div class="glass-card chart-card h-100">
          <h2 class="chart-card-title">Products by Category</h2>
          <div class="chart-canvas-wrapper">
            <canvas id="category-chart" role="img" aria-label="Products by category chart"></canvas>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-4">
      <div class="col-lg-7">
        <div class="glass-card p-4 h-100">
          <h2 class="h6 mb-3">Latest Added Products</h2>
          <div id="latest-products-list">
            <p style="color: var(--admin-text-muted);" class="mb-0">Loading...</p>
          </div>
        </div>
      </div>
      <div class="col-lg-5">
        <div class="glass-card p-4 h-100">
          <h2 class="h6 mb-3">Recent Activity</h2>
          <div id="recent-activity-list">
            <p style="color: var(--admin-text-muted);" class="mb-0">Loading...</p>
          </div>
        </div>
      </div>
    </div>`;
}

function renderStats(stats) {
  const mount = document.getElementById('dashboard-stats');
  if (!mount) return;

  mount.innerHTML = renderStatCardRow([
    { label: 'Total Products', value: stats.total, icon: 'bi-box-seam-fill', colorVariant: 'primary' },
    { label: 'Featured Products', value: stats.featured, icon: 'bi-star-fill', colorVariant: 'accent' },
    { label: 'Best Sellers', value: stats.bestSellers, icon: 'bi-trophy-fill', colorVariant: 'info' },
    { label: 'Low Stock', value: stats.lowStock, icon: 'bi-exclamation-triangle-fill', colorVariant: 'warning' },
    { label: 'Out of Stock', value: stats.outOfStock, icon: 'bi-x-octagon-fill', colorVariant: 'danger' },
    { label: 'Inventory Value', value: formatCurrency(stats.inventoryValue), icon: 'bi-cash-stack', colorVariant: 'success' },
  ]);
}

function renderStockStatusChart(breakdown) {
  const canvas = document.getElementById('stock-status-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;

  const data = [breakdown.inStock, breakdown.lowStock, breakdown.outOfStock];

  if (stockStatusChart) {
    stockStatusChart.data.datasets[0].data = data;
    stockStatusChart.update();
    return;
  }

  stockStatusChart = new window.Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['In Stock', 'Low Stock', 'Out of Stock'],
      datasets: [{
        data,
        backgroundColor: ['#22c55e', '#f59e0b', '#ef4444'],
        borderColor: 'rgba(255,255,255,0.08)',
        borderWidth: 2,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#e9edf5', usePointStyle: true, padding: 16 } },
      },
    },
  });
}

function renderCategoryChart(breakdown) {
  const canvas = document.getElementById('category-chart');
  if (!canvas || typeof window.Chart === 'undefined') return;

  if (categoryChart) {
    categoryChart.data.labels = breakdown.labels;
    categoryChart.data.datasets[0].data = breakdown.counts;
    categoryChart.update();
    return;
  }

  categoryChart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: breakdown.labels,
      datasets: [{
        label: 'Products',
        data: breakdown.counts,
        backgroundColor: '#6C63FF',
        borderRadius: 6,
        maxBarThickness: 36,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#9aa4bf' }, grid: { display: false } },
        y: { ticks: { color: '#9aa4bf', precision: 0 }, grid: { color: 'rgba(255,255,255,0.06)' } },
      },
    },
  });
}

function renderLatestProducts(products) {
  const mount = document.getElementById('latest-products-list');
  if (!mount) return;

  if (!products.length) {
    mount.innerHTML = '<p style="color: var(--admin-text-muted);" class="mb-0">No products added yet.</p>';
    return;
  }

  mount.innerHTML = products.map((p) => {
    const price = Number(p.discountPrice) > 0 ? p.discountPrice : p.price;
    return `
      <div class="d-flex align-items-center gap-3 py-2 border-bottom" style="border-color: var(--admin-border) !important;">
        <img src="${p.image || '../images/logo.png'}" alt="" class="admin-table-thumb">
        <div class="flex-grow-1 min-w-0">
          <div class="text-truncate" style="color: var(--admin-text);">${p.name || 'Untitled product'}</div>
          <div class="small" style="color: var(--admin-text-muted);">${p.brand || ''} ${p.category ? `· ${p.category}` : ''}</div>
        </div>
        <div class="fw-semibold text-nowrap">${formatCurrency(price)}</div>
      </div>`;
  }).join('');
}

function renderActivityFeed(entries) {
  const mount = document.getElementById('recent-activity-list');
  if (!mount) return;

  if (!entries.length) {
    mount.innerHTML = '<p style="color: var(--admin-text-muted);" class="mb-0">No activity yet.</p>';
    return;
  }

  mount.innerHTML = entries.map((entry) => {
    const display = ACTIVITY_DISPLAY[entry.type] || { icon: 'bi-info-circle-fill', color: 'info' };
    return `
      <div class="d-flex align-items-start gap-3 py-2 border-bottom" style="border-color: var(--admin-border) !important;">
        <span class="stat-card-icon stat-card-icon--${display.color}" style="width:34px; height:34px; font-size:0.9rem;">
          <i class="bi ${display.icon}" aria-hidden="true"></i>
        </span>
        <div class="flex-grow-1 min-w-0">
          <div class="small text-truncate" style="color: var(--admin-text);">${entry.message || ''}</div>
          <div class="small" style="color: var(--admin-text-muted);">${formatRelativeTime(entry.createdAt)}</div>
        </div>
      </div>`;
  }).join('');
}

/* ==========================================================================
   VIEW LIFECYCLE
   ========================================================================== */

async function render(container) {
  setPageTitle('Dashboard', 'Overview');
  container.innerHTML = buildSkeleton();

  const unsubProducts = subscribeToProducts((products) => {
    renderStats(computeStats(products));
    renderStockStatusChart(computeStockBreakdown(products));
    renderCategoryChart(computeCategoryBreakdown(products));
    renderLatestProducts(getLatestProducts(products));
  });

  const unsubActivity = subscribeToRecentActivity((entries) => {
    renderActivityFeed(entries);
  });

  unsubscribeFns.push(unsubProducts, unsubActivity);
}

function destroy() {
  unsubscribeFns.forEach((unsub) => unsub());
  unsubscribeFns = [];

  if (stockStatusChart) {
    stockStatusChart.destroy();
    stockStatusChart = null;
  }
  if (categoryChart) {
    categoryChart.destroy();
    categoryChart = null;
  }
}

export default { render, destroy };
