import * as model from './model.js?v=5';
import View from './views/View.js';
import HomeView from './views/HomeView.js?v=3';
import BrowseView from './views/BrowseView.js?v=6';
import ItemView from './views/ItemView.js?v=3';
import FormView from './views/FormView.js?v=2';
import AuthView from './views/AuthView.js';
import DashboardView from './views/DashboardView.js?v=2';
import {
  ValidationError,
  validateClaim,
  validateCredentials,
  validateForgotPassword,
  validatePasswordReset,
  validateProfile,
  validateReport
} from './logic/validation.js';

const view = new View();
const homeView = new HomeView();
const browseView = new BrowseView();
const itemView = new ItemView();
const formView = new FormView();
const authView = new AuthView();
const dashboardView = new DashboardView();

let currentItem;
let currentBrowseFilters = {};
let navigationId = 0;

function routeFromHash() {
  const raw = window.location.hash.slice(1) || '/';
  const separator = raw.indexOf('?');
  const path = separator === -1 ? raw : raw.slice(0, separator);
  return { path: path.replace(/\/+$/, '') || '/', params: new URLSearchParams(separator === -1 ? '' : raw.slice(separator + 1)) };
}

function showNotice(element, message, isError = false) {
  if (!element) return;
  element.hidden = false;
  element.classList.toggle('error', isError);
  element.textContent = message;
}

function displayFieldErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach((element) => { element.textContent = ''; });
  form.querySelectorAll('.field-invalid').forEach((element) => {
    element.classList.remove('field-invalid');
    element.removeAttribute('aria-invalid');
  });
  for (const [field, message] of Object.entries(errors)) {
    const input = form.elements.namedItem(field);
    if (input && 'classList' in input) {
      input.classList.add('field-invalid');
      input.setAttribute('aria-invalid', 'true');
    }
    const error = form.querySelector(`[data-error-for="${field}"]`);
    if (error) error.textContent = message;
  }
}

function validateForm(form, validator, values) {
  try {
    validator(values);
    displayFieldErrors(form, {});
    return true;
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    displayFieldErrors(form, error.errors);
    return false;
  }
}

function setLoading(form, loading, label) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  button.disabled = loading;
  if (loading) {
    button.dataset.originalLabel = button.textContent;
    button.textContent = label;
  } else if (button.dataset.originalLabel) {
    button.textContent = button.dataset.originalLabel;
    delete button.dataset.originalLabel;
  }
}

function navigateTo(destination) {
  window.location.hash = destination;
}

function updateBrowseRoute(filters) {
  currentBrowseFilters = { ...currentBrowseFilters, ...filters };
  if (filters.page === undefined && (filters.q !== undefined || filters.type !== undefined ||
      filters.category !== undefined || filters.location !== undefined || filters.from !== undefined ||
      filters.to !== undefined || filters.status !== undefined)) currentBrowseFilters.page = 1;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(currentBrowseFilters)) {
    if (value !== '' && value !== undefined && value !== null) query.set(key, String(value));
  }
  navigateTo(`/browse${query.size ? `?${query}` : ''}`);
}

function showHome(routeId) {
  homeView.renderHome([]);
  homeView.addHandlerSearch((query) => navigateTo(`/browse?q=${encodeURIComponent(query)}`));
  model.fetchItems({ limit: 3 }).then(({ items }) => {
    if (routeId === navigationId) homeView.renderHome(items);
  })
    .catch((error) => {
      if (routeId === navigationId) homeView.renderHome([], error.message);
    });
}

async function showBrowse(params, routeId) {
  currentBrowseFilters = Object.fromEntries(params.entries());
  if (!currentBrowseFilters.sort) currentBrowseFilters.sort = 'newest';
  if (!currentBrowseFilters.page) currentBrowseFilters.page = 1;
  browseView.renderSpinner('Loading campus reports…');
  let result;
  let error = '';
  let users = null;
  let userDirectoryError = '';
  try {
    result = await model.fetchItems(currentBrowseFilters);
  } catch (requestError) {
    error = requestError.message;
  }
  if (model.state.auth?.token) {
    try {
      users = await model.fetchUserDirectory();
    } catch (requestError) {
      users = model.state.auth?.token ? [] : null;
      userDirectoryError = requestError.message;
    }
  }
  if (routeId !== navigationId) return;
  browseView.renderBrowse(result, currentBrowseFilters, error, users, userDirectoryError);
  browseView.addHandlerFilters((updated) => updateBrowseRoute(updated));
}

async function showItem(id, routeId) {
  itemView.renderSpinner('Loading item details…');
  try {
    const item = await model.fetchItem(id);
    if (routeId !== navigationId) return;
    currentItem = item;
    itemView.renderItem(currentItem);
    itemView.addHandlerClaimToggle(() => {
      if (!model.state.auth?.user) {
        view.toast('Log in to submit a private claim.', 'error');
        return navigateTo('/login');
      }
      const form = itemView.app.querySelector('#claim-form');
      form.hidden = false;
      form.querySelector('textarea')?.focus();
    });
    itemView.addHandlerClaimImage((file, preview) => {
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        view.toast('Choose a JPG, PNG, WebP, or GIF image under 5 MB.', 'error');
        return;
      }
      preview.src = URL.createObjectURL(file);
      preview.style.display = 'block';
    });
    itemView.addHandlerClaimSubmit(async (values, form) => {
      if (!validateForm(form, validateClaim, values)) return;
      setLoading(form, true, 'Sending claim…');
      try {
        const claim = await model.submitClaim({ itemId: currentItem.id, explanation: values.explanation, details: values.details || '', imageUrl: '' });
        if (routeId !== navigationId) return;
        showNotice(form.querySelector('#claim-message'), `Claim submitted as ${claim.id}. You can track its status in your dashboard.`);
        form.reset();
        form.querySelector('#claim-preview').style.display = 'none';
      } catch (error) {
        showNotice(form.querySelector('#claim-message'), error.message, true);
      } finally {
        setLoading(form, false);
      }
    });
  } catch (error) {
    if (routeId === navigationId) itemView.renderError(error.message, 'Item unavailable');
  }
}

async function showReport(type, editId = '', routeId) {
  if (!model.state.auth?.user) {
    view.toast('Log in to create or edit a report.', 'error');
    return navigateTo('/login');
  }
  let item = null;
  if (editId) {
    formView.renderSpinner('Loading your report…');
    try {
      item = await model.fetchItem(editId);
      if (routeId !== navigationId) return;
      const mine = await model.fetchMyItems();
      if (routeId !== navigationId) return;
      if (!mine.some((entry) => entry.id === editId) && model.state.auth.user.role !== 'admin') {
        return formView.renderError('You can only edit reports that belong to your account.', 'Access denied');
      }
    } catch (error) {
      if (routeId !== navigationId) return;
      return formView.renderError(error.message, 'Report unavailable');
    }
  }
  formView.renderReport(type, item);
  formView.addHandlerImage((file, preview) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      view.toast('Choose a JPG, PNG, WebP, or GIF image under 5 MB.', 'error');
      return;
    }
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
  });
  formView.addHandlerSubmit(async (values, options, form) => {
    if (!validateForm(form, validateReport, values)) return;
    setLoading(form, true, options.editId ? 'Saving…' : 'Submitting…');
    try {
      const report = {
        name: values.name,
        category: values.category,
        description: values.description,
        date: values.date,
        location: values.location,
        type: options.type,
        estimatedValue: values.estimatedValue || null,
        ...(options.type === 'found' && values.verificationDetails !== undefined
          ? { verificationDetails: values.verificationDetails }
          : {})
      };
      const imageFile = values.image && typeof values.image === 'object' && values.image.size > 0
        ? values.image
        : undefined;
      const saved = await model.saveItem(report, options.editId || undefined, imageFile);
      if (routeId !== navigationId) return;
      view.toast(saved.cleanupPending
        ? 'Report saved, but old photo cleanup is queued for retry.'
        : `Report ${options.editId ? 'updated' : 'submitted'} · Reference ${saved.reference || saved.id}.`,
      saved.cleanupPending ? 'error' : 'success');
      navigateTo('/dashboard');
    } catch (error) {
      showNotice(form.querySelector('#report-message'), error.message, true);
    } finally {
      setLoading(form, false);
    }
  });
}

function showAuth(mode, routeId) {
  if (model.state.auth?.user) return navigateTo(model.state.auth.user.role === 'admin' ? '/admin' : '/dashboard');
  authView.renderAuth(mode);
  authView.addHandlerPasswordToggles();
  authView.addHandlerSubmit(async (values, authMode, form) => {
    if (!validateForm(form, (data) => validateCredentials(data, authMode === 'register'), values)) return;
    setLoading(form, true, authMode === 'register' ? 'Creating account…' : 'Logging in…');
    try {
      if (authMode === 'register') {
        await model.register(values);
        if (routeId !== navigationId) return;
        showEmailVerification(values.email.trim(), routeId);
        return;
      }
      const user = await model.login(values);
      if (routeId !== navigationId) return;
      view.setHeaderUser(user);
      view.toast(`Welcome${user.name ? `, ${user.name}` : ''}!`);
      navigateTo(user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (error) {
      showNotice(form.querySelector('#auth-message'), error.message, true);
    } finally {
      setLoading(form, false);
    }
  });
  authView.addHandlerGoogleSignIn(async (button) => {
    const message = authView.app.querySelector('#google-auth-message');
    const originalMarkup = button.innerHTML;
    button.disabled = true;
    button.textContent = 'Connecting to Google…';
    try {
      const { config } = await model.fetchGoogleAuthConfig();
      const { getGoogleIdToken } = await import('./googleAuth.js');
      const idToken = await getGoogleIdToken(config);
      if (routeId !== navigationId) return;
      const user = await model.loginWithGoogle(idToken);
      if (routeId !== navigationId) return;
      view.setHeaderUser(user);
      view.toast(`Welcome${user.name ? `, ${user.name}` : ''}!`);
      navigateTo(user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (error) {
      if (routeId !== navigationId) return;
      const text = error.code === 'auth/popup-closed-by-user'
        ? 'The Google sign-in window was closed before finishing.'
        : error.code === 'auth/popup-blocked'
          ? 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.'
          : error.message;
      showNotice(message, text || 'Google sign-in could not be completed.', true);
    } finally {
      button.disabled = false;
      button.innerHTML = originalMarkup;
    }
  });
}

function showForgotPassword(routeId) {
  authView.renderForgotPassword();
  authView.addHandlerForgotPassword(async (values, form) => {
    if (!validateForm(form, validateForgotPassword, values)) return;
    setLoading(form, true, 'Checking request…');
    try {
      const result = await model.requestPasswordReset(values.email.trim());
      if (routeId !== navigationId) return;
      showNotice(form.querySelector('#forgot-password-message'), result.message);
    } catch (error) {
      if (routeId === navigationId) {
        showNotice(form.querySelector('#forgot-password-message'), error.message, true);
      }
    } finally {
      setLoading(form, false);
    }
  });
}

function showResendVerification(email, routeId) {
  authView.renderResendVerification(email);
  authView.addHandlerResendVerification(async (values, form) => {
    if (!validateForm(form, validateForgotPassword, values)) return;
    setLoading(form, true, 'Sending…');
    try {
      const result = await model.resendVerificationEmail(values.email.trim());
      if (routeId !== navigationId) return;
      showNotice(form.querySelector('#verification-resend-message'), result.message);
    } catch (error) {
      if (routeId === navigationId) {
        showNotice(form.querySelector('#verification-resend-message'), error.message, true);
      }
    } finally {
      setLoading(form, false);
    }
  });
}

function showEmailVerification(email, routeId) {
  if (!email) {
    authView.renderEmailVerification('Enter your email address to request a verification code.');
    return;
  }
  authView.renderVerificationPending(email);
  authView.addHandlerVerifyEmail(async (values, form) => {
    if (!/^\d{6}$/.test(String(values.code || ''))) {
      displayFieldErrors(form, { code: 'Enter the six-digit code from your email.' });
      return;
    }
    displayFieldErrors(form, {});
    setLoading(form, true, 'Verifying…');
    try {
      const result = await model.verifyEmail(values.email, values.code);
      if (routeId !== navigationId) return;
      authView.renderEmailVerification(result.message, true);
    } catch (error) {
      if (routeId === navigationId) {
        showNotice(form.querySelector('#email-verification-message'), error.message, true);
      }
    } finally {
      setLoading(form, false);
    }
  });
}

function showResetPassword(token, routeId) {
  authView.renderResetPassword(token);
  authView.addHandlerResetPassword(async (values, form) => {
    if (!validateForm(form, validatePasswordReset, values)) return;
    setLoading(form, true, 'Updating password…');
    try {
      await model.resetPassword(values);
      if (routeId !== navigationId) return;
      model.clearAuth();
      view.setHeaderUser(null);
      authView.renderPasswordResetComplete();
    } catch (error) {
      if (routeId === navigationId) {
        showNotice(form.querySelector('#reset-password-message'), error.message, true);
      }
    } finally {
      setLoading(form, false);
    }
  });
}

async function showDashboard(admin, tab, routeId, filters = {}) {
  if (!model.state.auth?.token) {
    view.toast('Log in to open your dashboard.', 'error');
    return navigateTo('/login');
  }
  dashboardView.renderSpinner('Loading your dashboard…');
  try {
    const user = await model.fetchCurrentUser();
    if (routeId !== navigationId) return;
    if (admin && user.role !== 'admin') {
      view.toast('Administrator access is required.', 'error');
      return navigateTo('/dashboard');
    }
    const data = admin
      ? { adminData: await model.fetchAdminOverview(filters) }
      : {
          items: await model.fetchMyItems(),
          claims: await model.fetchMyClaims(),
          receivedClaims: await model.fetchReceivedClaims(),
          notifications: await model.fetchNotifications()
        };
    if (routeId !== navigationId) return;
    dashboardView.renderDashboard({ user, admin, tab, filters, ...data });
    dashboardView.addHandlerNavigation((newTab) => navigateTo(`${admin ? '/admin' : '/dashboard'}?tab=${encodeURIComponent(newTab)}`));
    dashboardView.addHandlerActions((action, dataAttrs) => handleDashboardAction(action, dataAttrs, admin, tab, routeId));
    dashboardView.addHandlerProfile((values) => handleProfileUpdate(values, routeId, admin));
    dashboardView.addHandlerAdminFilters(() => {});
    dashboardView.addHandlerAdminOverviewFilters((updated) => {
      const query = new URLSearchParams({ tab: 'overview' });
      for (const [key, value] of Object.entries(updated)) {
        if (value) query.set(key, String(value));
      }
      navigateTo(`/admin?${query}`);
    });
  } catch (error) {
    if (routeId !== navigationId) return;
    dashboardView.renderDashboard({ user: model.state.auth?.user || { name: 'Member', email: '' }, admin, tab, message: error.message });
  }
}

async function reloadDashboard(admin, tab, routeId) {
  if (routeId === navigationId) await showDashboard(admin, tab, routeId);
}

async function handleDashboardAction(action, data, admin, tab, routeId) {
  if (action === 'logout') {
    model.clearAuth();
    view.setHeaderUser(null);
    view.toast('You have logged out.');
    return navigateTo('/');
  }
  try {
    if (action === 'delete-item') {
      if (!window.confirm('Remove this report? It will no longer appear in public listings.')) return;
      const result = await model.deleteItem(data.id);
      if (routeId !== navigationId) return;
      view.toast(result?.message || 'Report removed.', result?.cleanupPending ? 'error' : 'success');
      return reloadDashboard(admin, tab, routeId);
    }
    if (action === 'return-item') {
      await model.updateItemStatus(data.id, 'returned');
      if (routeId !== navigationId) return;
      view.toast('Item marked as returned.');
      return reloadDashboard(admin, tab, routeId);
    }
    if (action === 'claim-status') {
      await model.updateClaim(data.id, data.status);
      if (routeId !== navigationId) return;
      view.toast(`Claim ${data.status}.`);
      return reloadDashboard(admin, tab, routeId);
    }
    if (action === 'review-claim') {
      await model.updateClaim(data.id, data.status);
      if (routeId !== navigationId) return;
      view.toast(`Claim ${data.status}.`);
      return reloadDashboard(admin, tab, routeId);
    }
    if (action === 'read-notification') {
      await model.markNotificationRead(data.id);
      if (routeId !== navigationId) return;
      return reloadDashboard(admin, tab, routeId);
    }
    if (action === 'toggle-user') {
      const active = data.active === 'true';
      if (!window.confirm(`${active ? 'Reactivate' : 'Deactivate'} this account?`)) return;
      await model.updateUserStatus(data.id, active);
      if (routeId !== navigationId) return;
      view.toast(`Account ${active ? 'reactivated' : 'deactivated'}.`);
      return reloadDashboard(admin, tab, routeId);
    }
  } catch (error) {
    view.toast(error.message, 'error');
  }
}

async function handleProfileUpdate(values, routeId, admin) {
  const form = dashboardView.app.querySelector('#profile-form');
  if (!validateForm(form, validateProfile, values)) return;
  setLoading(form, true, 'Saving…');
  try {
    const { user, cleanupPending, cleanupScheduled } = await model.updateProfile(values.name, values.image);
    if (routeId !== navigationId) return;
    view.setHeaderUser(user);
    view.toast(cleanupPending
      ? cleanupScheduled
        ? 'Account settings saved. Your previous profile photo is queued for cleanup.'
        : 'Account settings saved, but the previous photo cleanup could not be scheduled. Contact an administrator.'
      : 'Account settings saved.');
    await showDashboard(admin, 'settings', routeId);
  } catch (error) {
    showNotice(form.querySelector('#profile-message'), error.message, true);
  } finally {
    setLoading(form, false);
  }
}

async function renderRoute() {
  const routeId = ++navigationId;
  const { path, params } = routeFromHash();
  const user = model.state.auth?.user;
  view.setHeaderUser(user);
  if (path === '/') {
    authView.renderWelcome();
  } else if (path === '/home' || path === '/how-it-works') {
    showHome(routeId);
    if (path === '/how-it-works') window.setTimeout(() => {
      if (routeId === navigationId) document.querySelector('#how-it-works')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  } else if (path === '/browse') {
    await showBrowse(params, routeId);
  } else if (path.startsWith('/item/')) {
    await showItem(decodeURIComponent(path.slice('/item/'.length)), routeId);
  } else if (path === '/report') {
    await showReport(params.get('type') === 'found' ? 'found' : 'lost', '', routeId);
  } else if (path.startsWith('/report/edit/')) {
    await showReport('lost', decodeURIComponent(path.slice('/report/edit/'.length)), routeId);
  } else if (path === '/login' || path === '/register') {
    showAuth(path === '/register' ? 'register' : 'login', routeId);
  } else if (path === '/forgot-password') {
    showForgotPassword(routeId);
  } else if (path === '/resend-verification') {
    showResendVerification(params.get('email') || '', routeId);
  } else if (path === '/verify-email') {
    showEmailVerification(params.get('email') || '', routeId);
  } else if (path === '/reset-password') {
    showResetPassword(params.get('token') || '', routeId);
  } else if (path === '/logout') {
    model.clearAuth();
    view.setHeaderUser(null);
    view.toast('You have logged out.');
    navigateTo('/');
  } else if (path === '/dashboard' || path === '/admin') {
    const filters = Object.fromEntries([...params.entries()].filter(([key]) => key !== 'tab'));
    await showDashboard(path === '/admin', params.get('tab') || 'overview', routeId, filters);
  } else {
    view.renderError('That page does not exist.', 'Page not found');
  }
}

window.addEventListener('hashchange', () => { void renderRoute(); });
document.querySelector('#menu-toggle')?.addEventListener('click', (event) => {
  const menu = document.querySelector('#main-nav');
  const open = menu.classList.toggle('is-open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});
document.querySelector('#main-nav')?.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    document.querySelector('#main-nav').classList.remove('is-open');
    document.querySelector('#menu-toggle').setAttribute('aria-expanded', 'false');
  }
});

void renderRoute();
