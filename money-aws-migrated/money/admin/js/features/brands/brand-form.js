/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/brands/brand-form.js
 * Business logic for creating/editing a single brand. Deliberately
 * mirrors features/categories/category-form.js almost line for line —
 * brands and categories are the same shape of entity (name, description,
 * image, status), so the pattern is reused rather than redesigned.
 * ==========================================================================
 */

import { FormModal } from '../../components/form-modal.js';
import { ImageUpload } from '../../components/image-upload.js';
import { showToast } from '../../components/toast.js';
import { validateForm, required } from '../../utils/validation.js';
import { ACTIVITY_TYPES } from '../../constants.js';
import { addBrand, updateBrand } from '../../repositories/brands-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { uploadBrandLogo, deleteProductImageByPath } from '../../services/storage-service.js';

const BRAND_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

/**
 * @param {{brand?: Object|null, onSaved: () => void}} options
 */
export function openBrandForm({ brand = null, onSaved }) {
  const isEditing = Boolean(brand);

  const modal = new FormModal({
    title: isEditing ? `Edit Brand — ${brand.name}` : 'Add New Brand',
    saveLabel: isEditing ? 'Save Changes' : 'Add Brand',
    bodyHtml: buildFormHtml(brand),
    onSave: () => handleSave(),
  });

  const imageUpload = new ImageUpload({
    container: modal.bodyEl.querySelector('#bf-logo-upload-mount'),
    initialUrl: brand?.logo || '',
  });

  modal.open();

  function collectValues() {
    const el = (id) => modal.bodyEl.querySelector(id);
    return {
      name: el('#bf-name').value.trim(),
      description: el('#bf-description').value.trim(),
      status: el('#bf-status').value,
    };
  }

  function showFieldErrors(errors) {
    clearFieldErrors();
    Object.entries(errors).forEach(([field, message]) => {
      const input = modal.bodyEl.querySelector(`#bf-${field}`);
      const errorEl = modal.bodyEl.querySelector(`#bf-error-${field}`);
      if (input) input.classList.add('is-invalid');
      if (errorEl) errorEl.textContent = message;
    });
  }

  function clearFieldErrors() {
    modal.bodyEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    modal.bodyEl.querySelectorAll('[id^="bf-error-"]').forEach((el) => { el.textContent = ''; });
  }

  async function handleSave() {
    clearFieldErrors();
    const values = collectValues();
    const { isValid, errors } = validateForm(values, {
      name: [(v) => required(v, 'Name')],
      status: [(v) => required(v, 'Status')],
    });

    if (!isValid) {
      showFieldErrors(errors);
      showToast('Please fix the highlighted fields.', 'danger');
      return;
    }

    modal.setSaving(true);

    try {
      const adminEmail = getCurrentAdminEmail();
      const payload = { name: values.name, description: values.description, status: values.status, updatedBy: adminEmail };

      let brandId = brand?.id || null;

      if (isEditing) {
        await updateBrand(brandId, payload);
      } else {
        payload.createdBy = adminEmail;
        brandId = await addBrand(payload);
      }

      const file = imageUpload.getSelectedFile();
      if (file) {
        const previousLogoPath = brand?.logoPath || '';
        const { url, path } = await uploadBrandLogo(file, brandId, (percent) => imageUpload.setProgress(percent));
        await updateBrand(brandId, { logo: url, logoPath: path });
        imageUpload.hideProgress();
        if (previousLogoPath) deleteProductImageByPath(previousLogoPath);
      }

      await logActivity(
        isEditing ? ACTIVITY_TYPES.brandUpdated : ACTIVITY_TYPES.brandAdded,
        `${isEditing ? 'Updated' : 'Added'} brand "${payload.name}"`,
        { brandId }
      );

      showToast(isEditing ? 'Brand updated.' : 'Brand added.', 'success');
      modal.close();
      modal.destroy();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders Admin] Brand save failed:', err);
      showToast('Something went wrong saving this brand. Please try again.', 'danger');
      modal.setSaving(false);
    }
  }
}

function buildFormHtml(brand) {
  const v = (field, fallback = '') => (brand ? brand[field] ?? fallback : fallback);
  const statusOptions = BRAND_STATUS_OPTIONS
    .map((opt) => `<option value="${opt.value}" ${v('status', 'active') === opt.value ? 'selected' : ''}>${opt.label}</option>`)
    .join('');

  return `
    <form id="brand-form" novalidate>
      <div class="mb-3">
        <label class="form-label">Logo</label>
        <div id="bf-logo-upload-mount"></div>
      </div>

      <div class="mb-3">
        <label for="bf-name" class="form-label">Name</label>
        <input type="text" class="form-control" id="bf-name" value="${v('name')}" required>
        <div class="invalid-feedback" id="bf-error-name"></div>
      </div>

      <div class="mb-3">
        <label for="bf-description" class="form-label">Description</label>
        <textarea class="form-control" id="bf-description" rows="2">${v('description')}</textarea>
      </div>

      <div class="mb-0">
        <label for="bf-status" class="form-label">Status</label>
        <select class="form-select" id="bf-status">${statusOptions}</select>
        <div class="invalid-feedback" id="bf-error-status"></div>
      </div>
    </form>`;
}
