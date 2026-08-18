/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/settings/settings.js
 * Settings feature module — the router mounts this at #/settings. Unlike
 * Products/Categories/Brands, this edits a single Firestore document
 * (settings/store) directly on the page rather than through a modal, so
 * it tracks its own dirty state and warns before an accidental tab
 * close/refresh loses unsaved changes.
 * ==========================================================================
 */

import { setPageTitle } from '../../components/topbar.js';
import { ImageUpload } from '../../components/image-upload.js';
import { showToast } from '../../components/toast.js';
import { confirmDialog } from '../../components/modal.js';
import { renderErrorState } from '../../components/state-message.js';
import { validateForm, required, numeric } from '../../utils/validation.js';
import { ACTIVITY_TYPES } from '../../constants.js';
import { getSettings, saveSettings } from '../../repositories/settings-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { uploadStoreLogo, deleteProductImageByPath } from '../../services/storage-service.js';

let containerRef = null;
let imageUpload = null;
let isDirty = false;
let lastSavedSettings = {};
let beforeUnloadHandler = null;
let containerInputHandler = null;

function el(id) {
  return containerRef.querySelector(id);
}

function collectValues() {
  return {
    storeName: el('#st-storeName').value.trim(),
    phone: el('#st-phone').value.trim(),
    whatsapp: el('#st-whatsapp').value.trim(),
    email: el('#st-email').value.trim(),
    address: el('#st-address').value.trim(),
    businessHours: el('#st-businessHours').value.trim(),
    deliveryCharge: el('#st-deliveryCharge').value,
    currency: el('#st-currency').value,
    socialFacebook: el('#st-socialFacebook').value.trim(),
    socialInstagram: el('#st-socialInstagram').value.trim(),
  };
}

function showFieldErrors(errors) {
  clearFieldErrors();
  Object.entries(errors).forEach(([field, message]) => {
    const input = el(`#st-${field}`);
    const errorEl = el(`#st-error-${field}`);
    if (input) input.classList.add('is-invalid');
    if (errorEl) errorEl.textContent = message;
  });
}

function clearFieldErrors() {
  containerRef.querySelectorAll('.is-invalid').forEach((node) => node.classList.remove('is-invalid'));
  containerRef.querySelectorAll('[id^="st-error-"]').forEach((node) => { node.textContent = ''; });
}

function markDirty() {
  isDirty = true;
}

async function handleSave() {
  clearFieldErrors();
  const values = collectValues();
  const { isValid, errors } = validateForm(values, {
    storeName: [(v) => required(v, 'Store name')],
    phone: [(v) => required(v, 'Phone number')],
    email: [(v) => required(v, 'Email')],
    address: [(v) => required(v, 'Address')],
    deliveryCharge: [(v) => (v ? numeric(v, 'Delivery charge', { min: 0 }) : null)],
  });

  if (!isValid) {
    showFieldErrors(errors);
    showToast('Please fix the highlighted fields.', 'danger');
    return;
  }

  const saveBtn = el('#st-save-btn');
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Saving...';

  try {
    const payload = { ...values, deliveryCharge: Number(values.deliveryCharge) || 0 };

    const file = imageUpload.getSelectedFile();
    if (file) {
      const previousLogoPath = lastSavedSettings.logoPath || '';
      const { url, path } = await uploadStoreLogo(file, (percent) => imageUpload.setProgress(percent));
      payload.logo = url;
      payload.logoPath = path;
      imageUpload.hideProgress();
      if (previousLogoPath) deleteProductImageByPath(previousLogoPath);
    }

    await saveSettings(payload);
    await logActivity(ACTIVITY_TYPES.settingsUpdated, 'Updated store settings', {});

    lastSavedSettings = { ...lastSavedSettings, ...payload };
    isDirty = false;
    showToast('Settings saved.', 'success');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] Settings save failed:', err);
    showToast('Something went wrong saving settings. Please try again.', 'danger');
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = 'Save Changes';
  }
}

async function handleDiscard() {
  if (isDirty) {
    const confirmed = await confirmDialog({
      title: 'Discard changes?',
      message: 'This will revert the form back to your last saved settings.',
      confirmLabel: 'Discard',
    });
    if (!confirmed) return;
  }
  renderForm(lastSavedSettings);
  isDirty = false;
}

function buildFormHtml(settings) {
  const v = (field, fallback = '') => settings?.[field] ?? fallback;

  return `
    <form id="settings-form" novalidate>
      <div class="glass-card p-4 mb-4">
        <h2 class="h6 mb-3">Store Information</h2>
        <div class="row g-3">
          <div class="col-md-8">
            <label for="st-storeName" class="form-label">Store Name</label>
            <input type="text" class="form-control" id="st-storeName" value="${v('storeName', 'Siddhi Traders')}" required>
            <div class="invalid-feedback" id="st-error-storeName"></div>
          </div>
          <div class="col-md-4">
            <label class="form-label">Store Logo</label>
            <div id="st-logo-upload-mount"></div>
          </div>
        </div>
      </div>

      <div class="glass-card p-4 mb-4">
        <h2 class="h6 mb-3">Contact Details</h2>
        <div class="row g-3">
          <div class="col-md-4">
            <label for="st-phone" class="form-label">Phone</label>
            <input type="tel" class="form-control" id="st-phone" value="${v('phone')}" required>
            <div class="invalid-feedback" id="st-error-phone"></div>
          </div>
          <div class="col-md-4">
            <label for="st-whatsapp" class="form-label">WhatsApp Number</label>
            <input type="tel" class="form-control" id="st-whatsapp" value="${v('whatsapp')}" placeholder="For customer WhatsApp orders">
          </div>
          <div class="col-md-4">
            <label for="st-email" class="form-label">Email</label>
            <input type="email" class="form-control" id="st-email" value="${v('email')}" required>
            <div class="invalid-feedback" id="st-error-email"></div>
          </div>
          <div class="col-12">
            <label for="st-address" class="form-label">Address</label>
            <textarea class="form-control" id="st-address" rows="2" required>${v('address')}</textarea>
            <div class="invalid-feedback" id="st-error-address"></div>
          </div>
        </div>
      </div>

      <div class="glass-card p-4 mb-4">
        <h2 class="h6 mb-3">Business &amp; Delivery</h2>
        <div class="row g-3">
          <div class="col-md-5">
            <label for="st-businessHours" class="form-label">Business Hours</label>
            <input type="text" class="form-control" id="st-businessHours" value="${v('businessHours', '9:00 AM - 8:00 PM')}">
          </div>
          <div class="col-md-4">
            <label for="st-deliveryCharge" class="form-label">Delivery Charge</label>
            <input type="number" min="0" step="0.01" class="form-control" id="st-deliveryCharge" value="${v('deliveryCharge', 0)}">
            <div class="invalid-feedback" id="st-error-deliveryCharge"></div>
          </div>
          <div class="col-md-3">
            <label for="st-currency" class="form-label">Currency</label>
            <select class="form-select" id="st-currency">
              <option value="INR" ${v('currency', 'INR') === 'INR' ? 'selected' : ''}>INR (₹)</option>
              <option value="USD" ${v('currency') === 'USD' ? 'selected' : ''}>USD ($)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="glass-card p-4 mb-4">
        <h2 class="h6 mb-3">Social Links</h2>
        <div class="row g-3">
          <div class="col-md-6">
            <label for="st-socialFacebook" class="form-label">Facebook URL</label>
            <input type="url" class="form-control" id="st-socialFacebook" value="${v('socialFacebook')}">
          </div>
          <div class="col-md-6">
            <label for="st-socialInstagram" class="form-label">Instagram URL</label>
            <input type="url" class="form-control" id="st-socialInstagram" value="${v('socialInstagram')}">
          </div>
        </div>
      </div>

      <div class="d-flex gap-2">
        <button type="button" class="btn admin-btn-primary" id="st-save-btn">Save Changes</button>
        <button type="button" class="btn btn-outline-light" id="st-discard-btn">Discard Changes</button>
      </div>
    </form>`;
}

function renderForm(settings) {
  containerRef.innerHTML = buildFormHtml(settings);

  imageUpload = new ImageUpload({
    container: el('#st-logo-upload-mount'),
    initialUrl: settings?.logo || '',
  });

  el('#st-save-btn').addEventListener('click', handleSave);
  el('#st-discard-btn').addEventListener('click', handleDiscard);
}

async function render(container) {
  setPageTitle('Settings', 'Store configuration');
  containerRef = container;
  isDirty = false;

  try {
    container.innerHTML = '<div class="glass-card p-4 text-center" style="color: var(--admin-text-muted);">Loading settings...</div>';
    const settings = await getSettings();
    lastSavedSettings = settings || {};

    renderForm(lastSavedSettings);

    containerInputHandler = () => markDirty();
    container.addEventListener('input', containerInputHandler);
    container.addEventListener('change', containerInputHandler);

    beforeUnloadHandler = (event) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnloadHandler);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] Settings view failed to load:', err);
    container.innerHTML = renderErrorState({ message: 'Could not load store settings.' });
    container.querySelector('#state-retry-btn')?.addEventListener('click', () => render(container));
  }
}

function destroy() {
  if (containerRef && containerInputHandler) {
    containerRef.removeEventListener('input', containerInputHandler);
    containerRef.removeEventListener('change', containerInputHandler);
  }
  if (beforeUnloadHandler) {
    window.removeEventListener('beforeunload', beforeUnloadHandler);
  }
  containerInputHandler = null;
  beforeUnloadHandler = null;
  containerRef = null;
  imageUpload = null;
  isDirty = false;
}

export default { render, destroy };
