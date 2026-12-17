import View from './View.js';
import { escapeHTML, formatDate, formatStatus } from '../logic/itemLogic.js';
import { imageSource } from './domHelpers.js';

function card(item) {
  const source = imageSource(item.imageUrl);
  const ownerPhoto = imageSource(item.ownerPhotoUrl);
  const ownerName = item.ownerName || 'Campus user';
  const ownerInitial = escapeHTML(ownerName.trim().charAt(0).toUpperCase() || 'C');
  return `
    <article class="item-card">
      <div class="item-photo-wrap">
        ${source
          ? `<img class="item-photo" src="${escapeHTML(source)}" alt="${escapeHTML(item.name)}" loading="lazy">`
          : '<div class="item-photo-placeholder" role="img" aria-label="No photograph available">◇</div>'}
        <span class="type-badge ${escapeHTML(item.type)}">${escapeHTML(item.type)}</span>
      </div>
      <div class="item-card-body">
        <div class="item-title-row">
          <div><h3 class="item-title">${escapeHTML(item.name)}</h3><span class="item-category">${escapeHTML(item.category)}</span></div>
          <span class="status-badge ${escapeHTML(item.status || 'active')}">${escapeHTML(formatStatus(item.status || 'active'))}</span>
        </div>
        <div class="item-posted-by">${ownerPhoto
          ? `<img class="item-owner-avatar" src="${escapeHTML(ownerPhoto)}" alt="">`
          : `<span class="item-owner-avatar item-owner-avatar-fallback" aria-hidden="true">${ownerInitial}</span>`}<span>Posted by <strong>${escapeHTML(ownerName)}</strong></span></div>
        <div class="item-meta">
          <span>◷ ${formatDate(item.date || item.createdAt)}</span>
          <span>⌖ ${escapeHTML(item.location)}</span>
        </div>
        <a class="button button-outline button-small" href="#/item/${encodeURIComponent(item.id)}">View Details</a>
      </div>
    </article>`;
}

export default class HomeView extends View {
  constructor() {
    super();
    this.searchHandler = null;
    this.app.addEventListener('submit', (event) => {
      if (event.target.id !== 'home-search' || !this.searchHandler) return;
      event.preventDefault();
      this.searchHandler(new FormData(event.target).get('q')?.toString().trim() || '');
    });
  }

  renderHome(items = [], error = '') {
    this.render(`
      <section class="hero">
        <div class="hero-inner">
          <div class="hero-copy">
            <p class="eyebrow">DOrSU Campus Lost &amp; Found</p>
            <h1>Lost Something? <span>Let's Help You Find It.</span></h1>
            <p>FindIT brings DOrSU students and personnel together to report lost belongings, share found items, and help them make their way home.</p>
            <form class="search-box" id="home-search" role="search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 5 5"></path></svg>
              <label class="sr-only" for="home-query">Search item name or description</label>
              <input id="home-query" name="q" type="search" placeholder="Search a name, item, or place…" autocomplete="off">
              <button class="button button-primary" type="submit">Search</button>
            </form>
            <div class="hero-actions">
              <a class="button button-secondary" href="#/browse?type=lost">Browse Lost Items</a>
              <a class="button button-outline" href="#/browse?type=found">Browse Found Items</a>
            </div>
          </div>
          <div class="hero-visual">
            <img class="hero-photo" src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&amp;fit=crop&amp;w=1100&amp;q=85" alt="Personal belongings neatly arranged on a table" fetchpriority="high">
            <div class="hero-note"><span class="hero-note-icon" aria-hidden="true">⌖</span><div><strong>Good things find their way</strong><span>One campus, helping each other.</span></div></div>
          </div>
        </div>
      </section>
      <section class="section recent-section">
        <div class="container">
          <div class="section-topline">
            <div class="section-heading"><p class="eyebrow">The latest reports</p><h2>Recently Reported Items</h2></div>
            <a class="button button-outline button-small" href="#/browse">Browse all items <span aria-hidden="true">→</span></a>
          </div>
          ${items.length ? `<div class="item-grid">${items.slice(0, 3).map(card).join('')}</div>` : `
            <div class="empty-state"><h3>${error ? 'Listings unavailable' : 'No reports yet'}</h3><p>${escapeHTML(error || 'New campus reports will appear here. Be the first to share one.')}</p><a class="button button-primary" href="#/report">Report an item</a></div>`}
        </div>
      </section>
      <section class="section steps-section" id="how-it-works">
        <div class="container">
          <div class="section-heading"><p class="eyebrow">Simple and secure</p><h2>How FindIT Works</h2><p>Three thoughtful steps help the DOrSU community reconnect people with their belongings.</p></div>
          <div class="steps-grid">
            <article class="step-card"><div class="step-number">01</div><h3>Report a lost or found item</h3><p>Share a clear description, the date, and where the item was last seen or found.</p></article>
            <article class="step-card"><div class="step-number">02</div><h3>Browse and submit a claim</h3><p>Search campus reports. If a found item may be yours, tell us details that verify ownership.</p></article>
            <article class="step-card"><div class="step-number">03</div><h3>Verify and arrange return</h3><p>Claims are reviewed privately so the right belongings can be safely returned.</p></article>
          </div>
          <div class="guide-panel">
            <div><p class="eyebrow">Accessible media example</p><h3>Video with captions</h3><p>This playable sample demonstrates native video controls. Turn on English captions to follow the clip.</p></div>
            <video class="guide-video" controls preload="metadata" aria-label="Example nature video clip with English captions">
              <source src="https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" type="video/mp4">
              <track kind="captions" src="/src/assets/media/guide.vtt" srclang="en" label="English captions" default>
              Your browser does not support HTML video.
            </video>
          </div>
        </div>
      </section>`);
  }

  addHandlerSearch(handler) {
    this.searchHandler = handler;
  }
}
