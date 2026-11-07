// Pieces shared by every screen.

import { LANGUAGES, getLang, t } from '../i18n.js';
import { escapeHtml, formatMonthLabel, formatTime } from '../format.js';

export function banner(store) {
  const text = store.mode === 'demo' ? t('demoBanner') : t('testBanner');
  return `<p class="demo-banner">${text}</p>`;
}

export function langSwitch() {
  return `
    <div class="lang" role="group" aria-label="${t('language')}">
      ${Object.entries(LANGUAGES).map(([code, lang]) => `
        <button data-action="lang" data-lang="${code}" lang="${code}" title="${lang.name}"
          aria-pressed="${code === getLang()}" class="${code === getLang() ? 'active' : ''}">${lang.label}</button>`).join('')}
    </div>`;
}

export function topbar(store, user) {
  return `
    <header class="topbar">
      <span class="brand">${t('appName')}</span>
      <span class="company">${escapeHtml(store.company?.name ?? '')}</span>
      ${user ? `
        <span class="who">${escapeHtml(user.name)}${user.name === t(`role_${user.role}`) ? '' : ` · ${t(`role_${user.role}`)}`}</span>
        <button class="link" data-action="logout">${t('logout')}</button>` : ''}
      ${langSwitch()}
    </header>`;
}

export function footer(store) {
  if (store.mode !== 'demo') return '<footer class="footer"></footer>';
  return `<footer class="footer"><button class="link" data-action="reset-demo">${t('resetDemo')}</button></footer>`;
}

export function flash(ui) {
  if (!ui.flash) return '';
  const role = ui.flash.kind === 'error' ? 'alert' : 'status';
  return `<p class="flash ${ui.flash.kind}" role="${role}">${escapeHtml(ui.flash.text)}</p>`;
}

export function monthNav(ui) {
  return `
    <div class="month-nav">
      <button class="icon" data-action="month" data-step="-1" aria-label="${t('prevMonth')}">‹</button>
      <span>${escapeHtml(formatMonthLabel(ui.month))}</span>
      <button class="icon" data-action="month" data-step="1" aria-label="${t('nextMonth')}">›</button>
    </div>`;
}

export function pinPad({ title, subtitle, pinLength, error, cancelAction = 'pin-cancel' }) {
  return `
    <div class="pin-dialog" role="dialog" aria-modal="true" aria-labelledby="pin-title">
      <div class="pin-box">
        <h2 id="pin-title">${escapeHtml(title)}</h2>
        <p>${escapeHtml(subtitle)}</p>
        <div class="pin-dots" aria-live="polite" aria-label="${pinLength} / 4">
          ${[0, 1, 2, 3].map((i) => `<span class="${i < pinLength ? 'filled' : ''}"></span>`).join('')}
        </div>
        ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
        <div class="pin-keys">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => `<button data-action="pin-key" data-key="${k}">${k}</button>`).join('')}
          <button data-action="${cancelAction}" class="pin-aux">${t('cancel')}</button>
          <button data-action="pin-key" data-key="0">0</button>
          <button data-action="pin-delete" class="pin-aux">${t('delete')}</button>
        </div>
      </div>
    </div>`;
}

export function stateText(status) {
  if (!status || status.state === 'out') return t('state_out');
  return t(`state_${status.state}`, { time: formatTime(status.since) });
}
