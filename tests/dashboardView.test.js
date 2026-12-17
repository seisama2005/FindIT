import test from 'node:test';
import assert from 'node:assert/strict';
import DashboardView from '../src/js/views/DashboardView.js';
import AuthView from '../src/js/views/AuthView.js';
import FormView from '../src/js/views/FormView.js';
import BrowseView from '../src/js/views/BrowseView.js';

const app = {
  innerHTML: '',
  focus() {}
};
globalThis.document = { querySelector: () => app };
globalThis.window = { location: { origin: 'https://findit.test' } };

test('entry screen offers login, registration, and public visitor browsing', () => {
  const view = new AuthView();
  view.renderWelcome();

  assert.match(app.innerHTML, /Welcome to FindIT/);
  assert.match(app.innerHTML, /href="#\/login">Log in/);
  assert.match(app.innerHTML, /href="#\/register">Register/);
  assert.match(app.innerHTML, /href="#\/browse">Continue as a visitor/);
});

test('registration asks for password confirmation and login keeps password recovery', () => {
  const view = new AuthView();
  view.renderAuth('register');
  assert.match(app.innerHTML, /name="confirmPassword"/);
  assert.match(app.innerHTML, /id="google-signin-button"/);
  assert.match(app.innerHTML, /Continue with Google/);
  assert.equal((app.innerHTML.match(/data-password-toggle=/g) || []).length, 2);

  view.renderAuth('login');
  assert.match(app.innerHTML, /href="#\/forgot-password">Forgot Password\?/);
  assert.doesNotMatch(app.innerHTML, /name="confirmPassword"/);
  assert.equal((app.innerHTML.match(/data-password-toggle=/g) || []).length, 1);
});

test('report form does not require an item name and explains the generated title', () => {
  const view = new FormView();
  view.renderReport('lost');

  assert.match(app.innerHTML, /Item name \(optional\)/);
  assert.match(app.innerHTML, /Leave blank to use the first line of your description/);
  assert.doesNotMatch(app.innerHTML, /id="item-name"[^>]*required/);
});

test('browse cards show lost/found labels above photos and signed-in users see account statuses', () => {
  const view = new BrowseView();
  view.renderBrowse({
    items: [
      { id: 'lost-1', type: 'lost', name: 'Wallet', category: 'Personal Belongings', status: 'active', imageUrl: 'https://images.example/wallet.jpg', ownerName: 'Owner One', ownerPhotoUrl: 'https://res.cloudinary.com/test/owner-one.jpg' },
      { id: 'found-1', type: 'found', name: 'Charger', category: 'Electronics', status: 'active', imageUrl: 'https://images.example/charger.jpg', ownerName: 'Owner Two' }
    ],
    total: 2,
    pages: 1
  }, {}, '', [
    { name: 'Active User', active: true, photoUrl: 'https://res.cloudinary.com/test/profile.jpg' },
    { name: 'Inactive User', active: false }
  ]);

  const lostBadge = app.innerHTML.indexOf('<span class="type-badge lost">Lost item</span>');
  const lostPhoto = app.innerHTML.indexOf('class="item-photo" src="https://images.example/wallet.jpg"');
  assert.ok(lostBadge >= 0 && lostBadge < lostPhoto);
  assert.match(app.innerHTML, /type-badge found">Found item/);
  assert.match(app.innerHTML, /directory-status active">Active/);
  assert.match(app.innerHTML, /directory-status inactive">Inactive/);
  assert.match(app.innerHTML, /class="directory-avatar" src="https:\/\/res\.cloudinary\.com\/test\/profile\.jpg" alt=""/);
  assert.match(app.innerHTML, /class="directory-avatar" aria-hidden="true">I</);
  assert.match(app.innerHTML, /Active User/);
  assert.match(app.innerHTML, /Inactive User/);
  assert.match(app.innerHTML, /item-owner-avatar" src="https:\/\/res\.cloudinary\.com\/test\/owner-one\.jpg"/);
  assert.match(app.innerHTML, /Posted by <strong>Owner One/);
  assert.doesNotMatch(app.innerHTML, /active@example\.edu|inactive@example\.edu/);
});

test('email verification screens support pending, resend, and verified states', () => {
  const view = new AuthView();
  view.renderVerificationPending('person+test@example.edu');
  assert.match(app.innerHTML, /six-digit code/i);
  assert.match(app.innerHTML, /person\+test@example\.edu/);
  assert.match(app.innerHTML, /name="code"/);
  assert.match(app.innerHTML, /autocomplete="one-time-code"/);
  assert.match(app.innerHTML, /href="#\/resend-verification\?email=person%2Btest%40example\.edu"/);

  view.renderResendVerification('person@example.edu');
  assert.match(app.innerHTML, /id="resend-verification-form"/);
  assert.match(app.innerHTML, /value="person@example\.edu"/);
  assert.match(app.innerHTML, /Send verification code/);

  view.renderEmailVerification('Email verified. You can now sign in.', true);
  assert.match(app.innerHTML, /Email verified/);
  assert.match(app.innerHTML, /href="#\/login">Go to login/);
  view.renderEmailVerification('This verification code is invalid or expired.');
  assert.match(app.innerHTML, /href="#\/resend-verification">Request a new code/);
});

test('user claim dashboard renders the private status timeline without item verification details', () => {
  const view = new DashboardView();
  view.renderDashboard({
    user: { name: 'Test User', email: 'user@example.edu' },
    tab: 'claims',
    claims: [{
      id: 'claim-1',
      itemId: 'item-1',
      itemName: 'Blue headphones',
      itemReference: 'FIT-12345678',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-11T00:00:00.000Z',
      status: 'approved',
      statusHistory: [
        { status: 'submitted', at: '2026-12-10T00:00:00.000Z' },
        { status: 'pending', at: '2026-12-10T00:00:00.000Z' },
        { status: 'approved', at: '2026-12-11T00:00:00.000Z' }
      ]
    }]
  });

  assert.match(app.innerHTML, /Blue headphones/);
  assert.match(app.innerHTML, /FIT-12345678/);
  assert.match(app.innerHTML, /Claim submitted/);
  assert.match(app.innerHTML, /Pending review/);
  assert.match(app.innerHTML, /Approved/);
  assert.match(app.innerHTML, /My Claim Requests/);
  assert.doesNotMatch(app.innerHTML, /private verification details/i);
});

test('user dashboard separates received claims and pending notifications', () => {
  const view = new DashboardView();
  view.renderDashboard({
    user: { name: 'Finder', email: 'finder@example.edu' },
    tab: 'received',
    receivedClaims: [{
      id: 'claim-1',
      itemId: 'found-1',
      itemName: 'Black wallet',
      itemReference: 'FIT-FOUND1',
      itemImageUrl: 'https://res.cloudinary.com/test/wallet.jpg',
      claimantName: 'Claimant',
      explanation: 'I can describe the cards inside.',
      details: 'A small blue transit card.',
      status: 'pending',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z'
    }],
    notifications: [{
      id: 'notification-1',
      message: 'Claimant submitted a claim for Black wallet.',
      read: false,
      createdAt: '2026-12-10T00:00:00.000Z'
    }],
    items: [{ id: 'found-1', type: 'found', name: 'Black wallet', status: 'active' }]
  });

  assert.match(app.innerHTML, /Claim Requests/);
  assert.match(app.innerHTML, /Black wallet/);
  assert.match(app.innerHTML, /Claimant/);
  assert.match(app.innerHTML, /I can describe the cards inside/);
  assert.match(app.innerHTML, /A small blue transit card/);
  assert.match(app.innerHTML, /data-status="approved" data-id="claim-1">Approve/);
  assert.match(app.innerHTML, /data-status="rejected" data-id="claim-1">Reject/);
});

test('account settings allow editing the name and uploading an optional profile photo', () => {
  const view = new DashboardView();
  view.renderDashboard({
    user: { name: 'Test User', email: 'user@example.edu', photoUrl: 'https://res.cloudinary.com/test/profile.jpg' },
    tab: 'settings'
  });

  assert.match(app.innerHTML, /name="name" value="Test User"/);
  assert.match(app.innerHTML, /name="image" type="file"/);
  assert.match(app.innerHTML, /Current profile photo/);
  assert.match(app.innerHTML, /user@example\.edu/);
  assert.match(app.innerHTML, /up to 5 MB/);
});

test('administrator account settings also expose the profile editor', () => {
  const view = new DashboardView();
  view.renderDashboard({
    user: { name: 'Test Admin', email: 'admin@example.edu' },
    admin: true,
    tab: 'settings',
    adminData: {}
  });

  assert.match(app.innerHTML, /name="name" value="Test Admin"/);
  assert.match(app.innerHTML, /name="image" type="file"/);
});

test('administrator dashboard shows account status in a private user sidebar', () => {
  const view = new DashboardView();
  view.renderDashboard({
    user: { name: 'Test Admin', email: 'admin@example.edu' },
    admin: true,
    adminData: {
      users: [
        { id: 'user-1', name: 'Active User', email: 'active@example.edu', active: true },
        { id: 'user-2', name: 'Inactive User', email: 'inactive@example.edu', active: false }
      ]
    }
  });

  assert.match(app.innerHTML, /class="dashboard-panel admin-user-panel"/);
  assert.match(app.innerHTML, /Active User/);
  assert.match(app.innerHTML, /account-status active">Active/);
  assert.match(app.innerHTML, /Inactive User/);
  assert.match(app.innerHTML, /account-status inactive">Inactive/);

  view.renderDashboard({
    user: { name: 'Regular User', email: 'user@example.edu' },
    items: [],
    claims: []
  });
  assert.doesNotMatch(app.innerHTML, /admin-user-panel/);
});

test('administrator overview renders private claim context and database metric charts', () => {
  const view = new DashboardView();
  const secretDetail = 'Small scratch inside right ear cup.';
  view.renderDashboard({
    user: { name: 'Test Admin', email: 'admin@example.edu' },
    admin: true,
    adminData: {
      stats: {
        lost: 2,
        found: 3,
        pendingClaims: 1,
        approvedClaims: 1,
        returned: 1,
        users: 5,
        claimStatuses: [{ status: 'pending', count: 1 }],
        monthlyReports: [{ month: 'Dec 26', count: 2 }],
        monthlyReturned: [{ month: 'Dec 26', count: 1 }]
      },
      items: [{
        id: 'item-1',
        type: 'found',
        name: 'Blue headphones',
        category: 'Electronics',
        location: 'Library',
        date: '2026-12-10T00:00:00.000Z',
        createdAt: '2026-12-10T00:00:00.000Z',
        status: 'active',
        verificationDetails: secretDetail
      }],
      claims: [{
        id: 'claim-1',
        itemId: 'item-1',
        itemName: 'Blue headphones',
        userId: 'user-1',
        explanation: 'I can identify the unique mark.',
        status: 'pending',
        createdAt: '2026-12-10T00:00:00.000Z'
      }],
      users: [{ id: 'user-1', name: 'Test User', email: 'user@example.edu' }]
    }
  });

  assert.match(app.innerHTML, /Total lost reports/);
  assert.match(app.innerHTML, /Approved claims/);
  assert.match(app.innerHTML, /Monthly reports/);
  assert.match(app.innerHTML, /Claims by status/);
  assert.ok(app.innerHTML.includes(secretDetail));
});
