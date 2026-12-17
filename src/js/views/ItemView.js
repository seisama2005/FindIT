import View from './View.js';
import { escapeHTML, formatDate, formatCurrency, getReferenceLabel, formatStatus } from '../logic/itemLogic.js';
import { imageSource } from './domHelpers.js';

export default class ItemView extends View {
  renderItem(item) {
    const source = imageSource(item.imageUrl);
    const ownerPhoto = imageSource(item.ownerPhotoUrl);
    const ownerName = item.ownerName || 'Campus user';
    const ownerInitial = escapeHTML(ownerName.trim().charAt(0).toUpperCase() || 'C');
    const itemType = item.type === 'found' ? 'Found item' : 'Lost item';
    const action = item.type === 'found' && item.status === 'active'
      ? `<button class="button button-primary" type="button" data-action="show-claim">Submit a claim</button>`
      : item.type === 'found'
        ? `<p class="privacy-note">${item.status === 'claim_approved' ? 'A claim has been approved; return arrangements are in progress.' : item.status === 'returned' ? 'This item has been returned.' : 'Claims are not currently available for this item.'}</p>`
      : `<a class="button button-primary" href="#/browse?type=found&amp;location=${encodeURIComponent(item.location)}">Browse found items nearby</a><a class="button button-outline" href="#/report?type=found">Report a found item</a>`;
    this.render(`
      <section class="detail-section">
        <div class="container">
          <a class="back-link" href="#/browse">← Back to Browse Items</a>
          <article class="detail-card">
            ${source ? `<img class="detail-image" src="${escapeHTML(source)}" alt="${escapeHTML(item.name)}">` : '<div class="detail-image item-photo-placeholder" role="img" aria-label="No photograph available">◇</div>'}
            <div class="detail-content">
              <span class="type-badge ${escapeHTML(item.type)}">${itemType}</span>
              <h1>${escapeHTML(item.name)}</h1>
              <p class="detail-category">${escapeHTML(item.category)}</p>
              <div class="detail-posted-by">${ownerPhoto
                ? `<img class="detail-owner-avatar" src="${escapeHTML(ownerPhoto)}" alt="">`
                : `<span class="detail-owner-avatar detail-owner-avatar-fallback" aria-hidden="true">${ownerInitial}</span>`}<span>Posted by <strong>${escapeHTML(ownerName)}</strong></span></div>
              <span class="status-badge ${escapeHTML(item.status || 'active')}">${escapeHTML(formatStatus(item.status || 'active'))}</span>
              <p class="detail-description">${escapeHTML(item.description)}</p>
              <dl class="detail-list">
                <div><dt>${item.type === 'lost' ? 'Date lost' : 'Date found'}</dt><dd>${formatDate(item.date, { hour: 'numeric', minute: '2-digit' })}</dd></div>
                <div><dt>Location</dt><dd>${escapeHTML(item.location)}</dd></div>
                <div><dt>Date posted</dt><dd>${formatDate(item.createdAt)}</dd></div>
                <div><dt>Reference</dt><dd>${escapeHTML(getReferenceLabel(item))}</dd></div>
                ${item.type === 'lost' && item.estimatedValue !== null ? `<div><dt>Estimated value</dt><dd>${formatCurrency(item.estimatedValue)}</dd></div>` : ''}
              </dl>
              <div class="detail-actions">${action}<a class="button button-outline" href="#/browse">More items</a></div>
              <p class="privacy-note">For everyone's privacy, personal contact details are not shown publicly. Claims are shared only with the claimant and the person who posted this item.</p>
              <form class="claim-form" id="claim-form" hidden>
                <h2>Submit a private claim</h2>
                <div class="form-field"><label for="claim-explanation">Why do you believe this item is yours? *</label><textarea id="claim-explanation" name="explanation" minlength="10" required></textarea><span class="field-error" data-error-for="explanation"></span></div>
                <div class="form-field"><label for="claim-details">Additional identifying details</label><textarea id="claim-details" name="details" placeholder="Keep unique identifying details private; they help us verify ownership."></textarea></div>
                <div class="form-field"><label for="claim-photo">Supporting photograph (optional)</label><input id="claim-photo" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><img class="image-preview" id="claim-preview" alt="Selected supporting photograph preview"><span class="privacy-note">Claim photographs are not uploaded or shared. Use the private details field to describe identifying evidence.</span></div>
                <p class="privacy-note">Your claim and identifying details are private and visible only to you and the person who posted this found item.</p>
                <div class="form-message" id="claim-message" hidden></div>
                <button class="button button-primary" type="submit">Send private claim</button>
              </form>
            </div>
          </article>
        </div>
      </section>`);
  }

  addHandlerClaimToggle(handler) {
    this.app.querySelector('[data-action="show-claim"]')?.addEventListener('click', handler);
  }

  addHandlerClaimSubmit(handler) {
    this.app.querySelector('#claim-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget);
    });
  }

  addHandlerClaimImage(handler) {
    const input = this.app.querySelector('#claim-photo');
    input?.addEventListener('change', () => handler(input.files?.[0], this.app.querySelector('#claim-preview')));
  }
}
