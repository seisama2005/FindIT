import View from './View.js';
import { escapeHTML, formatDate, formatStatus } from '../logic/itemLogic.js';
import { imageSource } from './domHelpers.js';

const categories = ['Electronics', 'Personal Belongings', 'Identification Cards', 'School Supplies', 'Clothing', 'Accessories', 'Others'];

function itemCard(item) {
  const source = imageSource(item.imageUrl);
  const ownerPhoto = imageSource(item.ownerPhotoUrl);
  const ownerName = item.ownerName || 'Campus user';
  const ownerInitial = escapeHTML(ownerName.trim().charAt(0).toUpperCase() || 'C');
  const typeLabel = item.type === 'lost' ? 'Lost item' : 'Found item';
  return `
    <article class="item-card">
      <div class="item-photo-wrap">
        <span class="type-badge ${escapeHTML(item.type)}">${typeLabel}</span>
        ${source ? `<img class="item-photo" src="${escapeHTML(source)}" alt="${escapeHTML(item.name)}" loading="lazy">` : '<div class="item-photo-placeholder" role="img" aria-label="No photograph available">◇</div>'}
      </div>
      <div class="item-card-body">
        <div class="item-title-row">
          <div><h2 class="item-title">${escapeHTML(item.name)}</h2><span class="item-category">${escapeHTML(item.category)}</span></div>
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

function userDirectoryPanel(users, error) {
  let content = '';
  if (users === null) {
    content = '<p class="directory-message">Log in to view account status.</p><a href="#/login">Log in</a>';
  } else if (error) {
    content = `<p class="directory-message error" role="alert">Could not load users: ${escapeHTML(error)}</p>`;
  } else if (!users.length) {
    content = '<p class="directory-message">No users to show.</p>';
  } else {
    content = `<ul class="directory-user-list">${users.map((user) => {
      const active = user.active !== false;
      const photoUrl = imageSource(user.photoUrl);
      const avatar = photoUrl
        ? `<img class="directory-avatar" src="${escapeHTML(photoUrl)}" alt="" loading="lazy">`
        : `<span class="directory-avatar" aria-hidden="true">${escapeHTML(user.name.trim().charAt(0).toUpperCase() || '?')}</span>`;
      return `<li class="directory-user-row">${avatar}<strong>${escapeHTML(user.name)}</strong><span class="directory-status ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span></li>`;
    }).join('')}</ul>`;
  }
  const count = Array.isArray(users) ? users.length : '';
  return `<aside class="community-directory" aria-label="Community user account status">
    <h2>Users${count !== '' ? ` <span>${count}</span>` : ''}</h2>
    <p class="directory-hint">Account access status, not online presence.</p>
    ${content}
  </aside>`;
}

export default class BrowseView extends View {
  renderBrowse(result, filters = {}, loadError = '', users = null, userDirectoryError = '') {
    const items = result?.items || [];
    const pages = result?.pages || 0;
    const currentPage = Number(result?.page || filters.page || 1);
    this.render(`
      <section class="browse-header"><div class="container"><p class="eyebrow">Campus listings</p><h1>Browse Items</h1><p>Search recent lost and found reports from the DOrSU community.</p></div></section>
      <div class="container browse-layout">
        <form class="filter-panel" id="browse-filters">
          <h2>Filter results</h2>
          <div class="filter-field"><label for="filter-query">Search</label><input id="filter-query" name="q" type="search" value="${escapeHTML(filters.q || '')}" placeholder="Item or description"></div>
          <div class="filter-field"><label for="filter-type">Item type</label><select id="filter-type" name="type"><option value="">All types</option><option value="lost" ${filters.type === 'lost' ? 'selected' : ''}>Lost</option><option value="found" ${filters.type === 'found' ? 'selected' : ''}>Found</option></select></div>
          <div class="filter-field"><label for="filter-category">Category</label><select id="filter-category" name="category"><option value="">All categories</option>${categories.map((category) => `<option value="${escapeHTML(category)}" ${filters.category === category ? 'selected' : ''}>${escapeHTML(category)}</option>`).join('')}</select></div>
          <div class="filter-field"><label for="filter-location">Location</label><input id="filter-location" name="location" value="${escapeHTML(filters.location || '')}" placeholder="Campus building"></div>
          <div class="filter-field"><label for="filter-from">Reported from</label><input id="filter-from" name="from" type="date" value="${escapeHTML(filters.from || '')}"></div>
          <div class="filter-field"><label for="filter-to">Reported to</label><input id="filter-to" name="to" type="date" value="${escapeHTML(filters.to || '')}"></div>
          <div class="filter-field"><label for="filter-status">Status</label><select id="filter-status" name="status"><option value="">All statuses</option><option value="active" ${filters.status === 'active' ? 'selected' : ''}>Active</option><option value="claim_approved" ${filters.status === 'claim_approved' ? 'selected' : ''}>Claim approved</option><option value="returned" ${filters.status === 'returned' ? 'selected' : ''}>Returned</option></select></div>
          <button class="button button-primary" type="submit">Apply filters</button>
        </form>
        <section class="browse-results" aria-label="Item results">
          <div class="browse-toolbar"><p>${loadError ? 'Listings are currently unavailable.' : `${result?.total || 0} ${result?.total === 1 ? 'item' : 'items'} found`}</p>
            <label>Sort <select id="sort-items" aria-label="Sort items"><option value="newest" ${filters.sort !== 'oldest' ? 'selected' : ''}>Newest first</option><option value="oldest" ${filters.sort === 'oldest' ? 'selected' : ''}>Oldest first</option></select></label>
          </div>
          ${loadError ? `<div class="error-panel" role="alert"><h2>Could not load listings</h2><p>${escapeHTML(loadError)}</p></div>` :
            items.length ? `<div class="item-grid">${items.map(itemCard).join('')}</div>` : '<div class="empty-state"><h3>No matching items</h3><p>Try changing your search or filters.</p></div>'}
          ${pages > 1 ? `<nav class="pagination" aria-label="Item pages"><button data-page="${currentPage - 1}" ${currentPage <= 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>${Array.from({ length: pages }, (_, index) => index + 1).map((page) => `<button data-page="${page}" ${page === currentPage ? 'aria-current="page"' : ''}>${page}</button>`).join('')}<button data-page="${currentPage + 1}" ${currentPage >= pages ? 'disabled' : ''} aria-label="Next page">›</button></nav>` : ''}
        </section>
        ${userDirectoryPanel(users, userDirectoryError)}
      </div>`);
  }

  addHandlerFilters(handler) {
    this.app.querySelector('#browse-filters')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()));
    });
    this.app.querySelector('#sort-items')?.addEventListener('change', (event) => {
      handler({ sort: event.target.value });
    });
    this.app.querySelectorAll('[data-page]').forEach((button) => {
      button.addEventListener('click', () => handler({ page: button.dataset.page }));
    });
  }
}
