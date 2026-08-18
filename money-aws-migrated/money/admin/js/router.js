/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — router.js
 * Minimal hash-based router for the admin SPA. No dependencies. Each
 * registered view is an object: { render(container, params), destroy() }.
 * `render` mounts the view into the given container (async allowed —
 * views typically fetch Firestore data before rendering); `destroy` (if
 * present) is called before navigating away, so views can unsubscribe any
 * realtime Firestore listeners they opened.
 * ==========================================================================
 */

import { DEFAULT_ROUTE } from './constants.js';

export class Router {
  /**
   * @param {Object<string, {render: Function, destroy?: Function}>} routes
   *   Map of route name -> view object.
   * @param {Element} container - Element the active view renders into.
   * @param {{onNavigate?: (routeName: string) => void}} [hooks]
   *   Optional callback fired after each successful navigation (e.g. to
   *   update sidebar active-link highlighting).
   */
  constructor(routes, container, hooks = {}) {
    this.routes = routes;
    this.container = container;
    this.hooks = hooks;
    this.currentView = null;
    this.currentRouteName = null;

    this.handleHashChange = this.handleHashChange.bind(this);
    window.addEventListener('hashchange', this.handleHashChange);
  }

  /** Parse the current route name + query params out of location.hash. */
  parseHash() {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const [routeName, queryString] = raw.split('?');
    const params = Object.fromEntries(new URLSearchParams(queryString || ''));
    return { routeName: routeName || DEFAULT_ROUTE, params };
  }

  /** Begin routing — call once after the shell (sidebar/topbar) is mounted. */
  start() {
    this.handleHashChange();
  }

  async handleHashChange() {
    const { routeName, params } = this.parseHash();
    const view = this.routes[routeName] || this.routes.notFound;

    if (!view) return; // No route and no notFound fallback registered.

    if (this.currentView && typeof this.currentView.destroy === 'function') {
      try {
        this.currentView.destroy();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[Siddhi Traders Admin] View destroy() failed:', err);
      }
    }

    this.container.innerHTML = '';
    this.currentView = view;
    this.currentRouteName = this.routes[routeName] ? routeName : 'notFound';

    if (typeof this.hooks.onNavigate === 'function') {
      this.hooks.onNavigate(this.currentRouteName);
    }

    try {
      await view.render(this.container, params);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[Siddhi Traders Admin] Failed to render route "${routeName}":`, err);
      this.container.innerHTML = `
        <div class="glass-card p-4 text-center">
          <i class="bi bi-exclamation-triangle-fill text-danger fs-2 d-block mb-2" aria-hidden="true"></i>
          <p class="mb-0">Something went wrong loading this page. Please try again.</p>
        </div>`;
    }
  }

  /** Navigate programmatically (e.g. after saving a form). */
  navigate(routeName, params = {}) {
    const query = new URLSearchParams(params).toString();
    window.location.hash = `#/${routeName}${query ? `?${query}` : ''}`;
  }
}
