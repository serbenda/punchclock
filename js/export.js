// Getting data out: CSV files and the printable monthly summary.
//
// Legal basis: draft Royal Decree art. 6.4 (records in a processable, readable
// format compatible with widely used systems) and Workers' Statute arts. 12.4.c
// and 35.5 (monthly summary handed to the worker with the payslip).

import { t } from './i18n.js';
import {
  escapeHtml, formatDayLabel, formatDateTime, formatHm, formatIsoLocal, formatMonthLabel, formatTime,
} from './format.js';
import { effectivePunches, punchFate } from './corrections.js';
import { ABSENCE_KINDS, buildShifts } from './timesheet.js';
import { monthKey } from './format.js';

const SEPARATOR = ';'; // Spanish Excel expects semicolons

// A cell starting with = + - @ (or tab/CR) is run as a formula by Excel: prefix it with ' unless it is a plain
// number or duration such as -1:30.
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text) && !/^-?[\d.,:]+$/.test(text)) text = `'${text}`;
  return /[;"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(header, rows) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(SEPARATOR));
  return `﻿${lines.join('\r\n')}\r\n`; // BOM so Excel reads accents correctly
}

function download(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const inMonth = (iso, month) => iso && formatIsoLocal(iso).startsWith(month);

/**
 * Month each punch counts in: that of the day its shift started, as in the monthly summary. A night shift
 * from 31 October 22:00 to 1 November 02:00 is October's in both files. Keys are raw punch ids and, for
 * punches added by a correction, `c-<correction id>`; a voided punch keeps its own month.
 */
export function punchMonths(punches, corrections, now = new Date()) {
  const months = new Map();
  const effective = effectivePunches(punches, corrections);
  for (const workerId of new Set(effective.map((p) => p.workerId))) {
    const { shifts } = buildShifts(effective.filter((p) => p.workerId === workerId), now);
    for (const shift of shifts) for (const p of shift.punches) months.set(p.id, shift.dayKey.slice(0, 7));
  }
  for (const p of punches) if (!months.has(p.id)) months.set(p.id, monthKey(p.at));
  return months;
}

/**
 * Every raw punch of the month, with what happened to it and its hash. With `workerId`, only that person's:
 * the file each worker downloads from their own month (their right to their record, ET 34.9).
 */
export function punchesCsv(store, corrections, month, { workerId = null } = {}) {
  const mine = (id) => !workerId || id === workerId;
  const months = punchMonths(store.punches(), corrections, store.now());
  const counts = (id, at) => (months.get(id) ?? (at && monthKey(at))) === month;
  const header = ['seq', 'worker', 'type', 'at', 'recordedAt', 'mode', 'status', 'effectiveAt', 'correction', 'hash', 'prevHash']
    .map((k) => t(`csv_${k}`));
  const rows = store.punches()
    .filter((p) => counts(p.id, p.at) && mine(p.workerId))
    .map((p) => {
      const fate = punchFate(p, corrections);
      return [
        p.seq, store.findWorker(p.workerId)?.name, t(`type_${p.type}`), formatIsoLocal(p.at), formatIsoLocal(p.recordedAt),
        t(`mode_${p.mode}`), t(`punchStatus_${fate.status}`), fate.effectiveAt ? formatIsoLocal(fate.effectiveAt) : '',
        fate.correctionId ?? '', p.hash, p.prevHash,
      ];
    });

  // Punches added by corrections do not exist as raw punches: list them too.
  const addedRows = corrections
    .filter((c) => c.kind === 'add' && c.status === 'applied' && counts(`c-${c.id}`, c.at) && mine(c.workerId))
    .map((c) => ['', store.findWorker(c.workerId)?.name, t(`type_${c.punchType}`), '', '', t('mode_onsite'),
      t('punchStatus_added'), formatIsoLocal(c.at), c.id, '', '']);

  const who = workerId ? `-${slug(store.findWorker(workerId)?.name)}` : '';
  download(`fichajes-${month}${who}.csv`, toCsv(header, [...rows, ...addedRows]));
}

const slug = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'persona';

/**
 * The gestoría's monthly file: one row per person with the month's totals, absence days by kind and the
 * corrections still open (their hours may still change).
 * @param {{worker, summary, openCorrections: number}[]} entries
 */
export function payrollRows(entries) {
  const header = ['worker', 'weeklyHours', 'daysWorked', 'worked', 'ordinary', 'extra', 'extraKind', 'breaks',
    ...ABSENCE_KINDS.map((k) => `absence_${k}`), 'openCorrections'].map((k) => t(`csvp_${k}`));
  const rows = entries.map(({ worker, summary, openCorrections }) => [
    worker.name, worker.weeklyHours ?? 40, summary.days.filter((d) => d.workedMs > 0).length,
    formatHm(summary.totals.workedMs), formatHm(summary.totals.ordinaryMs), formatHm(summary.totals.extraMs),
    t(summary.extraKind), formatHm(summary.totals.breakMs),
    ...ABSENCE_KINDS.map((k) => summary.totals.absenceDays?.[k] ?? 0), openCorrections,
  ]);
  return { header, rows };
}

export function payrollCsv(entries, month) {
  const { header, rows } = payrollRows(entries);
  download(`resumen-gestoria-${month}.csv`, toCsv(header, rows));
}

/** Every step of every correction recorded in the month. */
export function correctionsCsv(store, month) {
  const header = ['seq', 'correction', 'action', 'kind', 'worker', 'target', 'newAt', 'by', 'note', 'recordedAt', 'hash', 'prevHash']
    .map((k) => t(`csv_${k}`));
  const proposals = new Map(store.correctionActions().filter((a) => a.action === 'propose').map((a) => [a.correctionId, a]));
  const rows = store.correctionActions()
    .filter((a) => inMonth(a.recordedAt, month))
    .map((a) => {
      const proposal = proposals.get(a.correctionId) ?? a;
      return [
        a.seq, a.correctionId, t(`action_${a.action}`), t(`kind_${proposal.kind}`), store.findWorker(proposal.workerId)?.name,
        proposal.targetPunchId ?? '', proposal.at ? formatIsoLocal(proposal.at) : '', store.findWorker(a.by)?.name,
        a.note ?? '', formatIsoLocal(a.recordedAt), a.hash, a.prevHash,
      ];
    });
  download(`correcciones-${month}.csv`, toCsv(header, rows));
}

/** Fills the hidden print area with the monthly summary and opens the print dialog. */
export function printMonthlySummary(params) {
  document.getElementById('print-area').innerHTML = summarySheet(params);
  window.print();
}

/** Every person's summary of the month, one per page, to hand out with the payslips. */
export function printAllSummaries({ company, entries, headHash, generatedAt }) {
  document.getElementById('print-area').innerHTML = entries
    .map(({ worker, summary }) => summarySheet({ company, worker, summary, headHash, generatedAt }))
    .join('');
  window.print();
}

function summarySheet({ company, worker, summary, headHash, generatedAt }) {
  const extraLabel = t(summary.extraKind);
  const hours = worker.weeklyHours ?? 40; // the same default timesheet.js uses
  const schedule = worker.schedule === 'part'
    ? t('schedule_part', { hours, pct: Math.round((hours / 40) * 100) })
    : t('schedule_full', { hours });

  const rows = summary.days.map((day) => `
    <tr>
      <td>${escapeHtml(formatDayLabel(day.dayKey))}</td>
      <td>${[day.absence ? t(`absence_${day.absence}`) : '', ...day.shifts.map((s) => `${formatTime(s.start)}–${s.end ? formatTime(s.end) : t('open')}${s.corrected ? ' *' : ''}`)].filter(Boolean).join(', ')}</td>
      <td class="num">${formatHm(day.breakMs)}</td>
      <td class="num">${formatHm(day.workedMs)}</td>
      <td class="num">${formatHm(day.ordinaryMs)}</td>
      <td class="num">${formatHm(day.extraMs)}</td>
    </tr>`).join('');

  return `<section class="print-sheet">
    <h1>${t('printTitle')}</h1>
    <dl class="print-meta">
      <dt>${t('printCompany')}</dt><dd>${escapeHtml(company.name)}</dd>
      <dt>${t('worker')}</dt><dd>${escapeHtml(worker.name)} · ${escapeHtml(schedule)}</dd>
      <dt>${t('printPeriod')}</dt><dd>${escapeHtml(formatMonthLabel(summary.month))}</dd>
    </dl>
    <table>
      <thead><tr>
        <th>${t('day')}</th><th>${t('segments')}</th><th class="num">${t('breaks')}</th>
        <th class="num">${t('worked')}</th><th class="num">${t('ordinary')}</th><th class="num">${escapeHtml(extraLabel)}</th>
      </tr></thead>
      <tbody>${rows || `<tr><td colspan="6">${t('noShiftsMonth')}</td></tr>`}</tbody>
      <tfoot><tr>
        <th colspan="2">${t('total')}</th><th class="num">${formatHm(summary.totals.breakMs)}</th>
        <th class="num">${formatHm(summary.totals.workedMs)}</th><th class="num">${formatHm(summary.totals.ordinaryMs)}</th>
        <th class="num">${formatHm(summary.totals.extraMs)}</th>
      </tr></tfoot>
    </table>
    <p class="print-note">* ${t('corrected')}. ${t('printLegal')}</p>
    <div class="print-signatures"><p>${t('printSignCompany')}</p><p>${t('printSignWorker')}</p></div>
    <p class="print-note">${t('printGenerated', { date: formatDateTime(generatedAt), hash: escapeHtml(headHash ?? '—') })}</p>
  </section>`;
}
