/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — features/products/product-form.js
 * All business logic for creating/editing a single product: form
 * markup, validation (including async SKU-uniqueness check), image
 * upload orchestration, and writing to every collection a save touches
 * (products, stockHistory, activity). Only repositories/services are
 * called for data access — no Firebase SDK usage here.
 * ==========================================================================
 */

import { FormModal } from '../../components/form-modal.js';
import { ImageUpload } from '../../components/image-upload.js';
import { showToast } from '../../components/toast.js';
import { validateForm, required, numeric } from '../../utils/validation.js';
import { generateSku } from '../../utils/sku.js';
import { PRODUCT_STATUS, STATUS_DISPLAY, ACTIVITY_TYPES, STOCK_HISTORY_REASONS } from '../../constants.js';
import { addProduct, updateProduct, skuExists } from '../../repositories/products-repository.js';
import { addStockHistoryEntry } from '../../repositories/stock-history-repository.js';
import { logActivity } from '../../repositories/activity-repository.js';
import { getCurrentAdminEmail } from '../../services/auth-service.js';
import { uploadProductImage, deleteProductImageByPath } from '../../services/storage-service.js';

/**
 * Open the add/edit modal for a product.
 * @param {{product?: Object|null, categories?: Array<Object>, brands?: Array<Object>, onSaved: () => void}} options
 */
export function openProductForm({ product = null, categories = [], brands = [], onSaved }) {
  const isEditing = Boolean(product);
  let skuManuallyEdited = isEditing; // don't auto-overwrite an existing SKU

  const modal = new FormModal({
    title: isEditing ? `Edit Product — ${product.name}` : 'Add New Product',
    saveLabel: isEditing ? 'Save Changes' : 'Add Product',
    bodyHtml: buildFormHtml(product, categories, brands),
    onSave: () => handleSave(),
  });

  const imageUploadMount = modal.bodyEl.querySelector('#pf-image-upload-mount');
  const imageUpload = new ImageUpload({
    container: imageUploadMount,
    initialUrl: product?.imageUrl || '',
  });

  wireSkuAutoGeneration();
  modal.open();

  /* ------------------------------------------------------------------ */

  function wireSkuAutoGeneration() {
    const nameEl = modal.bodyEl.querySelector('#pf-name');
    const categoryEl = modal.bodyEl.querySelector('#pf-category');
    const skuEl = modal.bodyEl.querySelector('#pf-sku');

    skuEl.addEventListener('input', () => {
      skuManuallyEdited = true;
    });

    const autoFillSku = () => {
      if (skuManuallyEdited) return;
      skuEl.value = generateSku(nameEl.value, categoryEl.value);
    };

    nameEl.addEventListener('blur', autoFillSku);
    categoryEl.addEventListener('blur', autoFillSku);
    if (!isEditing) autoFillSku(); // seed an initial SKU immediately
  }

  function collectValues() {
    const el = (id) => modal.bodyEl.querySelector(id);
    return {
      name: el('#pf-name').value.trim(),
      sku: el('#pf-sku').value.trim(),
      brand: el('#pf-brand').value.trim(),
      category: el('#pf-category').value.trim(),
      description: el('#pf-description').value.trim(),
      price: el('#pf-price').value,
      discountPrice: el('#pf-discountPrice').value,
      stock: el('#pf-stock').value,
      status: el('#pf-status').value,
      featured: el('#pf-featured').checked,
      bestSeller: el('#pf-bestSeller').checked,
      tags: el('#pf-tags').value,
    };
  }

  function validationRules() {
    return {
      name: [(v) => required(v, 'Name')],
      sku: [(v) => required(v, 'SKU')],
      brand: [(v) => required(v, 'Brand')],
      category: [(v) => required(v, 'Category')],
      price: [(v) => required(v, 'Price'), (v) => numeric(v, 'Price', { min: 0.01, allowZero: false })],
      discountPrice: [(v) => (v ? numeric(v, 'Discount price', { min: 0 }) : null)],
      stock: [(v) => required(v, 'Stock'), (v) => numeric(v, 'Stock', { min: 0 })],
      status: [(v) => required(v, 'Status')],
    };
  }

  function showFieldErrors(errors) {
    clearFieldErrors();
    Object.entries(errors).forEach(([field, message]) => {
      const input = modal.bodyEl.querySelector(`#pf-${field}`);
      const errorEl = modal.bodyEl.querySelector(`#pf-error-${field}`);
      if (input) input.classList.add('is-invalid');
      if (errorEl) errorEl.textContent = message;
    });
  }

  function clearFieldErrors() {
    modal.bodyEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    modal.bodyEl.querySelectorAll('[id^="pf-error-"]').forEach((el) => { el.textContent = ''; });
  }

  async function handleSave() {
    clearFieldErrors();
    const values = collectValues();
    const { isValid, errors } = validateForm(values, validationRules());

    const discountNum = Number(values.discountPrice) || 0;
    const priceNum = Number(values.price) || 0;
    if (discountNum > 0 && discountNum >= priceNum) {
      errors.discountPrice = 'Discount price must be less than the regular price.';
    }

    if (!isValid || errors.discountPrice) {
      showFieldErrors(errors);
      showToast('Please fix the highlighted fields.', 'danger');
      return;
    }

    modal.setSaving(true);

    try {
      const duplicate = await skuExists(values.sku, product?.id || null);
      if (duplicate) {
        showFieldErrors({ sku: 'This SKU is already used by another product.' });
        showToast('SKU already in use — please choose a different one.', 'danger');
        modal.setSaving(false);
        return;
      }

      await saveProduct(values, imageUpload);

      showToast(isEditing ? 'Product updated.' : 'Product added.', 'success');
      modal.close();
      modal.destroy();
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Siddhi Traders Admin] Product save failed:', err);
      showToast('Something went wrong saving this product. Please try again.', 'danger');
      modal.setSaving(false);
    }
  }

  /**
   * Persist the product, then the image (if changed), then log
   * stock-history + activity entries for whatever actually changed.
   */
  async function saveProduct(values, imageUploadWidget) {
    const adminEmail = getCurrentAdminEmail();
    const previousStock = isEditing ? Number(product.stock) || 0 : 0;
    const newStock = Number(values.stock);
    const priceChanged = isEditing && Number(product.price) !== Number(values.price);
    const stockChanged = isEditing && previousStock !== newStock;

    const payload = {
      name: values.name,
      sku: values.sku,
      brand: values.brand,
      category: values.category,
      description: values.description,
      price: Number(values.price),
      discountPrice: Number(values.discountPrice) || 0,
      stock: newStock,
      status: values.status,
      featured: values.featured,
      bestSeller: values.bestSeller,
      tags: values.tags ? values.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      updatedBy: adminEmail,
    };

    let productId = product?.id || null;

    if (isEditing) {
      await updateProduct(productId, payload);
    } else {
      payload.createdBy = adminEmail;
      productId = await addProduct(payload);
    }

    const file = imageUploadWidget.getSelectedFile();
    let imageChanged = false;

    if (file) {
      const previousImagePath = product?.imagePath || '';
      const { url, path } = await uploadProductImage(file, productId, (percent) => imageUploadWidget.setProgress(percent));
      await updateProduct(productId, { imageUrl: url, imagePath: path, image: url });
      imageUploadWidget.hideProgress();
      imageChanged = true;
      if (previousImagePath) deleteProductImageByPath(previousImagePath); // fire-and-forget cleanup
    }

    if (isEditing) {
      await logActivity(ACTIVITY_TYPES.productUpdated, `Updated "${payload.name}"`, { productId });
      if (stockChanged) {
        await addStockHistoryEntry({
          productId,
          productName: payload.name,
          previousStock,
          newStock,
          reason: STOCK_HISTORY_REASONS.manualEdit,
          changedBy: adminEmail,
        });
        await logActivity(ACTIVITY_TYPES.stockUpdated, `Stock for "${payload.name}" changed from ${previousStock} to ${newStock}`, { productId });
      }
      if (priceChanged) {
        await logActivity(ACTIVITY_TYPES.priceChanged, `Price updated for "${payload.name}"`, { productId });
      }
      if (imageChanged) {
        await logActivity(ACTIVITY_TYPES.imageChanged, `Image updated for "${payload.name}"`, { productId });
      }
    } else {
      await addStockHistoryEntry({
        productId,
        productName: payload.name,
        previousStock: 0,
        newStock,
        reason: STOCK_HISTORY_REASONS.productCreated,
        changedBy: adminEmail,
      });
      await logActivity(ACTIVITY_TYPES.productAdded, `Added "${payload.name}"`, { productId });
    }
  }
}

/**
 * @param {Object|null} product
 * @param {Array<Object>} categories
 * @param {Array<Object>} brands
 * @returns {string}
 */
function buildFormHtml(product, categories, brands) {
  const v = (field, fallback = '') => (product ? product[field] ?? fallback : fallback);

  const statusOptions = Object.values(PRODUCT_STATUS)
    .map((status) => `<option value="${status}" ${v('status', PRODUCT_STATUS.draft) === status ? 'selected' : ''}>${STATUS_DISPLAY[status].label}</option>`)
    .join('');

  const categoryOptions = categories.map((c) => `<option value="${c.name}"></option>`).join('');
  const brandOptions = brands.map((b) => `<option value="${b.name}"></option>`).join('');

  return `
    <form id="product-form" novalidate>
      <div class="mb-3">
        <label for="pf-image-upload-mount" class="form-label">Product Image</label>
        <div id="pf-image-upload-mount"></div>
      </div>

      <div class="row g-3">
        <div class="col-md-8">
          <label for="pf-name" class="form-label">Name</label>
          <input type="text" class="form-control" id="pf-name" value="${v('name')}" required>
          <div class="invalid-feedback" id="pf-error-name"></div>
        </div>
        <div class="col-md-4">
          <label for="pf-sku" class="form-label">SKU</label>
          <input type="text" class="form-control" id="pf-sku" value="${v('sku')}" required>
          <div class="invalid-feedback" id="pf-error-sku"></div>
        </div>

        <div class="col-md-6">
          <label for="pf-brand" class="form-label">Brand</label>
          <input type="text" class="form-control" id="pf-brand" list="pf-brand-list" value="${v('brand')}" required>
          <datalist id="pf-brand-list">${brandOptions}</datalist>
          <div class="invalid-feedback" id="pf-error-brand"></div>
        </div>
        <div class="col-md-6">
          <label for="pf-category" class="form-label">Category</label>
          <input type="text" class="form-control" id="pf-category" list="pf-category-list" value="${v('category')}" required>
          <datalist id="pf-category-list">${categoryOptions}</datalist>
          <div class="invalid-feedback" id="pf-error-category"></div>
        </div>

        <div class="col-12">
          <label for="pf-description" class="form-label">Description</label>
          <textarea class="form-control" id="pf-description" rows="3">${v('description')}</textarea>
        </div>

        <div class="col-md-4">
          <label for="pf-price" class="form-label">Price (₹)</label>
          <input type="number" min="0" step="0.01" class="form-control" id="pf-price" value="${v('price')}" required>
          <div class="invalid-feedback" id="pf-error-price"></div>
        </div>
        <div class="col-md-4">
          <label for="pf-discountPrice" class="form-label">Discount Price (₹)</label>
          <input type="number" min="0" step="0.01" class="form-control" id="pf-discountPrice" value="${v('discountPrice')}">
          <div class="invalid-feedback" id="pf-error-discountPrice"></div>
        </div>
        <div class="col-md-4">
          <label for="pf-stock" class="form-label">Stock</label>
          <input type="number" min="0" step="1" class="form-control" id="pf-stock" value="${v('stock')}" required>
          <div class="invalid-feedback" id="pf-error-stock"></div>
        </div>

        <div class="col-md-6">
          <label for="pf-status" class="form-label">Status</label>
          <select class="form-select" id="pf-status">${statusOptions}</select>
          <div class="invalid-feedback" id="pf-error-status"></div>
        </div>
        <div class="col-md-6">
          <label for="pf-tags" class="form-label">Tags <span class="small" style="color: var(--admin-text-muted);">(comma-separated)</span></label>
          <input type="text" class="form-control" id="pf-tags" value="${(v('tags', [])).join ? v('tags', []).join(', ') : ''}">
        </div>

        <div class="col-md-6">
          <div class="form-check form-switch mt-2">
            <input class="form-check-input" type="checkbox" role="switch" id="pf-featured" ${v('featured') ? 'checked' : ''}>
            <label class="form-check-label" for="pf-featured">Featured Product</label>
          </div>
        </div>
        <div class="col-md-6">
          <div class="form-check form-switch mt-2">
            <input class="form-check-input" type="checkbox" role="switch" id="pf-bestSeller" ${v('bestSeller') ? 'checked' : ''}>
            <label class="form-check-label" for="pf-bestSeller">Best Seller</label>
          </div>
        </div>
      </div>
    </form>`;
}
