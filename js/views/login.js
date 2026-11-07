// Sign-in screen. The demo signs in with name and PIN; the real version with
// email and password (plus a 6-digit code for managers with two-factor on).

import { t } from '../i18n.js';
import { escapeHtml, formatLongDate, formatTime } from '../format.js';
import { banner, footer, pinPad, topbar } from './common.js';

export function loginView({ ui, store }) {
  const body = store.mode === 'demo' ? demoLogin(ui, store) : emailLogin(ui);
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
  const people = store.workers.map((w) => `
    <li>
      <button class="person" data-action="pick-person" data-id="${w.id}">
        <span class="person-name">${escapeHtml(w.name)}</span>
        <span class="person-role">${t(`role_${w.role}`)}</span>
        <span class="person-pin">${t('demoPin', { pin: w.pin })}</span>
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

function emailLogin(ui) {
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
    </form>`;
}
