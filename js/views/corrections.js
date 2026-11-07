// Corrections: what needs my answer first, then the full history.

import { t } from '../i18n.js';
import { escapeHtml, formatDateTime } from '../format.js';
import {
  KINDS, STATUS, awaitingParty, canEnforce, canRespond, canWithdraw, rejectionNote,
} from '../corrections.js';
import { ROLES, canViewAll } from '../roles.js';

/** Workers cannot see colleagues' records; an unknown author is a manager. */
export function nameOf(store, id) {
  return store.findWorker(id)?.name ?? t('role_manager');
}

export function correctionsView({ ui, data, store }) {
  const visible = canViewAll(ui.user) ? data.corrections : data.corrections.filter((c) => c.workerId === ui.user.id);
  const needsMe = visible.filter((c) => canRespond(c, ui.user) || canEnforce(c, ui.user));
  const rest = visible.filter((c) => !needsMe.includes(c)).reverse();
  const item = (c) => correctionItem(c, { ui, store });

  return `
    ${ui.user.role === ROLES.REPRESENTATIVE ? disputesBlock(visible, item) : ''}
    ${needsMe.length ? `<h2>${t('needsYou')}</h2><ul class="corrections">${needsMe.map(item).join('')}</ul>` : ''}
    <h2>${canViewAll(ui.user) ? t('allCorrections') : t('myCorrections')}</h2>
    ${rest.length ? `<ul class="corrections">${rest.map(item).join('')}</ul>` : `<p class="muted">${t('noCorrections')}</p>`}`;
}

/**
 * Draft royal decree art. 4.b: when a worker disagrees with a change, the
 * representatives are informed. Open disagreements first, then changes the
 * manager applied despite them.
 */
function disputesBlock(corrections, item) {
  const disputes = corrections
    .filter((c) => c.status === STATUS.DISPUTED || (c.status === STATUS.APPLIED && c.withDiscrepancy))
    .sort((a, b) => (a.status === STATUS.DISPUTED ? 0 : 1) - (b.status === STATUS.DISPUTED ? 0 : 1));
  return `
    <section class="disputes">
      <h2>${t('disputesTitle')}</h2>
      <p class="muted">${t('disputesHint')}</p>
      ${disputes.length ? `<ul class="corrections">${disputes.map(item).join('')}</ul>` : `<p class="muted">${t('noDisputes')}</p>`}
    </section>`;
}

function correctionItem(c, { ui, store }) {
  const target = c.targetPunchId ? store.punches().find((p) => p.id === c.targetPunchId) : null;
  const statusKey = c.status === STATUS.APPLIED && c.withDiscrepancy ? 'status_applied_disputed' : `status_${c.status}`;
  const note = rejectionNote(c);
  const noteLabel = c.proposedByWorker ? t('rejectReason') : t('discrepancy');
  const waiting = awaitingParty(c);

  const change = {
    [KINDS.AMEND]: target && `${t(`type_${target.type}`)}: <s>${formatDateTime(target.at)}</s> → <strong>${formatDateTime(c.at)}</strong>`,
    [KINDS.ADD]: `${t(`type_${c.punchType}`)}: <strong>${formatDateTime(c.at)}</strong>`,
    [KINDS.VOID]: target && `<s>${t(`type_${target.type}`)} ${formatDateTime(target.at)}</s>`,
  }[c.kind];

  const responses = c.history.slice(1).map((a) => `
    <li>${t(`action_${a.action}`)}: ${t('respondedBy', { name: escapeHtml(nameOf(store, a.by)), date: formatDateTime(a.recordedAt) })}</li>`).join('');

  return `
    <li class="correction status-${c.status}${c.withDiscrepancy ? ' with-discrepancy' : ''}">
      <div class="correction-head">
        <strong>${escapeHtml(nameOf(store, c.workerId))}</strong> · ${t(`kind_${c.kind}`)}
        <span class="status">${t(statusKey)}</span>
      </div>
      <p class="change">${change ?? ''}</p>
      <p><span class="label">${t('reason')}:</span> ${escapeHtml(c.reason)}</p>
      <p class="muted">${t('proposedBy', { name: escapeHtml(nameOf(store, c.proposedBy)), date: formatDateTime(c.proposedAt) })}</p>
      ${responses ? `<ul class="history">${responses}</ul>` : ''}
      ${note ? `<p class="discrepancy"><span class="label">${noteLabel}:</span> ${escapeHtml(note)}</p>` : ''}
      ${waiting ? `<p class="muted">${t('waitingFor', { who: waiting === 'worker' ? escapeHtml(nameOf(store, c.workerId)) : t('theManager') })}</p>` : ''}
      ${actionsFor(c, ui)}
    </li>`;
}

function actionsFor(c, ui) {
  if (canRespond(c, ui.user)) {
    if (ui.rejecting === c.id) {
      return `
        <form data-form="reject" data-id="${c.id}" class="reject-form" novalidate>
          <label class="field"><span>${c.proposedByWorker ? t('rejectReason') : t('discrepancy')}</span>
            <textarea name="note" rows="2" placeholder="${t('discrepancyPlaceholder')}" data-autofocus></textarea></label>
          ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
          <div class="row-actions">
            <button type="submit" class="danger">${t('reject')}</button>
            <button type="button" class="link" data-action="cancel-reject">${t('cancel')}</button>
          </div>
        </form>`;
    }
    return `
      <div class="row-actions">
        <button class="primary" data-action="accept" data-id="${c.id}">${t('accept')}</button>
        <button class="secondary" data-action="start-reject" data-id="${c.id}">${t('reject')}</button>
      </div>`;
  }
  if (canEnforce(c, ui.user)) {
    return `<div class="row-actions"><button class="primary" data-action="enforce" data-id="${c.id}">${t('enforce')}</button>
      ${canWithdraw(c, ui.user) ? `<button class="link" data-action="withdraw" data-id="${c.id}">${t('withdraw')}</button>` : ''}</div>`;
  }
  if (canWithdraw(c, ui.user)) {
    return `<div class="row-actions"><button class="link" data-action="withdraw" data-id="${c.id}">${t('withdraw')}</button></div>`;
  }
  return '';
}
