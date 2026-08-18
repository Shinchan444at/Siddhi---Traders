/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/modal.js
 * Reusable confirmation dialog (e.g. "Delete this product?"), built once
 * and reused for every destructive action across every feature — so no
 * feature module needs its own delete-confirmation markup.
 * ==========================================================================
 */

const MODAL_ID = 'admin-confirm-modal';

function getOrCreateModalElement() {
  let el = document.getElementById(MODAL_ID);
  if (el) return el;

  el = document.createElement('div');
  el.id = MODAL_ID;
  el.className = 'modal fade';
  el.tabIndex = -1;
  el.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content glass-card" style="color: var(--admin-text);">
        <div class="modal-header border-0">
          <h5 class="modal-title" id="admin-confirm-modal-title">Are you sure?</h5>
          <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body" id="admin-confirm-modal-body">This action cannot be undone.</div>
        <div class="modal-footer border-0">
          <button type="button" class="btn btn-outline-light" data-bs-dismiss="modal" id="admin-confirm-modal-cancel">Cancel</button>
          <button type="button" class="btn btn-danger" id="admin-confirm-modal-confirm">Confirm</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(el);
  return el;
}

/**
 * Show a confirm/cancel dialog and resolve with the user's choice.
 * @param {{title?: string, message?: string, confirmLabel?: string, variant?: 'danger'|'primary'}} [options]
 * @returns {Promise<boolean>} true if confirmed, false if cancelled/dismissed.
 */
export function confirmDialog(options = {}) {
  const {
    title = 'Are you sure?',
    message = 'This action cannot be undone.',
    confirmLabel = 'Confirm',
    variant = 'danger',
  } = options;

  return new Promise((resolve) => {
    const el = getOrCreateModalElement();
    el.querySelector('#admin-confirm-modal-title').textContent = title;
    el.querySelector('#admin-confirm-modal-body').textContent = message;

    const confirmBtn = el.querySelector('#admin-confirm-modal-confirm');
    confirmBtn.textContent = confirmLabel;
    confirmBtn.className = `btn btn-${variant}`;

    const bsModal = new window.bootstrap.Modal(el);

    let resolved = false;
    const settle = (result) => {
      if (resolved) return;
      resolved = true;
      resolve(result);
      confirmBtn.removeEventListener('click', onConfirm);
      el.removeEventListener('hidden.bs.modal', onHidden);
    };

    const onConfirm = () => {
      settle(true);
      bsModal.hide();
    };
    const onHidden = () => settle(false);

    confirmBtn.addEventListener('click', onConfirm);
    el.addEventListener('hidden.bs.modal', onHidden);

    bsModal.show();
  });
}
