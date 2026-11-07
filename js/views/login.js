// Sign-in screen. The demo signs in with name and PIN; the real version with
// email and password (plus a 6-digit code for managers with two-factor on).

import { t } from '../i18n.js';
import { escapeHtml, formatLongDate, formatTime } from '../format.js';
import { avatar, banner, footer, pinPad, topbar } from './common.js';

export function loginView({ ui, store, passwordSetup = false }) {
  let body;
  if (passwordSetup) body = setPasswordForm(ui);
  else if (store.pendingCompany) body = createCompanyForm(ui, store);
  else if (ui.signup === 'sent') body = signupSent(ui);
  else if (ui.signup) body = signupForm(ui, store);
  else body = store.mode === 'demo' ? demoLogin(ui, store) : emailLogin(ui, store);
  return `
    ${banner(store)}
    ${topbar(store, null)}
    <main class="login">
      <div class="stamp-clock" aria-hidden="true">${formatTime(store.now())}</div>
      <p class="stamp-date">${escapeHtml(formatLongDate(store.now()))}</p>
      ${body}
    </main>
    ${footer(store)}
    ${store.mode === 'demo' && ui.loginWorkerId ? demoPinPad(ui, store) : ''}`;
}

function demoLogin(ui, store) {
  const people = store.workers.filter((w) => w.active !== false).map((w) => `
    <li>
      <button class="person" data-action="pick-person" data-id="${w.id}">
        ${avatar(w)}
        <span class="person-name">${escapeHtml(w.name)}</span>
        <span class="person-role">${t(`role_${w.role}`)}</span>
        <span class="person-pin">${w.pin ? t('demoPin', { pin: w.pin }) : t('noAccountYet')}</span>
      </button>
    </li>`).join('');
  return `<h1>${t('whoAreYou')}</h1><ul class="people">${people}</ul>`;
}

function demoPinPad(ui, store) {
  const worker = store.findWorker(ui.loginWorkerId);
  return pinPad({
    title: worker.name,
    subtitle: t('enterPin'),
    pinLength: ui.pin.length,
    error: ui.loginError ? t(`loginError_${ui.loginError}`) : null,
  });
}

function emailLogin(ui, store) {
  if (ui.mfaPending) {
    return `
      <h1>${t('mfaTitle')}</h1>
      <form data-form="mfa" class="login-form" novalidate>
        <label class="field"><span>${t('mfaCode')}</span>
          <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required data-autofocus></label>
        ${ui.loginError ? `<p class="error" role="alert">${t(`loginError_${ui.loginError}`)}</p>` : ''}
        <button type="submit" class="primary">${t('mfaVerify')}</button>
      </form>`;
  }
  return `
    <h1>${t('signInTitle')}</h1>
    <form data-form="login" class="login-form" novalidate>
      <label class="field"><span>${t('email')}</span>
        <input type="email" name="email" autocomplete="username" required data-autofocus></label>
      <label class="field"><span>${t('password')}</span>
        <input type="password" name="password" autocomplete="current-password" required></label>
      ${ui.loginError ? `<p class="error" role="alert">${t(`loginError_${ui.loginError}`)}</p>` : ''}
      <button type="submit" class="primary">${t('signIn')}</button>
    </form>
    ${store.signupMode === 'closed' ? '' : `
      <div class="signup-cta">
        <p><strong>${t('signupCtaTitle')}</strong><br><span class="muted">${t('signupCtaHint')}</span></p>
        <button class="secondary" data-action="signup-start">${t('signupStart')}</button>
      </div>`}`;
}

/** A company signs itself up: the person who does it becomes its manager. */
function signupForm(ui, store) {
  const v = ui.signupValues ?? {};
  return `
    <h1>${t('signupTitle')}</h1>
    <p class="muted">${t('signupHint')}</p>
    <form data-form="signup" class="login-form" novalidate>
      <label class="field"><span>${t('signupCompany')}</span>
        <input name="company" value="${escapeHtml(v.company ?? '')}" maxlength="120" autocomplete="organization" required data-autofocus></label>
      <label class="field"><span>${t('signupOwner')}</span>
        <input name="owner" value="${escapeHtml(v.owner ?? '')}" maxlength="80" autocomplete="name" required></label>
      <label class="field"><span>${t('email')}</span>
        <input type="email" name="email" value="${escapeHtml(v.email ?? '')}" autocomplete="email" required></label>
      <label class="field"><span>${t('password')}</span>
        <input type="password" name="password" autocomplete="new-password" minlength="8" required></label>
      ${store.signupMode === 'invite_code' ? `
        <label class="field"><span>${t('signupCode')}</span>
          <input name="code" value="${escapeHtml(v.code ?? '')}" autocomplete="off" autocapitalize="characters" required>
          <small class="muted">${t('signupCodeHint')}</small></label>` : ''}
      ${store.captchaSiteKey ? `<div class="captcha" data-captcha data-sitekey="${escapeHtml(store.captchaSiteKey)}"></div>` : ''}
      ${ui.loginError ? `<p class="error" role="alert">${t(`loginError_${ui.loginError}`)}</p>` : ''}
      <p class="muted small-print">${t('signupTerms')}</p>
      <button type="submit" class="primary">${t('signupSubmit')}</button>
    </form>
    <p><button class="link" data-action="signup-cancel">${t('signupHaveAccount')}</button></p>`;
}

function signupSent(ui) {
  return `
    <h1>${t('signupSentTitle')}</h1>
    <p>${t('signupSentText', { email: escapeHtml(ui.signupValues?.email ?? '') })}</p>
    <p class="muted">${t('signupSentHint')}</p>
    <p><button class="link" data-action="signup-cancel">${t('signupBackToLogin')}</button></p>`;
}

/** After confirming the email: one last step to create the company. */
function createCompanyForm(ui, store) {
  const p = store.pendingCompany;
  return `
    <h1>${t('createCompanyTitle')}</h1>
    <p class="muted">${t('createCompanyHint', { email: escapeHtml(p.email) })}</p>
    <form data-form="create-company" class="login-form" novalidate>
      <label class="field"><span>${t('signupCompany')}</span>
        <input name="company" value="${escapeHtml(p.company)}" maxlength="120" required data-autofocus></label>
      <label class="field"><span>${t('signupOwner')}</span>
        <input name="owner" value="${escapeHtml(p.owner)}" maxlength="80" required></label>
      ${store.signupMode === 'invite_code' ? `
        <label class="field"><span>${t('signupCode')}</span>
          <input name="code" value="${escapeHtml(p.code)}" autocomplete="off" required></label>` : ''}
      ${ui.loginError ? `<p class="error" role="alert">${t(`loginError_${ui.loginError}`)}</p>` : ''}
      <button type="submit" class="primary">${t('createCompanySubmit')}</button>
    </form>
    <p><button class="link" data-action="logout">${t('logout')}</button></p>`;
}

/** After opening an invite or reset link: the person chooses their password. */
function setPasswordForm(ui) {
  return `
    <h1>${t('setPasswordTitle')}</h1>
    <p class="muted">${t('setPasswordHint')}</p>
    <form data-form="set-password" class="login-form" novalidate>
      <label class="field"><span>${t('newPassword')}</span>
        <input type="password" name="password" autocomplete="new-password" minlength="8" required data-autofocus></label>
      <label class="field"><span>${t('repeatPassword')}</span>
        <input type="password" name="password2" autocomplete="new-password" minlength="8" required></label>
      ${ui.loginError ? `<p class="error" role="alert">${t(`loginError_${ui.loginError}`)}</p>` : ''}
      <button type="submit" class="primary">${t('savePassword')}</button>
    </form>`;
}
