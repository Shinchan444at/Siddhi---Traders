/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/topbar.js
 * Renders the sticky topbar: mobile sidebar toggle, page title mount
 * point (updated per-route by each feature view), and the signed-in
 * admin's avatar/email + sign-out control.
 * ==========================================================================
 */

/**
 * Build the topbar's inner HTML.
 * @param {{email: string}} user
 * @returns {string}
 */
export function renderTopbar(user) {
  const initial = (user.email || 'A').charAt(0).toUpperCase();

  return `
    <div class="d-flex align-items-center gap-3">
      <button type="button" class="btn btn-outline-light admin-sidebar-toggle" id="sidebar-toggle-btn" aria-label="Toggle navigation">
        <i class="bi bi-list" aria-hidden="true"></i>
      </button>
      <div>
        <h1 class="admin-page-title h5 mb-0" id="admin-page-title">Dashboard</h1>
        <p class="admin-breadcrumb mb-0" id="admin-page-breadcrumb">Overview</p>
      </div>
    </div>
    <div class="admin-user-menu">
      <div class="text-end d-none d-sm-block">
        <div class="small fw-semibold" style="color: var(--admin-text);" data-admin-email>${user.email || 'Admin'}</div>
        <div class="small" style="color: var(--admin-text-muted);">Administrator</div>
      </div>
      <div class="admin-user-avatar">${initial}</div>
    </div>`;
}

/**
 * Update the topbar's page title/breadcrumb — called by each feature
 * view's render() so the topbar reflects the active page.
 * @param {string} title
 * @param {string} [breadcrumb]
 */
export function setPageTitle(title, breadcrumb = '') {
  const titleEl = document.getElementById('admin-page-title');
  const crumbEl = document.getElementById('admin-page-breadcrumb');
  if (titleEl) titleEl.textContent = title;
  if (crumbEl) crumbEl.textContent = breadcrumb;
}
