// The bar's tablet: each person taps their name, types their PIN and clocks
// in. Beside it, a QR code that changes every 30 seconds lets people clock in
// from their own phone while they are in the bar (proof of presence, no GPS).

import { t } from '../i18n.js';
import { escapeHtml, formatLongDate, formatTime } from '../format.js';
import { PUNCH_TYPES, allowedPunches } from '../timesheet.js';
import { kioskQueue } from '../offline.js';
import { avatar, banner, flash, pinPad, stateText, topbar } from './common.js';

export function kioskView({ ui, store }) {
  const k = ui.kiosk;
  const staff = store.workers.filter((w) => ['worker', 'manager'].includes(w.role) && w.active !== false);
  const picked = k.workerId && store.findWorker(k.workerId);
  const pending = kioskQueue().length;

  const people = staff.map((w) => `
    <li>
      <button class="person" data-action="kiosk-pick" data-id="${w.id}">
        ${avatar(w)}
        <span class="person-name">${escapeHtml(w.name)}</span>
        ${store.mode === 'demo' && w.pin ? `<span class="person-pin">${t('demoPin', { pin: w.pin })}</span>` : ''}
      </button>
    </li>`).join('');

  let overlay = '';
  if (picked && !k.status) {
    overlay = pinPad({
      title: picked.name, subtitle: t('enterPin'), pinLength: k.pin.length,
      error: k.error ? t(`kioskError_${k.error}`) : null, cancelAction: 'kiosk-cancel', submitAction: 'kiosk-pin-ok',
    });
  } else if (picked && k.status) {
    overlay = `
      <div class="pin-dialog" role="dialog" aria-modal="true" aria-labelledby="kiosk-title">
        <div class="pin-box kiosk-actions">
          <h2 id="kiosk-title">${escapeHtml(picked.name)}</h2>
          <p class="state state-${k.status.state}">${k.status.offline ? t('kioskOfflineState') : stateText(k.status)}</p>
          <div class="punch-actions">
            ${(k.status.offline ? Object.values(PUNCH_TYPES) : allowedPunches(k.status.state)).map((type, i) => `
              <button class="punch-button punch-${type}" data-action="kiosk-punch" data-type="${type}" ${i === 0 ? 'data-autofocus' : ''}>
                ${t(`type_${type}`)}
              </button>`).join('')}
          </div>
          <button class="link" data-action="kiosk-cancel">${t('cancel')}</button>
        </div>
      </div>`;
  }

  return `
    ${banner(store)}
    ${topbar(store, ui.user)}
    <main class="kiosk">
      <section class="kiosk-main">
        <div class="stamp-clock" data-live-clock>${formatTime(store.now())}</div>
        <p class="stamp-date">${escapeHtml(formatLongDate(store.now()))}</p>
        ${flash(ui)}
        ${pending ? `<p class="flash warn" role="status">${t('kioskPending', { count: pending })}</p>` : ''}
        <h1>${t('kioskWho')}</h1>
        <ul class="people">${people}</ul>
      </section>
      <aside class="kiosk-qr" aria-labelledby="qr-title">
        <h2 id="qr-title">${t('qrTitle')}</h2>
        <div class="qr-image" data-code="${escapeHtml(k.qr?.code ?? '')}">${k.qrSvg ?? `<p class="qr-fallback">${escapeHtml(k.qr?.code ?? '…')}</p>`}</div>
        ${k.qrSvg ? `<p class="qr-code-text">${t('qrCodeText')} <strong>${escapeHtml(k.qr.code)}</strong></p>` : ''}
        <p class="muted">${t('qrHint')}</p>
      </aside>
    </main>
    ${overlay}`;
}
