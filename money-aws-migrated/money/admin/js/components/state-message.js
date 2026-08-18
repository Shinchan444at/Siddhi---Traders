/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/state-message.js
 * One place for the four states every data-driven view needs: loading
 * (skeleton), empty, error, and retry. Shared across all feature list
 * views instead of each one drawing its own spinner/empty-state markup.
 * ==========================================================================
 */

/**
 * A simple pulsing skeleton block — for tables/cards while first data
 * is loading.
 * @param {{rows?: number}} [options]
 * @returns {string}
 */
export function renderTableSkeleton({ rows = 5 } = {}) {
  const row = '<div class="placeholder-glow mb-3"><span class="placeholder col-12" style="height:2.25rem; border-radius:8px;"></span></div>';
  return `<div class="p-3">${row.repeat(rows)}</div>`;
}

/**
 * @param {{icon?: string, title?: string, message?: string, actionLabel?: string, actionHref?: string}} [options]
 * @returns {string}
 */
export function renderEmptyState({
  icon = 'bi-inbox',
  title = 'Nothing here yet',
  message = '',
  actionLabel = '',
  actionHref = '',
} = {}) {
  return `
    <div class="text-center py-5">
      <i class="bi ${icon} fs-1 mb-3 d-block" style="color: var(--admin-text-muted);" aria-hidden="true"></i>
      <h3 class="h6">${title}</h3>
      ${message ? `<p style="color: var(--admin-text-muted);" class="mb-3">${message}</p>` : ''}
      ${actionLabel ? `<a href="${actionHref}" class="btn admin-btn-primary btn-sm">${actionLabel}</a>` : ''}
    </div>`;
}

/**
 * @param {{message?: string, retryButtonId?: string}} [options]
 * @returns {string}
 */
export function renderErrorState({ message = 'Something went wrong loading this data.', retryButtonId = 'state-retry-btn' } = {}) {
  return `
    <div class="text-center py-5">
      <i class="bi bi-exclamation-triangle-fill fs-1 mb-3 d-block text-danger" aria-hidden="true"></i>
      <h3 class="h6">Couldn't load this</h3>
      <p style="color: var(--admin-text-muted);" class="mb-3">${message}</p>
      <button type="button" class="btn btn-outline-light btn-sm" id="${retryButtonId}">
        <i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Retry
      </button>
    </div>`;
}
