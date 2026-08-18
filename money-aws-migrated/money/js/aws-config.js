/**
 * AWS API configuration compatibility module.
 * The filename is retained only so existing repository imports remain stable.
 * No Google/Firebase SDK is used.
 */
export const API_BASE_URL = (window.__APP_CONFIG__?.apiBaseUrl || '').replace(/\/$/, '');

export const COLLECTIONS = Object.freeze({
  products: 'products',
  categories: 'categories',
  brands: 'brands',
  settings: 'settings',
  activity: 'activity',
  stockHistory: 'stockHistory',
});

export const auth = {
  get currentUser() {
    const token = localStorage.getItem('siddhi_access_token');
    const email = localStorage.getItem('siddhi_admin_email');
    return token ? { email: email || 'admin' } : null;
  }
};

export const db = null;
export const storage = null;
