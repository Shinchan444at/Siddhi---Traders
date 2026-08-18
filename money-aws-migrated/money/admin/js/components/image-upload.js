/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — components/image-upload.js
 * Reusable image-picker widget: live preview (via FileReader, before any
 * upload happens) + a progress bar the owning feature drives during the
 * actual Firebase Storage upload. This component NEVER touches Firebase
 * — it only hands the picked File back via onFileSelected; the feature
 * module is responsible for calling storage-service and reporting
 * progress back with setProgress()/hideProgress().
 * ==========================================================================
 */

const PLACEHOLDER_IMAGE = '../images/logo.png';
const MAX_FILE_SIZE_MB = 8;

export class ImageUpload {
  /**
   * @param {{container: Element, initialUrl?: string, onFileSelected?: (file: File) => void}} options
   */
  constructor({ container, initialUrl = '', onFileSelected }) {
    this.container = container;
    this.initialUrl = initialUrl;
    this.onFileSelected = onFileSelected;
    this.selectedFile = null;

    this.handleChange = this.handleChange.bind(this);

    this.render();
    this.container.addEventListener('change', this.handleChange);
  }

  render() {
    this.container.innerHTML = `
      <div class="d-flex align-items-center gap-3 mb-2">
        <img id="image-upload-preview-img" src="${this.initialUrl || PLACEHOLDER_IMAGE}" alt="Product image preview"
             style="width:96px; height:96px; object-fit:cover; border-radius: var(--admin-radius-sm); background: rgba(255,255,255,0.06); border: 1px solid var(--admin-border);">
        <div class="flex-grow-1">
          <input type="file" accept="image/*" class="form-control" id="image-upload-input" aria-label="Choose product image">
          <div class="small mt-1" style="color: var(--admin-text-muted);">JPG or PNG, up to ${MAX_FILE_SIZE_MB}MB. Compressed automatically before upload.</div>
        </div>
      </div>
      <div class="progress d-none" id="image-upload-progress-wrapper" style="height: 6px; background: rgba(255,255,255,0.08);">
        <div class="progress-bar" id="image-upload-progress-bar" role="progressbar" style="width: 0%; background: var(--admin-primary);"></div>
      </div>
      <div class="small text-danger mt-1 d-none" id="image-upload-error"></div>`;
  }

  handleChange(event) {
    if (event.target.id !== 'image-upload-input') return;
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.showError('Please select an image file.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      this.showError(`Image is too large — please choose a file under ${MAX_FILE_SIZE_MB}MB.`);
      event.target.value = '';
      return;
    }

    this.hideError();
    this.selectedFile = file;

    const reader = new FileReader();
    reader.onload = () => {
      const img = this.container.querySelector('#image-upload-preview-img');
      if (img) img.src = reader.result;
    };
    reader.readAsDataURL(file);

    if (typeof this.onFileSelected === 'function') this.onFileSelected(file);
  }

  /** @param {number} percent 0-100 */
  setProgress(percent) {
    const wrapper = this.container.querySelector('#image-upload-progress-wrapper');
    const bar = this.container.querySelector('#image-upload-progress-bar');
    if (!wrapper || !bar) return;
    wrapper.classList.remove('d-none');
    bar.style.width = `${percent}%`;
  }

  hideProgress() {
    const wrapper = this.container.querySelector('#image-upload-progress-wrapper');
    if (wrapper) wrapper.classList.add('d-none');
  }

  showError(message) {
    const el = this.container.querySelector('#image-upload-error');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('d-none');
  }

  hideError() {
    const el = this.container.querySelector('#image-upload-error');
    if (el) el.classList.add('d-none');
  }

  /** @returns {File|null} the picked file, or null if unchanged. */
  getSelectedFile() {
    return this.selectedFile;
  }

  destroy() {
    this.container.removeEventListener('change', this.handleChange);
  }
}
