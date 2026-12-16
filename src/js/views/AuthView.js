import View from './View.js';
import { escapeHTML } from '../logic/itemLogic.js';

export default class AuthView extends View {
  renderWelcome() {
    this.render(`
      <section class="form-page welcome-page">
        <div class="form-shell welcome-shell">
          <p class="eyebrow">DOrSU community</p>
          <h1>Welcome to FindIT</h1>
          <p class="form-intro">Sign in to manage your reports and claims, create an account to get started, or browse campus listings as a visitor.</p>
          <div class="welcome-actions">
            <a class="button button-primary" href="#/login">Log in</a>
            <a class="button button-outline" href="#/register">Register</a>
            <a class="button button-secondary welcome-visitor" href="#/browse">Continue as a visitor</a>
          </div>
        </div>
      </section>`);
  }

  renderAuth(mode = 'login', message = '') {
    const registerMode = mode === 'register';
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">DOrSU community</p>
          <h1>${registerMode ? 'Create your account' : 'Welcome back'}</h1>
          <p class="form-intro">${registerMode ? 'Join FindIT to report items and follow your claims. You will need to verify your email before logging in.' : 'Log in to manage your reports and claims.'}</p>
          <form id="auth-form" data-mode="${registerMode ? 'register' : 'login'}" novalidate>
            <div class="form-grid">
              ${registerMode ? `<div class="form-field full"><label for="auth-name">Full name *</label><input id="auth-name" name="name" maxlength="100" autocomplete="name" required><span class="field-error" data-error-for="name"></span></div>` : ''}
              <div class="form-field full"><label for="auth-email">Email address *</label><input id="auth-email" name="email" type="email" maxlength="254" autocomplete="email" required><span class="field-error" data-error-for="email"></span></div>
              <div class="form-field full">
                <label for="auth-password">Password *</label>
                <div class="password-control">
                  <input id="auth-password" name="password" type="password" minlength="8" ${registerMode ? 'maxlength="72"' : ''} autocomplete="${registerMode ? 'new-password' : 'current-password'}" required>
                  <button class="password-toggle" type="button" data-password-toggle="auth-password" aria-controls="auth-password" aria-label="Show password" aria-pressed="false">Show</button>
                </div>
                <span class="field-error" data-error-for="password"></span>
                ${registerMode ? '<small class="field-hint">Use at least 8 characters. Passwords must match.</small>' : ''}
              </div>
              ${registerMode ? `
                <div class="form-field full">
                  <label for="auth-confirm-password">Confirm password *</label>
                  <div class="password-control">
                    <input id="auth-confirm-password" name="confirmPassword" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
                    <button class="password-toggle" type="button" data-password-toggle="auth-confirm-password" aria-controls="auth-confirm-password" aria-label="Show password" aria-pressed="false">Show</button>
                  </div>
                  <span class="field-error" data-error-for="confirmPassword"></span>
                </div>` : ''}
              ${registerMode ? '' : '<div class="auth-forgot"><a href="#/forgot-password">Forgot Password?</a><a href="#/resend-verification">Resend verification email</a></div>'}
              <div class="form-field full">
                ${message ? `<div class="form-message error" role="alert">${escapeHTML(message)}</div>` : ''}
                <div class="form-message" id="auth-message" hidden></div>
                <button class="button button-primary form-submit" type="submit">${registerMode ? 'Create account' : 'Log in'}</button>
              </div>
            </div>
          </form>
          <div class="auth-divider"><span>or</span></div>
          <button class="button google-signin-button" id="google-signin-button" type="button">
            <span class="google-mark" aria-hidden="true">G</span>
            Continue with Google
          </button>
          <div class="form-message error" id="google-auth-message" role="alert" hidden></div>
          <p class="form-switch">${registerMode ? 'Already have an account?' : 'New to FindIT?'} <a href="${registerMode ? '#/login' : '#/register'}">${registerMode ? 'Log in' : 'Create an account'}</a></p>
        </div>
      </section>`);
  }

  addHandlerSubmit(handler) {
    this.app.querySelector('#auth-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget.dataset.mode, event.currentTarget);
    });
  }

  addHandlerPasswordToggles() {
    this.app.querySelectorAll('[data-password-toggle]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = this.app.querySelector(`#${button.dataset.passwordToggle}`);
        if (!input) return;
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        button.textContent = visible ? 'Hide' : 'Show';
        button.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} password`);
        button.setAttribute('aria-pressed', String(visible));
      });
    });
  }

  addHandlerGoogleSignIn(handler) {
    this.app.querySelector('#google-signin-button')?.addEventListener('click', (event) => {
      handler(event.currentTarget);
    });
  }

  renderForgotPassword() {
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">Account recovery</p>
          <h1>Forgot your password?</h1>
          <p class="form-intro">Enter the email address linked to your FindIT account. If it is registered, recovery instructions can be sent when email delivery is available.</p>
          <form id="forgot-password-form" novalidate>
            <div class="form-grid">
              <div class="form-field full">
                <label for="recovery-email">Email address *</label>
                <input id="recovery-email" name="email" type="email" autocomplete="email" required>
                <span class="field-error" data-error-for="email"></span>
              </div>
              <div class="form-field full">
                <div class="form-message" id="forgot-password-message" role="status" hidden></div>
                <button class="button button-primary form-submit" type="submit">Continue</button>
              </div>
            </div>
          </form>
          <p class="form-switch"><a href="#/login">Back to login</a></p>
        </div>
      </section>`);
  }

  renderVerificationPending(email) {
    const resendUrl = `#/resend-verification?email=${encodeURIComponent(email)}`;
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">One more step</p>
          <h1>Verify your email</h1>
          <p class="form-intro" role="status">We sent a six-digit code to <strong>${escapeHTML(email)}</strong>. Enter it below within 10 minutes to verify your address.</p>
          <form id="email-verification-form" novalidate>
            <input type="hidden" name="email" value="${escapeHTML(email)}">
            <div class="form-grid">
              <div class="form-field full">
                <label for="verification-code">Six-digit code *</label>
                <input id="verification-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" aria-describedby="email-verification-message" required>
                <span class="field-error" data-error-for="code"></span>
              </div>
              <div class="form-field full">
                <div class="form-message" id="email-verification-message" role="status" hidden></div>
                <button class="button button-primary form-submit" type="submit">Verify email</button>
              </div>
            </div>
          </form>
          <p class="form-switch"><a href="${resendUrl}">Resend verification code</a></p>
          <p class="form-switch"><a href="#/login">Back to login</a></p>
        </div>
      </section>`);
  }

  renderResendVerification(email = '') {
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">Email verification</p>
          <h1>Resend verification code</h1>
          <p class="form-intro">Enter the email address used to create your FindIT account. If it needs verification, a code can be sent.</p>
          <form id="resend-verification-form" novalidate>
            <div class="form-grid">
              <div class="form-field full">
                <label for="verification-email">Email address *</label>
                <input id="verification-email" name="email" type="email" maxlength="254" autocomplete="email" value="${escapeHTML(email)}" required>
                <span class="field-error" data-error-for="email"></span>
              </div>
              <div class="form-field full">
                <div class="form-message" id="verification-resend-message" role="status" hidden></div>
                <button class="button button-primary form-submit" type="submit">Send verification code</button>
              </div>
            </div>
          </form>
          ${email ? `<p class="form-switch"><a href="#/verify-email?email=${encodeURIComponent(email)}">Enter your verification code</a></p>` : ''}
          <p class="form-switch"><a href="#/login">Back to login</a></p>
        </div>
      </section>`);
  }

  renderEmailVerification(message, success = false) {
    const title = success ? 'Email verified' : 'Email verification';
    const link = success
      ? '<a class="button button-primary form-submit" href="#/login">Go to login</a>'
      : '<a class="button button-outline form-submit" href="#/resend-verification">Request a new code</a>';
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">FindIT account</p>
          <h1>${title}</h1>
          <p class="form-intro" role="${success ? 'status' : 'alert'}">${escapeHTML(message)}</p>
          ${link}
        </div>
      </section>`);
  }

  renderResetPassword(token) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      this.render(`
        <section class="form-page">
          <div class="form-shell auth-shell">
            <p class="eyebrow">Account recovery</p>
            <h1>Invalid reset link</h1>
            <p class="form-intro">This link is missing a valid reset token. Request a new password recovery link to continue.</p>
            <a class="button button-primary form-submit" href="#/forgot-password">Request a new link</a>
          </div>
        </section>`);
      return;
    }

    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">Account recovery</p>
          <h1>Choose a new password</h1>
          <p class="form-intro">Use at least 8 characters. Reset links expire after 30 minutes and can only be used once.</p>
          <form id="reset-password-form" novalidate>
            <input type="hidden" name="token" value="${escapeHTML(token)}">
            <div class="form-grid">
              <div class="form-field full">
                <label for="new-password">New password *</label>
                <input id="new-password" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
                <span class="field-error" data-error-for="password"></span>
              </div>
              <div class="form-field full">
                <label for="confirm-password">Confirm new password *</label>
                <input id="confirm-password" name="confirmPassword" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
                <span class="field-error" data-error-for="confirmPassword"></span>
              </div>
              <div class="form-field full">
                <div class="form-message" id="reset-password-message" role="status" hidden></div>
                <button class="button button-primary form-submit" type="submit">Reset password</button>
              </div>
            </div>
          </form>
          <p class="form-switch"><a href="#/login">Back to login</a></p>
        </div>
      </section>`);
  }

  renderPasswordResetComplete() {
    this.render(`
      <section class="form-page">
        <div class="form-shell auth-shell">
          <p class="eyebrow">Account recovery</p>
          <h1>Password updated</h1>
          <p class="form-intro" role="status">Your password has been updated. Log in using your new password.</p>
          <a class="button button-primary form-submit" href="#/login">Go to login</a>
        </div>
      </section>`);
  }

  addHandlerForgotPassword(handler) {
    this.app.querySelector('#forgot-password-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget);
    });
  }

  addHandlerResendVerification(handler) {
    this.app.querySelector('#resend-verification-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget);
    });
  }

  addHandlerVerifyEmail(handler) {
    this.app.querySelector('#email-verification-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget);
    });
  }

  addHandlerResetPassword(handler) {
    this.app.querySelector('#reset-password-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      handler(Object.fromEntries(new FormData(event.currentTarget).entries()), event.currentTarget);
    });
  }
}
