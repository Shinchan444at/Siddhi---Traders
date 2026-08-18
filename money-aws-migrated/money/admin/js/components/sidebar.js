/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/sidebar.js
 * Renders the persistent sidebar nav from NAV_ITEMS (constants.js) and
 * exposes a helper to update which link is marked active on route change.
 * Rendered once by app.js when the SPA shell mounts — feature views never
 * touch this.
 * ==========================================================================
 */

/**
 * Build the sidebar's inner HTML.
 * @param {Array<{route: string, label: string, icon: string}>} navItems
 * @returns {string}
 */
export function renderSidebar(navItems) {
  const links = navItems
    .map(
      (item) => `
      <li>
        <a href="#/${item.route}" class="admin-nav-link" data-route="${item.route}">
          <i class="bi ${item.icon}" aria-hidden="true"></i>
          <span>${item.label}</span>
        </a>
      </li>`
    )
    .join('');

  return `
    <a href="#/dashboard" class="admin-sidebar-brand">
      <img src="../images/logo.png" alt="Siddhi Traders">
      <span>Siddhi Traders<br><small style="font-weight:400; font-size:0.7rem; opacity:0.7;">Admin</small></span>
    </a>
    <ul class="admin-nav">${links}</ul>
    <div class="admin-sidebar-footer">
      <a href="#" class="admin-nav-link" data-logout>
        <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
        <span>Sign Out</span>
      </a>
    </div>`;
}

/**
 * Highlight the link matching the current route; clear the rest.
 * @param {string} routeName
 */
export function setActiveNavLink(routeName) {
  document.querySelectorAll('.admin-nav-link[data-route]').forEach((link) => {
    const isActive = link.getAttribute('data-route') === routeName;
    link.classList.toggle('active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
