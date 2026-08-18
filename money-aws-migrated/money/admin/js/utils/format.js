/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — utils/format.js
 * Small formatting helpers shared across feature modules, so currency and
 * date/time display stay consistent everywhere (dashboard, products list,
 * activity feed) instead of each feature reimplementing its own version.
 * ==========================================================================
 */

/**
 * Format a number as Indian Rupees, e.g. 45230 -> "₹45,230".
 * @param {number} value
 * @returns {string}
 */
export function formatCurrency(value) {
  const num = Number(value) || 0;
  return `\u20B9${Math.round(num).toLocaleString('en-IN')}`;
}

/**
 * Convert a Firestore Timestamp (or Date, or null/pending-server-write)
 * into a JS Date, or null if not yet available.
 * @param {*} timestamp
 * @returns {Date|null}
 */
export function toDate(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === 'function') return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  return null;
}

/**
 * Human-readable relative time, e.g. "3m ago", "2h ago", "5d ago".
 * Falls back to "Just now" for documents whose serverTimestamp() hasn't
 * resolved locally yet.
 * @param {*} timestamp - Firestore Timestamp or Date.
 * @returns {string}
 */
export function formatRelativeTime(timestamp) {
  const date = toDate(timestamp);
  if (!date) return 'Just now';

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'Just now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Short absolute date, e.g. "12 Jul 2026". Used where relative time would
 * be ambiguous (e.g. a table column).
 * @param {*} timestamp
 * @returns {string}
 */
export function formatDate(timestamp) {
  const date = toDate(timestamp);
  if (!date) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
