/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/categories/category-form.js
 * Business logic for creating/editing a single category: form markup,
 * validation, optional icon upload, and activity logging. Mirrors
 * features/products/product-form.js's structure/pattern at a smaller
 * scale (no SKU/stock/price fields).
 * ==========================================================================
 */

import { FormModal } from '../../components/form-modal.js';
import { ImageUpload } from '../../components/image-upload.js';
import { showToast } from '../../components/toast.js';
import { validateForm, required } from '../../utils/validation.js';
import { ACTIVITY_TYPES } from '../../constants.js';
import { addCategory, updateCategory } from '../../repositories/categories-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { uploadCategoryIcon, deleteProductImageByPath } from '../../services/storage-service.js';

/** Local to this feature — categories only need a simple active/inactive state. */
const CATEGORY_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

/**
 * @param {{category?: Object|null, onSaved: () => void}} options
 */
export function openCategoryForm({ category = null, onSaved }) {
  const isEditing = Boolean(category);

  const modal = new FormModal({
    title: isEditing ? `Edit Category — ${category.name}` : 'Add New Category',
    saveLabel: isEditing ? 'Save Changes' : 'Add Category',
    bodyHtml: buildFormHtml(category),
    onSave: () => handleSave(),
  });

  const imageUpload = new ImageUpload({
    container: modal.bodyEl.querySelector('#cf-icon-upload-mount'),
    initialUrl: category?.icon || '',
  });

  modal.open();

  function collectValues() {
    const el = (id) => modal.bodyEl.querySelector(id);
    return {
      name: el('#cf-name').value.trim(),
      description: el('#cf-description').value.trim(),
      status: el('#cf-status').value,
    };
  }

  function showFieldErrors(errors) {
    clearFieldErrors();
    Object.entries(errors).forEach(([field, message]) => {
      const input = modal.bodyEl.querySelector(`#cf-${field}`);
      const errorEl = modal.bodyEl.querySelector(`#cf-error-${field}`);
      if (input) input.classList.add('is-invalid');
      if (errorEl) errorEl.textContent = message;
    });
  }

  function clearFieldErrors() {
    modal.bodyEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    modal.bodyEl.querySelectorAll('[id^="cf-error-"]').forEach((el) => { el.textContent = ''; });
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

      let categoryId = category?.id || null;

      if (isEditing) {
        await updateCategory(categoryId, payload);
      } else {
        payload.createdBy = adminEmail;
        categoryId = await addCategory(payload);
      }

      const file = imageUpload.getSelectedFile();
      if (file) {
        const previousIconPath = category?.iconPath || '';
        const { url, path } = await uploadCategoryIcon(file, categoryId, (percent) => imageUpload.setProgress(percent));
        await updateCategory(categoryId, { icon: url, iconPath: path });
        imageUpload.hideProgress();
        if (previousIconPath) deleteProductImageByPath(previousIconPath);
      }

      await logActivity(
        isEditing ? ACTIVITY_TYPES.categoryUpdated : ACTIVITY_TYPES.categoryAdded,
        `${isEditing ? 'Updated' : 'Added'} category "${payload.name}"`,
        { categoryId }
      );

      showToast(isEditing ? 'Category updated.' : 'Category added.', 'success');
      modal.close();
      modal.destroy();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders Admin] Category save failed:', err);
      showToast('Something went wrong saving this category. Please try again.', 'danger');
      modal.setSaving(false);
    }
  }
}

function buildFormHtml(category) {
  const v = (field, fallback = '') => (category ? category[field] ?? fallback : fallback);
  const statusOptions = CATEGORY_STATUS_OPTIONS
    .map((opt) => `<option value="${opt.value}" ${v('status', 'active') === opt.value ? 'selected' : ''}>${opt.label}</option>`)
    .join('');

  return `
    <form id="category-form" novalidate>
      <div class="mb-3">
        <label class="form-label">Icon / Image</label>
        <div id="cf-icon-upload-mount"></div>
      </div>

      <div class="mb-3">
        <label for="cf-name" class="form-label">Name</label>
        <input type="text" class="form-control" id="cf-name" value="${v('name')}" required>
        <div class="invalid-feedback" id="cf-error-name"></div>
      </div>

      <div class="mb-3">
        <label for="cf-description" class="form-label">Description</label>
        <textarea class="form-control" id="cf-description" rows="2">${v('description')}</textarea>
      </div>

      <div class="mb-0">
        <label for="cf-status" class="form-label">Status</label>
        <select class="form-select" id="cf-status">${statusOptions}</select>
        <div class="invalid-feedback" id="cf-error-status"></div>
      </div>
    </form>`;
}
