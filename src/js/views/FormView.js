import View from './View.js';
import { escapeHTML, getTodayDate } from '../logic/itemLogic.js';
import { imageSource } from './domHelpers.js';

const categories = ['Electronics', 'Personal Belongings', 'Identification Cards', 'School Supplies', 'Clothing', 'Accessories', 'Others'];

export default class FormView extends View {
  renderReport(type = 'lost', item = null) {
    const editing = Boolean(item);
    const currentType = item?.type || type;
    const dateValue = item?.date ? String(item.date).slice(0, 10) : '';
    const source = imageSource(item?.imageUrl);
    this.render(`
      <section class="form-page">
        <div class="form-shell">
          <a class="back-link" href="#/dashboard">← Back to dashboard</a>
          <p class="eyebrow">${editing ? 'Update your report' : 'Help the campus community'}</p>
          <h1>${editing ? 'Edit report' : currentType === 'found' ? 'Report a Found Item' : 'Report a Lost Item'}</h1>
          <p class="form-intro">${editing ? 'Keep the details of your report up to date.' : 'Share clear details so the right belongings can find their way home.'}</p>
          ${!editing ? `<div class="report-type-links"><span>Choose report:</span><a class="${currentType === 'lost' ? 'active' : ''}" href="#/report?type=lost">Lost item</a><a class="${currentType === 'found' ? 'active' : ''}" href="#/report?type=found">Found item</a></div>` : ''}
          <form id="report-form" data-edit-id="${escapeHTML(item?.id || '')}" data-type="${escapeHTML(currentType)}" novalidate>
            <div class="form-grid">
              <div class="form-field full">
                <label for="item-name">Item name (optional)</label>
                <input id="item-name" name="name" maxlength="100" value="${escapeHTML(item?.name || '')}" placeholder="e.g. Blue wireless headphones">
                <span class="field-error" data-error-for="name"></span>
                <span class="privacy-note">Leave blank to use the first line of your description as the report title.</span>
              </div>
              <div class="form-field">
                <label for="item-category">Category *</label>
                <select id="item-category" name="category" required>
                  <option value="">Choose a category</option>${categories.map((category) => `<option value="${escapeHTML(category)}" ${item?.category === category ? 'selected' : ''}>${escapeHTML(category)}</option>`).join('')}
                </select>
                <span class="field-error" data-error-for="category"></span>
              </div>
              <div class="form-field">
                <label for="item-date">${currentType === 'lost' ? 'Date lost' : 'Date found'} *</label>
                <input id="item-date" name="date" type="date" required value="${escapeHTML(dateValue)}" max="${getTodayDate()}">
                <span class="field-error" data-error-for="date"></span>
              </div>
              <div class="form-field full">
                <label for="item-description">Description *</label>
                <textarea id="item-description" name="description" maxlength="2000" required placeholder="Describe the item. Avoid sharing sensitive ID numbers or private details.">${escapeHTML(item?.description || '')}</textarea>
                <span class="field-error" data-error-for="description"></span>
              </div>
              <div class="form-field full">
                <label for="item-location">${currentType === 'lost' ? 'Location last seen' : 'Location found'} *</label>
                <input id="item-location" name="location" maxlength="200" required value="${escapeHTML(item?.location || '')}" placeholder="e.g. Main Library">
                <span class="field-error" data-error-for="location"></span>
              </div>
              ${currentType === 'lost' ? `<div class="form-field"><label for="item-value">Estimated value (PHP, optional)</label><input id="item-value" name="estimatedValue" type="number" min="0" step="0.01" value="${item?.estimatedValue ?? ''}" placeholder="0.00"><span class="field-error" data-error-for="estimatedValue"></span></div>` : ''}
              ${currentType === 'found' && !editing ? `<div class="form-field full"><label for="verification-details">Private verification details (optional)</label><textarea id="verification-details" name="verificationDetails" maxlength="1000" placeholder="Unique details that administrators can use to evaluate ownership claims.">${escapeHTML(item?.verificationDetails || '')}</textarea><span class="field-error" data-error-for="verificationDetails"></span><span class="privacy-note">Visible only to administrators. Do not include passwords, full ID numbers, or other highly sensitive information.</span></div>` : ''}
              <div class="form-field full">
                <label for="item-image">Item photograph (optional)</label>
                <input id="item-image" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif">
                <span class="field-error" data-error-for="image"></span>
                <img id="image-preview" class="image-preview" src="${source ? escapeHTML(source) : ''}" alt="Selected item photograph preview" ${source ? 'style="display:block"' : ''}>
                <span class="privacy-note">Optional JPG, PNG, WebP, or GIF image. Photos up to 5 MB are optimized and displayed on the public report when submitted.</span>
              </div>
              <div class="form-field full">
                <p class="privacy-note">Do not include phone numbers, addresses, or sensitive identification details. Your reports are associated with your account.</p>
                <div class="form-message" id="report-message" hidden></div>
                <button class="button button-primary form-submit" type="submit">${editing ? 'Save changes' : 'Submit report'}</button>
              </div>
            </div>
          </form>
        </div>
      </section>`);
  }

  addHandlerSubmit(handler) {
    this.app.querySelector('#report-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const { editId, type } = event.currentTarget.dataset;
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), { editId, type }, event.currentTarget);
    });
  }

  addHandlerImage(handler) {
    const input = this.app.querySelector('#item-image');
    input?.addEventListener('change', () => handler(input.files?.[0], this.app.querySelector('#image-preview')));
  }
}
