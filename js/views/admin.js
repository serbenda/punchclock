// Administration panel (managers): the bar's details, people, login accounts
// and PINs. The database checks every action again; this screen only asks.

import { t } from '../i18n.js';
import { escapeHtml, formatDate } from '../format.js';
import { scheduleLabel } from './month.js';

const ROLE_OPTIONS = ['worker', 'manager', 'representative', 'inspector', 'kiosk'];

export function adminView({ ui, store }) {
  const a = ui.admin;
  const editing = a.editId ? a.staff.find((w) => w.id === a.editId) : null;
  return `
    ${a.link ? linkPanel(a) : ''}
    ${gettingStarted(ui, store)}
    ${companyForm(ui, store)}
    ${retentionSection(a.retention)}
    <h2>${t('adminStaffTitle')}</h2>
    <p class="muted">${t('adminStaffHint')}</p>
    <ul class="staff-admin">${a.staff.map((w) => personRow(w, ui)).join('')}</ul>
    ${personForm(ui, editing)}`;
}

/** First steps for a company that has just signed up; it disappears once done. */
function gettingStarted(ui, store) {
  const staff = ui.admin.staff ?? [];
  const team = staff.filter((w) => ['worker', 'manager'].includes(w.role) && w.id !== ui.user.id);
  const steps = [
    { key: 'gsTeam', done: team.length > 0 },
    { key: 'gsAccounts', done: team.some((w) => w.email || w.accountConfirmed) },
    { key: 'gsTablet', done: staff.some((w) => w.role === 'kiosk') },
    { key: 'gsPin', done: ui.hasPin !== false },
    ...(store.mode === 'supabase' ? [{ key: 'gsMfa', done: Boolean(ui.hasMfa) }] : []),
  ];
  if (steps.every((s) => s.done)) return '';
  const done = steps.filter((s) => s.done).length;
  return `
    <section class="getting-started" aria-labelledby="gs-title">
      <h2 id="gs-title">${t('gsTitle')} <span class="muted">${t('gsProgress', { done, total: steps.length })}</span></h2>
      <ol>
        ${steps.map((s) => `
          <li class="${s.done ? 'done' : ''}">
            <span class="gs-mark" aria-hidden="true">${s.done ? '✓' : ''}</span>
            <span><strong>${t(s.key)}</strong><br><span class="muted">${t(`${s.key}Hint`)}</span></span>
            <span class="visually-hidden">${s.done ? t('gsDone') : t('gsPending')}</span>
          </li>`).join('')}
      </ol>
    </section>`;
}

function companyForm(ui, store) {
  const company = store.company ?? {};
  return `
    <h2>${t('adminCompanyTitle')}</h2>
    <form data-form="company" class="admin-form" novalidate>
      <label class="field"><span>${t('companyName')}</span>
        <input name="name" value="${escapeHtml(company.name)}" maxlength="120" required></label>
      <label class="check">
        <input type="checkbox" name="requirePresence" ${company.requirePresence ? 'checked' : ''}>
        <span><strong>${t('requirePresenceLabel')}</strong><br><span class="muted">${t('requirePresenceHint')}</span></span>
      </label>
      <button type="submit" class="secondary">${t('saveCompany')}</button>
    </form>`;
}

/** P07: how long the records are kept, the legal hold and, past 4 years, the delete. */
function retentionSection(r) {
  if (!r) return '';
  const mode = (value) => `
    <label class="check">
      <input type="radio" name="mode" value="${value}" ${r.mode === value ? 'checked' : ''}>
      <span><strong>${t(`retention_${value}`)}</strong><br><span class="muted">${t(`retention_${value}Hint`)}</span></span>
    </label>`;
  let status;
  if (r.legalHold) status = `<p class="warning-text">${t('retentionHeld')}</p>`;
  else if (r.due > 0) {
    status = `
      <p>${t('retentionDue', { count: r.due })}</p>
      ${r.forcedAt ? `<p class="muted">${t('retentionForcedAt', { date: formatDate(new Date(r.forcedAt)) })}</p>` : ''}
      <button type="button" class="danger" data-action="retention-purge">${t('retentionPurge')}</button>`;
  } else {
    status = `<p class="muted">${r.oldest ? t('retentionNothingDue', { date: formatDate(new Date(r.oldest)) }) : t('retentionEmpty')}</p>`;
  }
  return `
    <h2>${t('retentionTitle')}</h2>
    <p class="muted">${t('retentionHint')}</p>
    <form data-form="retention" class="admin-form" novalidate>
      <fieldset class="kinds"><legend>${t('retentionModeLegend')}</legend>${mode('ask')}${mode('auto')}</fieldset>
      <label class="check">
        <input type="checkbox" name="legalHold" ${r.legalHold ? 'checked' : ''}>
        <span><strong>${t('legalHoldLabel')}</strong><br><span class="muted">${t('legalHoldHint')}</span></span>
      </label>
      <label class="field"><span>${t('legalHoldNote')}</span>
        <input name="legalHoldNote" value="${escapeHtml(r.legalHoldNote ?? '')}" maxlength="200"></label>
      <button type="submit" class="secondary">${t('retentionSave')}</button>
    </form>
    <div class="retention-status" role="status">${status}</div>`;
}

function accountChip(w) {
  if (['kiosk', 'inspector', 'representative', 'worker', 'manager'].includes(w.role)) {
    if (!w.email && !w.accountConfirmed) return `<span class="chip">${t('accountNone')}</span>`;
    if (!w.accountConfirmed) return `<span class="chip warn">${t('accountPending')}</span>`;
    return `<span class="chip ok">${t('accountActive')}</span>`;
  }
  return '';
}

function pinChip(w) {
  if (w.role !== 'worker' && w.role !== 'manager') return '';
  if (w.pinLocked) return `<span class="chip bad">${t('pinLockedLabel')}</span>`;
  return w.hasPin ? `<span class="chip ok">${t('pinSet')}</span>` : `<span class="chip">${t('pinNone')}</span>`;
}

function personRow(w, ui) {
  const staff = w.role === 'worker' || w.role === 'manager';
  const hasAccount = Boolean(w.email) || w.accountConfirmed;
  const self = w.id === ui.user.id;
  const inviting = ui.admin.inviteFor === w.id;

  const actions = [];
  actions.push(`<button class="link" data-action="admin-edit" data-id="${w.id}">${t('edit')}</button>`);
  if (w.active) {
    if (!hasAccount) actions.push(`<button class="secondary small" data-action="admin-invite-start" data-id="${w.id}">${t('createAccount')}</button>`);
    else if (!self) actions.push(`<button class="link" data-action="admin-reset" data-id="${w.id}">${t('newPasswordLink')}</button>`);
    if (staff && w.pinLocked) actions.push(`<button class="link" data-action="admin-unlock-pin" data-id="${w.id}">${t('unlockPin')}</button>`);
    if (staff && w.hasPin && !self) actions.push(`<button class="link" data-action="admin-clear-pin" data-id="${w.id}">${t('clearPin')}</button>`);
    if (!self) actions.push(`<button class="link danger-link" data-action="admin-active" data-id="${w.id}" data-active="false">${t('deactivate')}</button>`);
  } else {
    actions.push(`<button class="link" data-action="admin-active" data-id="${w.id}" data-active="true">${t('reactivate')}</button>`);
  }

  return `
    <li class="${w.active ? '' : 'is-inactive'}">
      <div class="staff-main">
        <span class="staff-name">${escapeHtml(w.name)}${self ? ` <span class="muted">(${t('you')})</span>` : ''}</span>
        <span class="muted">${t(`role_${w.role}`)}${staff ? ` · ${escapeHtml(scheduleLabel(w))}` : ''}</span>
        ${w.email ? `<span class="muted email">${escapeHtml(w.email)}</span>` : ''}
      </div>
      <div class="chips">
        ${w.active ? '' : `<span class="chip bad">${t('inactive')}</span>`}
        ${accountChip(w)} ${pinChip(w)}
      </div>
      <div class="row-actions">${actions.join('')}</div>
      ${inviting ? `
        <form data-form="admin-invite" data-id="${w.id}" class="invite-form" novalidate>
          <label class="field"><span>${t('accountEmail')}</span>
            <input type="email" name="email" autocomplete="off" data-autofocus></label>
          <div class="row-actions">
            <button type="submit" class="primary">${t('generateLink')}</button>
            <button type="button" class="link" data-action="admin-invite-cancel">${t('cancel')}</button>
          </div>
        </form>` : ''}
    </li>`;
}

function personForm(ui, editing) {
  const w = editing ?? { name: '', role: 'worker', schedule: 'full', weeklyHours: 40 };
  return `
    <h2 id="person-form">${editing ? t('editPerson', { name: escapeHtml(editing.name) }) : t('addPerson')}</h2>
    <form data-form="person" ${editing ? `data-id="${editing.id}"` : ''} class="admin-form" novalidate>
      <label class="field"><span>${t('personName')}</span>
        <input name="name" value="${escapeHtml(w.name)}" maxlength="80" required></label>
      <div class="field-row">
        <label class="field"><span>${t('roleLabel')}</span>
          <select name="role">${ROLE_OPTIONS.map((r) => `<option value="${r}" ${r === w.role ? 'selected' : ''}>${t(`role_${r}`)}</option>`).join('')}</select></label>
        <label class="field" data-staff-only><span>${t('contractLabel')}</span>
          <select name="schedule">
            <option value="full" ${w.schedule === 'full' ? 'selected' : ''}>${t('contract_full')}</option>
            <option value="part" ${w.schedule === 'part' ? 'selected' : ''}>${t('contract_part')}</option>
          </select></label>
      </div>
      <label class="field" data-staff-only><span>${t('weeklyHoursLabel')}</span>
        <input type="number" name="weeklyHours" min="1" max="40" step="0.5" value="${w.weeklyHours ?? 40}"></label>
      ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
      <div class="row-actions">
        <button type="submit" class="primary">${editing ? t('saveChanges') : t('addPersonButton')}</button>
        ${editing ? `<button type="button" class="link" data-action="admin-edit-cancel">${t('cancel')}</button>` : ''}
      </div>
    </form>`;
}

function linkPanel(a) {
  const person = a.staff.find((w) => w.id === a.link.workerId);
  if (a.link.demoPin) {
    return `
      <section class="link-panel" role="status">
        <h2>${t('demoAccountTitle')}</h2>
        <p>${t('demoAccountText', { name: escapeHtml(person?.name ?? ''), pin: a.link.demoPin })}</p>
        <button class="link" data-action="admin-link-close">${t('close')}</button>
      </section>`;
  }
  return `
    <section class="link-panel" role="status">
      <h2>${t('linkTitle', { name: escapeHtml(person?.name ?? '') })}</h2>
      <p>${t('linkHint')}</p>
      ${a.link.qrSvg ? `<div class="qr-image small">${a.link.qrSvg}</div>` : ''}
      <input class="link-box" readonly value="${escapeHtml(a.link.url)}" aria-label="${t('linkTitle', { name: '' })}">
      <div class="row-actions">
        <button class="primary" data-action="admin-link-copy">${t('copyLink')}</button>
        ${typeof navigator !== 'undefined' && navigator.share ? `<button class="secondary" data-action="admin-link-share">${t('shareLink')}</button>` : ''}
        <button class="link" data-action="admin-link-close">${t('close')}</button>
      </div>
    </section>`;
}
