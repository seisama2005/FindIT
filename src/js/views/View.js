import { escapeHTML } from '../logic/itemLogic.js';

export default class View {
  constructor() {
    this.app = document.querySelector('#app');
  }

  render(markup) {
    this.app.innerHTML = markup;
    this.app.focus({ preventScroll: true });
  }

  renderSpinner(message = 'Loading…') {
    this.app.innerHTML = `<div class="page-loading" role="status"><span class="spinner"></span><span>${message}</span></div>`;
  }

  renderError(message, title = 'Something went wrong') {
    this.app.innerHTML = `
      <section class="error-panel" role="alert">
        <h1>${escapeHTML(title)}</h1>
        <p>${escapeHTML(message)}</p>
        <a class="button button-outline" href="#/browse">Browse items</a>
      </section>`;
  }

  toast(message, type = 'success') {
    const region = document.querySelector('#toast-region');
    const toast = document.createElement('div');
    toast.className = `toast${type === 'error' ? ' error' : ''}`;
    toast.textContent = message;
    region.append(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  setHeaderUser(user) {
    const accountNav = document.querySelector('#account-nav');
    if (!accountNav) return;
    if (!user) {
      accountNav.innerHTML = '<a href="#/login">Login</a><a href="#/register" class="nav-register">Register</a>';
      return;
    }
    const destination = user.role === 'admin' ? '#/admin' : '#/dashboard';
    accountNav.innerHTML = `<a href="${destination}">Dashboard</a><a href="#/logout" data-action="logout">Logout</a>`;
  }
}
