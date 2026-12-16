import test from 'node:test';
import assert from 'node:assert/strict';
import DashboardView from '../src/js/views/DashboardView.js';
import AuthView from '../src/js/views/AuthView.js';

const app = {
  innerHTML: '',
  focus() {}
};
globalThis.document = { querySelector: () => app };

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
  assert.match(app.innerHTML, /Pending administrator review/);
  assert.match(app.innerHTML, /Approved/);
  assert.doesNotMatch(app.innerHTML, /private verification details/i);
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
