/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/toast.js
 * Lightweight toast notification system built on Bootstrap 5's toast
 * component. Lazily creates a single toast container on first use, so any
 * feature module can call showToast(...) without pre-wiring HTML.
 * ==========================================================================
 */

const CONTAINER_ID = 'admin-toast-container';

function getOrCreateContainer() {
  let container = document.getElementById(CONTAINER_ID);
  if (!container) {
    container = document.createElement('div');
    container.id = CONTAINER_ID;
    container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    container.style.zIndex = '1080';
    document.body.appendChild(container);
  }
  return container;
}

const VARIANT_ICONS = Object.freeze({
  success: 'bi-check-circle-fill text-success',
  danger: 'bi-x-circle-fill text-danger',
  warning: 'bi-exclamation-triangle-fill text-warning',
  info: 'bi-info-circle-fill text-info',
});

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'success'|'danger'|'warning'|'info'} [variant='success']
 */
export function showToast(message, variant = 'success') {
  const container = getOrCreateContainer();
  const iconClass = VARIANT_ICONS[variant] || VARIANT_ICONS.info;

  const toastEl = document.createElement('div');
  toastEl.className = 'toast glass-card border-0';
  toastEl.setAttribute('role', 'alert');
  toastEl.setAttribute('aria-live', 'assertive');
  toastEl.setAttribute('aria-atomic', 'true');
  toastEl.innerHTML = `
    <div class="d-flex align-items-center p-2">
      <i class="bi ${iconClass} fs-5 ms-2 me-2" aria-hidden="true"></i>
      <div class="toast-body py-1" style="color: var(--admin-text);">${message}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>`;

  container.appendChild(toastEl);

  const bsToast = new window.bootstrap.Toast(toastEl, { delay: 4000 });
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
  bsToast.show();
}
