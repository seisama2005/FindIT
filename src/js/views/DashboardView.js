import View from './View.js';
import { escapeHTML, formatDate, getReferenceLabel, formatStatus } from '../logic/itemLogic.js';
import { imageSource } from './domHelpers.js';

const userTabs = [
  ['overview', 'Overview'], ['lost', 'My Lost Items'], ['found', 'My Found Items'],
  ['claims', 'My Claim Requests'], ['received', 'Claim Requests'], ['settings', 'Account Settings']
];
const adminTabs = [
  ['overview', 'Overview'], ['lost', 'Manage Lost Items'], ['found', 'Manage Found Items'],
  ['claims', 'Manage Claims'], ['users', 'Manage Users'], ['activity', 'Reports & Activity'],
  ['settings', 'Account Settings']
];

function badge(value) {
  return `<span class="status-badge ${escapeHTML(value || 'active')}">${escapeHTML(formatStatus(value || 'active'))}</span>`;
}

function itemTable(items, admin = false, pendingByItem = {}) {
  if (!items.length) return '<div class="dashboard-empty">No reports to show.</div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Item</th><th>Reference</th><th>Location</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>
    ${items.map((item) => {
      const source = imageSource(item.imageUrl);
      return `<tr data-search="${escapeHTML(`${item.name} ${item.category} ${item.location} ${getReferenceLabel(item)}`.toLowerCase())}" data-status="${escapeHTML(item.status || 'active')}">
      <td>${source ? `<img class="dashboard-item-photo" src="${escapeHTML(source)}" alt="Photo of ${escapeHTML(item.name)}" loading="lazy">` : ''}<strong>${escapeHTML(item.name)}</strong><br><small>${escapeHTML(item.category)}</small>${admin && item.verificationDetails ? `<br><small class="verification-details"><strong>Private verification details:</strong> ${escapeHTML(item.verificationDetails)}</small>` : ''}</td>
      <td>${escapeHTML(getReferenceLabel(item))}</td><td>${escapeHTML(item.location)}</td><td>${formatDate(item.date || item.createdAt)}</td><td>${badge(item.status)}</td>
      <td><div class="table-actions">
        <a class="button button-outline" href="#/item/${encodeURIComponent(item.id)}">View</a>
        ${item.status === 'active' ? `<a class="button button-outline" href="#/report/edit/${encodeURIComponent(item.id)}">Edit</a>` : ''}
        ${admin && item.status === 'active' ? `<button class="button button-outline" data-action="return-item" data-id="${escapeHTML(item.id)}">Returned</button>` : ''}
        ${item.status === 'active' ? `<button class="button button-outline" data-action="delete-item" data-id="${escapeHTML(item.id)}">Remove</button>` : ''}
        ${!admin && item.type === 'found' ? `<a class="button button-outline" href="#/dashboard?tab=received">View claims${Number(pendingByItem[item.id] || 0) ? ` (${Number(pendingByItem[item.id])} pending)` : ''}</a>` : ''}
      </div></td>
    </tr>`;
    }).join('')}
  </tbody></table></div>`;
}

function claimsTable(claims, admin = false, users = [], items = []) {
  if (!claims.length) return '<div class="dashboard-empty">No claims to show.</div>';
  const userById = new Map(users.map((user) => [user.id, user]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Item</th>${admin ? '<th>Claimant</th>' : ''}<th>Submitted</th><th>Status</th><th>${admin ? 'Review' : 'Details'}</th></tr></thead><tbody>
    ${claims.map((claim) => `<tr data-search="${escapeHTML(`${claim.itemName || ''} ${claim.explanation || ''} ${userById.get(claim.userId)?.name || ''} ${userById.get(claim.userId)?.email || ''}`.toLowerCase())}" data-status="${escapeHTML(claim.status || '')}">
      <td><strong>${escapeHTML(claim.itemName || 'Found item')}</strong>${admin ? `<br><small>${escapeHTML(claim.explanation || '')}</small>${claim.details ? `<br><small><strong>Claim details:</strong> ${escapeHTML(claim.details)}</small>` : ''}${itemById.get(claim.itemId)?.verificationDetails ? `<br><small class="verification-details"><strong>Private verification details:</strong> ${escapeHTML(itemById.get(claim.itemId).verificationDetails)}</small>` : ''}${claim.imageUrl ? `<br><a href="${escapeHTML(imageSource(claim.imageUrl))}" target="_blank" rel="noopener noreferrer">Supporting photograph</a>` : ''}` : ''}</td>
      ${admin ? `<td>${escapeHTML(userById.get(claim.userId)?.name || 'Campus user')}<br><small>${escapeHTML(userById.get(claim.userId)?.email || '')}</small></td>` : ''}
      <td>${formatDate(claim.createdAt)}</td><td>${badge(claim.status)}</td>
      <td>${admin && claim.status === 'approved' ? `<button class="button button-primary button-small" data-action="claim-status" data-status="returned" data-id="${escapeHTML(claim.id)}">Mark returned</button>` : `<span class="privacy-note">${admin && claim.status === 'pending' ? 'Awaiting finder review' : 'Private claim'}</span>`}</td>
    </tr>`).join('')}
  </tbody></table></div>`;
}

function claimTimeline(claims) {
  if (!claims.length) return '<div class="dashboard-empty">You have not submitted any claim requests.</div>';
  const labels = {
    submitted: 'Claim submitted',
    pending: 'Pending review',
    approved: 'Approved',
    rejected: 'Rejected',
    returned: 'Returned'
  };
  return `<div class="claim-timeline">${claims.map((claim) => {
    const history = Array.isArray(claim.statusHistory) && claim.statusHistory.length
      ? claim.statusHistory
      : [
          { status: 'submitted', at: claim.createdAt },
          { status: 'pending', at: claim.createdAt },
          ...(claim.status !== 'pending' ? [{ status: claim.status, at: claim.updatedAt }] : [])
        ];
    const reference = claim.itemReference || getReferenceLabel({ id: claim.itemId });
    const itemImage = imageSource(claim.itemImageUrl);
    return `<article class="claim-timeline-card">
      <div class="claim-timeline-heading"><div class="claim-request-item">${itemImage ? `<img class="claim-request-photo" src="${escapeHTML(itemImage)}" alt="Photo of ${escapeHTML(claim.itemName || 'found item')}">` : ''}<div><h3>${escapeHTML(claim.itemName || 'Found item')}</h3><span class="privacy-note">Reference ${escapeHTML(reference)}</span></div></div>${badge(claim.status)}</div>
      <p class="claim-timeline-meta">Submitted ${formatDate(claim.createdAt, { hour: 'numeric', minute: '2-digit' })} · Last updated ${formatDate(claim.updatedAt, { hour: 'numeric', minute: '2-digit' })}</p>
      <ol>${history.map((entry) => `<li class="${entry.status === claim.status ? 'current' : ''}"><span>${escapeHTML(labels[entry.status] || entry.status)}</span><time>${formatDate(entry.at, { hour: 'numeric', minute: '2-digit' })}</time></li>`).join('')}</ol>
      <a class="button button-outline button-small" href="#/item/${encodeURIComponent(claim.itemId)}">View item</a>
    </article>`;
  }).join('')}</div>`;
}

function receivedClaimsPanel(claims) {
  if (!claims.length) return '<div class="dashboard-empty">No claim requests have been received for your found items.</div>';
  return `<div class="received-claims-list">${claims.map((claim) => {
    const imageUrl = imageSource(claim.itemImageUrl);
    const supportingImage = imageSource(claim.imageUrl);
    return `<article class="received-claim-card">
      <div class="received-claim-item">
        ${imageUrl ? `<img class="received-claim-photo" src="${escapeHTML(imageUrl)}" alt="Photo of ${escapeHTML(claim.itemName)}">` : '<div class="received-claim-photo received-claim-photo-empty" aria-label="No photograph available">◇</div>'}
        <div><h3>${escapeHTML(claim.itemName)}</h3><span class="privacy-note">Reference ${escapeHTML(claim.itemReference)}</span></div>
      </div>
      <dl class="received-claim-details">
        <div><dt>Claimant</dt><dd>${escapeHTML(claim.claimantName)}</dd></div>
        <div><dt>Submitted</dt><dd>${formatDate(claim.createdAt, { hour: 'numeric', minute: '2-digit' })}</dd></div>
        <div><dt>Status</dt><dd>${badge(claim.status)}</dd></div>
        <div class="full"><dt>Claim explanation</dt><dd>${escapeHTML(claim.explanation)}</dd></div>
        ${claim.details ? `<div class="full"><dt>Additional identifying details</dt><dd>${escapeHTML(claim.details)}</dd></div>` : ''}
        ${supportingImage ? `<div class="full"><dt>Supporting photograph</dt><dd><a class="button button-outline button-small" href="${escapeHTML(supportingImage)}" target="_blank" rel="noopener noreferrer">View supporting photograph</a></dd></div>` : ''}
      </dl>
      ${claim.status === 'pending' ? `<div class="table-actions"><button class="button button-primary" type="button" data-action="review-claim" data-status="approved" data-id="${escapeHTML(claim.id)}">Approve</button><button class="button button-outline" type="button" data-action="review-claim" data-status="rejected" data-id="${escapeHTML(claim.id)}">Reject</button></div>` : ''}
    </article>`;
  }).join('')}</div>`;
}

function notificationsPanel(notifications) {
  const unreadCount = notifications.filter((notification) => notification.read !== true).length;
  if (!notifications.length) return '<div class="dashboard-empty">No claim notifications.</div>';
  return `<section class="dashboard-panel"><h2>Claim notifications${unreadCount ? ` <span class="notification-count">${unreadCount}</span>` : ''}</h2><div class="notification-list">${notifications.slice(0, 5).map((notification) => `<article class="notification-row ${notification.read ? '' : 'unread'}"><div><strong>${escapeHTML(notification.message)}</strong><small>${formatDate(notification.createdAt, { hour: 'numeric', minute: '2-digit' })}</small></div>${notification.read ? '' : `<button class="button button-outline button-small" type="button" data-action="read-notification" data-id="${escapeHTML(notification.id)}">Mark read</button>`}</article>`).join('')}</div></section>`;
}

function statsCards(stats) {
  return `<div class="stat-grid">${stats.map(([label, value]) => `<article class="stat-card"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong></article>`).join('')}</div>`;
}

function chartPanel(title, rows, labelKey, countKey, formatLabel = (value) => value) {
  const maximum = Math.max(1, ...rows.map((row) => Number(row[countKey]) || 0));
  return `<section class="dashboard-panel chart-panel"><h2>${escapeHTML(title)}</h2><div class="chart-rows" role="list">${rows.map((row) => {
    const count = Number(row[countKey]) || 0;
    return `<div class="chart-row" role="listitem"><span>${escapeHTML(formatLabel(row[labelKey]))}</span><div class="chart-track" aria-hidden="true"><span style="width:${Math.round((count / maximum) * 100)}%"></span></div><strong>${count}</strong></div>`;
  }).join('')}</div></section>`;
}

function profileSettingsPanel(user, photoUrl, initial) {
  return `<section class="dashboard-panel"><h2>Account details</h2><form class="settings-form" id="profile-form">
    <div class="form-field"><label for="profile-name">Full name</label><input id="profile-name" name="name" value="${escapeHTML(user.name)}" required maxlength="100"><span class="field-error" data-error-for="name"></span></div>
    <div class="form-field"><label for="profile-email">Email address</label><input id="profile-email" value="${escapeHTML(user.email)}" disabled></div>
    <div class="form-field"><label for="profile-image">Profile photo</label><div class="profile-photo-preview" id="profile-photo-preview">${photoUrl ? `<img src="${escapeHTML(photoUrl)}" alt="Current profile photo">` : `<span class="avatar" aria-hidden="true">${initial}</span>`}</div><input id="profile-image" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="profile-image-hint"><small id="profile-image-hint">Optional. JPG, PNG, WebP, or GIF, up to 5 MB.</small></div>
    <div class="form-message" id="profile-message" hidden></div><button class="button button-primary" type="submit">Save account settings</button>
  </form></section>`;
}

function adminUserStatusPanel(users) {
  const rows = users.map((entry) => {
    const active = entry.active !== false;
    return `<li class="admin-user-row"><div class="admin-user-details"><strong>${escapeHTML(entry.name || 'Unnamed account')}</strong><small>${escapeHTML(entry.email || '')}</small></div><span class="account-status ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span></li>`;
  }).join('');
  return `<aside class="dashboard-panel admin-user-panel" aria-label="User account status">
    <h2>User accounts <span>${users.length}</span></h2>
    <p class="admin-user-hint">Account access status, not online presence.</p>
    ${users.length ? `<ul class="admin-user-list">${rows}</ul>` : '<div class="dashboard-empty">No user accounts to show.</div>'}
  </aside>`;
}

export default class DashboardView extends View {
  renderDashboard({ user, admin = false, tab = 'overview', items = [], claims = [], receivedClaims = [], notifications = [], adminData = null, filters = {}, message = '' }) {
    const tabs = admin ? adminTabs : userTabs;
    const photoUrl = imageSource(user.photoUrl);
    const initial = escapeHTML((user.name || 'U').slice(0, 1).toUpperCase());
    const displayItems = adminData?.items || items;
    const displayClaims = adminData?.claims || claims;
    const displayUsers = adminData?.users || [];
    let panel = '';
    let title = tabs.find(([key]) => key === tab)?.[1] || 'Overview';

    if (admin) {
      const stats = adminData?.stats || {};
      if (tab === 'overview') {
        panel = `<form class="dashboard-panel dashboard-toolbar overview-filters" id="admin-overview-filters">
            <label>From <input name="from" type="date" value="${escapeHTML(filters.from || '')}"></label>
            <label>To <input name="to" type="date" value="${escapeHTML(filters.to || '')}"></label>
            <label>Item status <select name="itemStatus"><option value="">All statuses</option>${[['active', 'Active'], ['claim_approved', 'Claim approved'], ['returned', 'Returned'], ['removed', 'Removed']].map(([value, label]) => `<option value="${value}" ${filters.itemStatus === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
            <label>Claim status <select name="claimStatus"><option value="">All statuses</option>${['pending', 'approved', 'rejected', 'returned'].map((value) => `<option value="${value}" ${filters.claimStatus === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label>
            <button class="button button-primary button-small" type="submit">Apply filters</button>
            <a class="button button-outline button-small" href="#/admin">Clear filters</a>
          </form>
          ${statsCards([['Total lost reports', stats.lost || 0], ['Total found reports', stats.found || 0], ['Pending claims', stats.pendingClaims || 0], ['Approved claims', stats.approvedClaims || 0], ['Returned items', stats.returned || 0], ['Registered users', stats.users || 0]])}
          <div class="admin-chart-grid">
            ${chartPanel('Lost versus found reports', [{ label: 'Lost', count: stats.lost || 0 }, { label: 'Found', count: stats.found || 0 }], 'label', 'count')}
            ${chartPanel('Monthly reports', stats.monthlyReports || [], 'month', 'count')}
            ${chartPanel('Claims by status', stats.claimStatuses || [], 'status', 'count')}
            ${chartPanel('Returned items by month', stats.monthlyReturned || [], 'month', 'count')}
          </div>
          <section class="dashboard-panel"><h2>Recent reports</h2>${itemTable(displayItems.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 6), true)}</section>
          <section class="dashboard-panel"><h2>Claim activity</h2>${claimsTable(displayClaims.filter((claim) => claim.status === 'pending').slice(0, 6), true, displayUsers, displayItems)}</section>`;
      } else if (tab === 'lost' || tab === 'found') {
        panel = `<section class="dashboard-panel"><div class="dashboard-toolbar"><input class="search-input" id="admin-item-search" type="search" placeholder="Search reports" aria-label="Search reports"><select id="admin-item-status" aria-label="Filter by status"><option value="">All statuses</option><option>active</option><option>claim_approved</option><option>returned</option><option>removed</option></select></div><div id="admin-item-results">${itemTable(displayItems.filter((item) => item.type === tab), true)}</div></section>`;
      } else if (tab === 'claims') {
        panel = `<section class="dashboard-panel"><div class="dashboard-toolbar"><input class="search-input" id="admin-claim-search" type="search" placeholder="Search item or claimant" aria-label="Search claims"><select id="admin-claim-status" aria-label="Filter by claim status"><option value="">All statuses</option><option>pending</option><option>approved</option><option>rejected</option><option>returned</option></select></div><div id="admin-claim-results">${claimsTable(displayClaims, true, displayUsers, displayItems)}</div></section>`;
      } else if (tab === 'users') {
        panel = `<section class="dashboard-panel"><div class="dashboard-toolbar"><input class="search-input" id="admin-user-search" type="search" placeholder="Search users" aria-label="Search users"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th><th>Account</th><th>Action</th></tr></thead><tbody>${displayUsers.map((entry) => `<tr data-search="${escapeHTML(`${entry.name} ${entry.email} ${entry.role}`.toLowerCase())}"><td>${escapeHTML(entry.name)}</td><td>${escapeHTML(entry.email)}</td><td>${escapeHTML(entry.role)}</td><td>${formatDate(entry.createdAt)}</td><td>${entry.active === false ? 'Inactive' : 'Active'}</td><td>${entry.role !== 'admin' ? `<button class="button button-outline button-small" data-action="toggle-user" data-id="${escapeHTML(entry.id)}" data-active="${entry.active === false ? 'true' : 'false'}">${entry.active === false ? 'Reactivate' : 'Deactivate'}</button>` : '—'}</td></tr>`).join('')}</tbody></table></div></section>`;
      } else if (tab === 'settings') {
        panel = profileSettingsPanel(user, photoUrl, initial);
      } else {
        const activity = [
          ...displayItems.map((item) => ({ label: `${item.type === 'lost' ? 'Lost report' : 'Found report'}: ${item.name}`, date: item.createdAt })),
          ...displayClaims.map((claim) => ({ label: `Claim ${claim.status}: ${claim.itemName}`, date: claim.createdAt }))
        ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 20);
        panel = `<section class="dashboard-panel"><h2>Recent system activity</h2>${activity.length ? `<div class="activity-list">${activity.map((entry) => `<div class="activity-row"><span>${escapeHTML(entry.label)}</span><time>${formatDate(entry.date, { hour: 'numeric', minute: '2-digit' })}</time></div>`).join('')}</div>` : '<div class="dashboard-empty">No activity recorded yet.</div>'}</section>
          <section class="dashboard-panel"><h2>All lost reports</h2>${itemTable(displayItems.filter((item) => item.type === 'lost'), true)}</section>
          <section class="dashboard-panel"><h2>All found reports</h2>${itemTable(displayItems.filter((item) => item.type === 'found'), true)}</section>`;
      }
    } else {
      const lost = items.filter((item) => item.type === 'lost');
      const found = items.filter((item) => item.type === 'found');
      const active = items.filter((item) => item.status === 'active').length;
      const pendingIncoming = receivedClaims.filter((claim) => claim.status === 'pending').length;
      const pendingSubmitted = claims.filter((claim) => claim.status === 'pending').length;
      const pendingByItem = receivedClaims.reduce((counts, claim) => {
        if (claim.status === 'pending') counts[claim.itemId] = (counts[claim.itemId] || 0) + 1;
        return counts;
      }, {});
      const returned = items.filter((item) => item.status === 'returned').length;
      if (tab === 'overview') {
        panel = `${statsCards([['Total reports', items.length], ['Active listings', active], ['Pending claim requests', pendingSubmitted], ['Pending requests received', pendingIncoming], ['Resolved items', returned]])}
          ${notificationsPanel(notifications)}
          <section class="dashboard-panel"><div class="section-topline"><h2>My recent reports</h2><a class="button button-primary button-small" href="#/report">+ Report an item</a></div>${itemTable(items.slice(0, 5), false, pendingByItem)}</section>`;
      } else if (tab === 'lost' || tab === 'found') {
        panel = `<section class="dashboard-panel"><div class="section-topline"><h2>${tab === 'lost' ? 'My lost items' : 'My found items'}</h2><a class="button button-primary button-small" href="#/report?type=${tab}">+ New report</a></div>${itemTable(tab === 'lost' ? lost : found, false, pendingByItem)}</section>`;
      } else if (tab === 'claims') {
        panel = `<section class="dashboard-panel"><h2>My Claim Requests</h2>${claimTimeline(claims)}</section>`;
      } else if (tab === 'received') {
        panel = `<section class="dashboard-panel"><h2>Claim Requests</h2>${receivedClaimsPanel(receivedClaims)}</section>`;
      } else {
        panel = profileSettingsPanel(user, photoUrl, initial);
      }
    }

    this.render(`
      <section class="dashboard-page"><div class="container dashboard-layout">
        <aside class="dashboard-sidebar">
          <div class="dashboard-user"><span class="avatar" aria-hidden="true">${photoUrl ? `<img class="avatar-image" src="${escapeHTML(photoUrl)}" alt="">` : initial}</span><div><strong>${escapeHTML(user.name)}</strong><small>${admin ? 'Administrator' : 'DOrSU member'}</small></div></div>
          <nav class="dashboard-nav" aria-label="${admin ? 'Administrator' : 'User'} dashboard">
            ${tabs.map(([key, label]) => `<button type="button" class="${tab === key ? 'active' : ''}" data-tab="${key}">${escapeHTML(label)}</button>`).join('')}
            <button type="button" data-action="logout">Log out</button>
          </nav>
        </aside>
        <div class="dashboard-content">
          <header class="dashboard-heading"><div><p class="eyebrow">${admin ? 'FindIT administration' : 'Your FindIT account'}</p><h1>${escapeHTML(title)}</h1><p>${admin ? 'Review campus listings, claims, and user accounts.' : `Welcome, ${escapeHTML(user.name)}.`}</p></div></header>
          ${message ? `<div class="error-panel" role="alert"><p>${escapeHTML(message)}</p></div>` : ''}
          ${admin && tab !== 'users' && tab !== 'settings'
            ? `<div class="admin-dashboard-grid"><div class="admin-dashboard-main">${panel}</div>${adminUserStatusPanel(displayUsers)}</div>`
            : panel}
        </div>
      </div></section>`);
  }

  addHandlerNavigation(handler) {
    this.app.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => handler(button.dataset.tab)));
  }

  addHandlerActions(handler) {
    this.app.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => handler(button.dataset.action, button.dataset)));
  }

  addHandlerProfile(handler) {
    const form = this.app.querySelector('#profile-form');
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()));
    });
    const imageInput = this.app.querySelector('#profile-image');
    const preview = this.app.querySelector('#profile-photo-preview');
    let previewUrl = '';
    imageInput?.addEventListener('change', () => {
      const image = imageInput.files?.[0];
      if (!image || !preview) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(image);
      preview.innerHTML = `<img src="${previewUrl}" alt="Selected profile photo preview">`;
    });
  }

  addHandlerAdminOverviewFilters(handler) {
    this.app.querySelector('#admin-overview-filters')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()));
    });
  }

  addHandlerAdminFilters(handler) {
    const filterRows = () => {
      const search = this.app.querySelector('#admin-item-search, #admin-claim-search, #admin-user-search')?.value.trim().toLowerCase() || '';
      const status = this.app.querySelector('#admin-item-status, #admin-claim-status')?.value || '';
      this.app.querySelectorAll('tbody tr[data-search]').forEach((row) => {
        row.hidden = !row.dataset.search.includes(search) || Boolean(status && row.dataset.status !== status);
      });
      handler();
    };
    ['#admin-item-search', '#admin-item-status', '#admin-claim-search', '#admin-claim-status', '#admin-user-search'].forEach((selector) => {
      this.app.querySelector(selector)?.addEventListener('input', filterRows);
      this.app.querySelector(selector)?.addEventListener('change', filterRows);
    });
  }
}
