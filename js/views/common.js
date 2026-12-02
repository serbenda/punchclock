// Pieces shared by every screen.

import { LANGUAGES, getLang, t } from '../i18n.js';
import { escapeHtml, formatMonthLabel, formatTime } from '../format.js';
import { currentTheme } from '../theme.js';

/** Only the demo warns: there the data lives in this browser alone. */
export function banner(store) {
  return store.mode === 'demo' ? `<p class="demo-banner">${t('demoBanner')}</p>` : '';
}

/** The clock whose hands make a tick: clocked in, and right. */
export const LOGO = '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="30" fill="#2b59c3" stroke="#ffffff" stroke-width="3"/><circle cx="32" cy="32" r="23.5" fill="none" stroke="#bcd0f7" stroke-width="2" opacity=".7"/><g stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"><path d="M32 11.5v4"/><path d="M52.5 32h-4"/><path d="M32 52.5v-4"/><path d="M11.5 32h4"/></g><path d="M20.5 32.5 29 41l15.5-18" fill="none" stroke="#34d399" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="29" cy="41" r="3.4" fill="#f6b93b"/></svg>';

export function langSwitch() {
  return `
    <div class="lang" role="group" aria-label="${t('language')}">
      ${Object.entries(LANGUAGES).map(([code, lang]) => `
        <button data-action="lang" data-lang="${code}" lang="${code}" title="${lang.name}"
          aria-pressed="${code === getLang()}" class="${code === getLang() ? 'active' : ''}">${lang.label}</button>`).join('')}
    </div>`;
}

/**
 * Initials on a colour of their own, so people find their name on the tablet
 * at a glance. The colour comes from the name and never changes.
 */
export function avatar(worker) {
  const initials = worker.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  let hash = 0;
  for (const ch of worker.id ?? worker.name) hash = (hash * 31 + ch.codePointAt(0)) % 360;
  return `<span class="avatar" style="--hue:${hash}" aria-hidden="true">${escapeHtml(initials)}</span>`;
}

/** Sun or moon: shows the theme you switch to. */
export function themeToggle() {
  const night = currentTheme() === 'night';
  const next = night ? t('themeDay') : t('themeNight');
  return `<button class="theme-toggle" data-action="theme" aria-label="${t('themeSwitch', { mode: next })}" title="${t('themeSwitch', { mode: next })}"><span aria-hidden="true">${night ? '☀️' : '🌙'}</span><span class="theme-name">${next}</span></button>`;
}

export function topbar(store, user) {
  const role = user && user.name !== t(`role_${user.role}`) ? t(`role_${user.role}`) : '';
  return `
    <header class="topbar">
      <div class="topbar-main">
        <span class="brand">${LOGO}${t('appName')}</span>
        <span class="company">${escapeHtml(store.company?.name ?? '')}</span>
        <div class="settings-bar">${themeToggle()}${langSwitch()}</div>
      </div>
      ${user ? `
        <div class="topbar-user">
          ${avatar(user)}
          <span class="who">${escapeHtml(user.name)}${role ? ` <span class="who-role">${role}</span>` : ''}</span>
          <button class="link" data-action="logout">${t('logout')}</button>
        </div>` : ''}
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

export function pinPad({ title, subtitle, pinLength, error, cancelAction = 'pin-cancel', submitAction = null }) {
  const slots = submitAction ? 6 : 4; // with an OK key, PINs of 4 to 6 digits
  return `
    <div class="pin-dialog" role="dialog" aria-modal="true" aria-labelledby="pin-title">
      <div class="pin-box">
        <h2 id="pin-title">${escapeHtml(title)}</h2>
        <p>${escapeHtml(subtitle)}</p>
        <div class="pin-dots" aria-live="polite" aria-label="${pinLength} / ${slots}">
          ${Array.from({ length: slots }, (_, i) => i).map((i) => `<span class="${i < pinLength ? 'filled' : ''}"></span>`).join('')}
        </div>
        ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
        <div class="pin-keys">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => `<button data-action="pin-key" data-key="${k}">${k}</button>`).join('')}
          <button data-action="${cancelAction}" class="pin-aux">${t('cancel')}</button>
          <button data-action="pin-key" data-key="0">0</button>
          <button data-action="pin-delete" class="pin-aux">${t('delete')}</button>
        </div>
        ${submitAction ? `<button class="pin-ok" data-action="${submitAction}" ${pinLength < 4 ? 'disabled' : ''}>${t('pinOk')}</button>` : ''}
      </div>
    </div>`;
}

export function stateText(status) {
  if (!status || status.state === 'out') return t('state_out');
  return t(`state_${status.state}`, { time: formatTime(status.since) });
}
