/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/form-modal.js
 * Reusable add/edit modal shell: title, arbitrary body HTML, Save/Cancel
 * footer, and an unsaved-changes guard (Shift into modal.js's
 * confirmDialog before allowing the modal to close while dirty). Used by
 * the Products form today; Categories/Brands add/edit modals will reuse
 * this same shell rather than building their own.
 * ==========================================================================
 */

import { confirmDialog } from './modal.js';

export class FormModal {
  /**
   * @param {{title: string, bodyHtml: string, saveLabel?: string, onSave: () => void|Promise<void>}} options
   */
  constructor({ title, bodyHtml, saveLabel = 'Save', onSave }) {
    this.title = title;
    this.saveLabel = saveLabel;
    this.onSave = onSave;
    this.isDirty = false;
    this.forceClose = false;

    this.el = this.buildElement(bodyHtml);
    document.body.appendChild(this.el);
    this.bsModal = new window.bootstrap.Modal(this.el, { backdrop: 'static' });

    this.handleSaveClick = this.handleSaveClick.bind(this);
    this.handleHide = this.handleHide.bind(this);
    this.handleHidden = this.handleHidden.bind(this);
    this.bindEvents();
  }

  buildElement(bodyHtml) {
    const el = document.createElement('div');
    el.className = 'modal fade';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
      <div class="modal-dialog modal-dialog-scrollable modal-lg">
        <div class="modal-content glass-card" style="color: var(--admin-text);">
          <div class="modal-header border-0">
            <h5 class="modal-title">${this.title}</h5>
            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body" id="form-modal-body">${bodyHtml}</div>
          <div class="modal-footer border-0">
            <button type="button" class="btn btn-outline-light" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn admin-btn-primary" id="form-modal-save-btn">${this.saveLabel}</button>
          </div>
        </div>
      </div>`;
    return el;
  }

  bindEvents() {
    this.el.querySelector('#form-modal-save-btn').addEventListener('click', this.handleSaveClick);
    // Any input/change inside the body marks the form dirty, so the
    // unsaved-changes guard only fires once the admin has actually
    // touched something.
    this.el.addEventListener('input', () => this.markDirty());
    this.el.addEventListener('change', () => this.markDirty());
    this.el.addEventListener('hide.bs.modal', this.handleHide);
    this.el.addEventListener('hidden.bs.modal', this.handleHidden);
  }

  async handleHide(event) {
    if (this.isDirty && !this.forceClose) {
      event.preventDefault();
      const confirmed = await confirmDialog({
        title: 'Discard changes?',
        message: 'You have unsaved changes. Close without saving?',
        confirmLabel: 'Discard',
      });
      if (confirmed) {
        this.forceClose = true;
        this.bsModal.hide();
      }
    }
  }

  handleHidden() {
    this.forceClose = false;
    this.isDirty = false;
  }

  handleSaveClick() {
    if (typeof this.onSave === 'function') this.onSave();
  }

  markDirty() {
    this.isDirty = true;
  }

  /** @returns {Element} the modal body — feature modules query into this for form fields. */
  get bodyEl() {
    return this.el.querySelector('#form-modal-body');
  }

  /** @param {boolean} isSaving */
  setSaving(isSaving) {
    const btn = this.el.querySelector('#form-modal-save-btn');
    if (!btn) return;
    btn.disabled = isSaving;
    btn.innerHTML = isSaving
      ? '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Saving...'
      : this.saveLabel;
  }

  open() {
    this.bsModal.show();
  }

  /** Close without triggering the unsaved-changes guard (e.g. after a successful save). */
  close() {
    this.forceClose = true;
    this.bsModal.hide();
  }

  destroy() {
    this.bsModal.dispose();
    this.el.remove();
  }
}
