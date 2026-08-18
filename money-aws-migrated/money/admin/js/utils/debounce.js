/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — utils/debounce.js
 * Standard debounce helper — shared so every feature's search/filter
 * inputs behave consistently instead of each reimplementing this.
 * ==========================================================================
 */

/**
 * @param {Function} fn
 * @param {number} wait
 * @returns {Function}
 */
export function debounce(fn, wait) {
  let timerId;
  return function debounced(...args) {
    window.clearTimeout(timerId);
    timerId = window.setTimeout(() => fn.apply(this, args), wait);
  };
}
