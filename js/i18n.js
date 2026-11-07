// User-facing strings. Code stays in English; the interface is in Spanish
// because the people who clock in are Spanish-speaking staff.

const ES = {
  appName: 'punchclock',
  demoBanner: 'Modo demo: datos ficticios guardados solo en este navegador. No uses datos reales.',
  resetDemo: 'Reiniciar demo',
  resetConfirm: '¿Borrar todos los fichajes de prueba y volver a cargar los datos de ejemplo?',
  logout: 'Cerrar sesión',

  // Login
  whoAreYou: '¿Quién eres?',
  enterPin: 'Introduce tu PIN',
  demoPin: 'PIN demo {pin}',
  wrongPin: 'PIN incorrecto. Vuelve a intentarlo.',
  cancel: 'Cancelar',
  delete: 'Borrar',

  // Roles
  role_worker: 'Trabajador',
  role_manager: 'Encargado',
  role_inspector: 'Inspección',
  schedule_full: 'Jornada completa · {hours} h/semana',
  schedule_part: 'Tiempo parcial · {hours} h/semana ({pct} %)',

  // Tabs
  tab_punch: 'Fichar',
  tab_now: 'Ahora',
  tab_staff: 'Plantilla',
  tab_corrections: 'Correcciones',
  tab_warnings: 'Avisos',
  tab_export: 'Exportar',
  tab_month: 'Mi mes',

  // Punch types
  type_clock_in: 'Entrar',
  type_break_start: 'Pausa',
  type_break_end: 'Volver',
  type_clock_out: 'Salir',
  done_clock_in: 'Entrada registrada a las {time}',
  done_break_start: 'Pausa registrada a las {time}',
  done_break_end: 'Vuelta registrada a las {time}',
  done_clock_out: 'Salida registrada a las {time}',

  // States
  state_out: 'Fuera del trabajo',
  state_working: 'Trabajando desde las {time}',
  state_break: 'En pausa desde las {time}',
  today: 'Hoy',
  noPunchesToday: 'Todavía no has fichado hoy.',
  workedToday: 'Trabajado hoy: {duration}',

  // Month
  month: 'Mes',
  day: 'Día',
  segments: 'Tramos',
  breaks: 'Pausas',
  worked: 'Trabajado',
  ordinary: 'Ordinarias',
  extra: 'Extra',
  complementary: 'Complementarias',
  total: 'Total',
  noShiftsMonth: 'No hay fichajes en este mes.',
  printSummary: 'Imprimir resumen mensual',
  open: 'abierta',
  corrected: 'corregido',
  worker: 'Trabajador',

  // Corrections
  proposeCorrection: 'Proponer una corrección',
  kind: 'Qué quieres corregir',
  kind_amend: 'Cambiar la hora de un fichaje',
  kind_add: 'Añadir un fichaje que falta',
  kind_void: 'Anular un fichaje duplicado',
  pickPunch: 'Fichaje',
  punchType: 'Tipo de fichaje',
  newTime: 'Fecha y hora correctas',
  reason: 'Motivo',
  reasonPlaceholder: 'Por ejemplo: olvidé fichar la salida',
  incidentHint: 'Si el sistema falló, empieza el motivo con "Incidencia técnica".',
  sendProposal: 'Enviar propuesta',
  proposalSent: 'Propuesta enviada. Queda pendiente de respuesta.',
  reasonRequired: 'Escribe el motivo de la corrección.',
  timeRequired: 'Indica la fecha y la hora correctas.',
  punchRequired: 'Elige el fichaje que quieres corregir.',
  futureTime: 'La hora no puede ser posterior a ahora.',
  noPunchesToCorrect: 'No hay fichajes de los últimos 31 días.',

  status_pending: 'Pendiente de respuesta',
  status_applied: 'Aplicada',
  status_applied_disputed: 'Aplicada con discrepancia',
  status_rejected: 'Rechazada',
  status_disputed: 'Rechazada por el trabajador',
  status_withdrawn: 'Retirada',

  proposedBy: 'Propuesta por {name} el {date}',
  respondedBy: '{name} el {date}',
  original: 'Original',
  proposed: 'Propuesto',
  accept: 'Aceptar',
  reject: 'Rechazar',
  enforce: 'Aplicar igualmente',
  withdraw: 'Retirar',
  discrepancy: 'Discrepancia del trabajador',
  rejectReason: 'Motivo del rechazo',
  discrepancyPlaceholder: 'Explica por qué no estás de acuerdo',
  noteRequired: 'Escribe el motivo antes de rechazar.',
  enforceConfirm: 'La corrección se aplicará y la discrepancia del trabajador quedará visible. ¿Continuar?',
  waitingFor: 'Esperando respuesta de: {who}',
  theWorker: 'el trabajador',
  theManager: 'el encargado',
  needsYou: 'Necesitan tu respuesta',
  allCorrections: 'Todas las correcciones',
  myCorrections: 'Mis correcciones',
  noCorrections: 'No hay correcciones.',
  removed: 'anulado',

  // Now
  nowTitle: 'Quién está trabajando ahora',

  // Warnings
  warningsTitle: 'Avisos de los últimos 31 días',
  warningsHint: 'La app no bloquea nada: estos avisos señalan posibles incumplimientos del Estatuto (art. 34.3 y 34.4) para revisarlos.',
  noWarnings: 'Sin avisos.',
  warn_longDay: 'Más de 9 h trabajadas en un día ({duration})',
  warn_shortRest: 'Descanso entre jornadas de solo {duration} (mínimo 12 h)',
  warn_noBreak: 'Más de 6 h seguidas sin pausa ({duration})',
  warn_openShift: 'Jornada sin salida desde el {date} a las {time}',
  warn_anomaly: 'Fichajes desordenados: {detail}',

  // Export
  exportTitle: 'Exportar e integridad',
  exportHint: 'Los CSV usan punto y coma y se abren directamente en Excel.',
  exportPunches: 'Descargar fichajes del mes (CSV)',
  exportCorrections: 'Descargar correcciones del mes (CSV)',
  verify: 'Verificar integridad',
  verifyHint: 'Recalcula la huella (hash) de cada registro y comprueba que la cadena no se ha roto.',
  verifyOk: 'Cadena intacta: {punches} fichajes y {actions} pasos de correcciones verificados.',
  verifyBroken: 'Cadena rota en el registro n.º {seq} de {ledger}. Alguien ha modificado los datos.',
  ledger_punches: 'fichajes',
  ledger_corrections: 'correcciones',
  readOnly: 'Acceso de solo lectura.',

  // Print
  printTitle: 'Resumen mensual de registro de jornada',
  printCompany: 'Empresa',
  printPeriod: 'Periodo',
  printLegal: 'Resumen entregado con el recibo de salarios (arts. 12.4.c, 34.9 y 35.5 del Estatuto de los Trabajadores).',
  printSignCompany: 'Firma de la empresa',
  printSignWorker: 'Recibí, firma del trabajador',
  printGenerated: 'Generado el {date}. Huella del último registro: {hash}',

  // CSV headers
  csv_seq: 'n_registro',
  csv_worker: 'trabajador',
  csv_type: 'tipo',
  csv_at: 'fecha_hora',
  csv_recordedAt: 'registrado_el',
  csv_mode: 'modalidad',
  csv_status: 'estado',
  csv_effectiveAt: 'fecha_hora_vigente',
  csv_correction: 'correccion',
  csv_hash: 'huella',
  csv_prevHash: 'huella_anterior',
  csv_kind: 'tipo_correccion',
  csv_action: 'paso',
  csv_by: 'por',
  csv_note: 'motivo_o_nota',
  csv_target: 'fichaje_afectado',
  csv_newAt: 'nueva_fecha_hora',
  mode_onsite: 'presencial',
  punchStatus_original: 'original',
  punchStatus_amended: 'hora corregida',
  punchStatus_added: 'añadido por corrección',
  punchStatus_voided: 'anulado',
  action_propose: 'propuesta',
  action_accept: 'aceptada',
  action_reject: 'rechazada',
  action_enforce: 'aplicada igualmente',
  action_withdraw: 'retirada',

  // Accessibility and chrome
  language: 'Idioma',
  sections: 'Secciones',
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
};

const EN = {
  appName: 'punchclock',
  demoBanner: 'Demo mode: fictional data stored only in this browser. Do not use real data.',
  resetDemo: 'Reset demo',
  resetConfirm: 'Delete all test punches and reload the sample data?',
  logout: 'Log out',

  whoAreYou: 'Who are you?',
  enterPin: 'Enter your PIN',
  demoPin: 'Demo PIN {pin}',
  wrongPin: 'Wrong PIN. Try again.',
  cancel: 'Cancel',
  delete: 'Delete',

  role_worker: 'Worker',
  role_manager: 'Manager',
  role_inspector: 'Inspectorate',
  schedule_full: 'Full-time · {hours} h/week',
  schedule_part: 'Part-time · {hours} h/week ({pct} %)',

  tab_punch: 'Clock',
  tab_now: 'Now',
  tab_staff: 'Staff',
  tab_corrections: 'Corrections',
  tab_warnings: 'Warnings',
  tab_export: 'Export',
  tab_month: 'My month',

  type_clock_in: 'Clock in',
  type_break_start: 'Break',
  type_break_end: 'Resume',
  type_clock_out: 'Clock out',
  done_clock_in: 'Clocked in at {time}',
  done_break_start: 'Break started at {time}',
  done_break_end: 'Resumed at {time}',
  done_clock_out: 'Clocked out at {time}',

  state_out: 'Off work',
  state_working: 'Working since {time}',
  state_break: 'On a break since {time}',
  today: 'Today',
  noPunchesToday: 'You have not clocked in today yet.',
  workedToday: 'Worked today: {duration}',

  month: 'Month',
  day: 'Day',
  segments: 'Shifts',
  breaks: 'Breaks',
  worked: 'Worked',
  ordinary: 'Ordinary',
  extra: 'Overtime',
  complementary: 'Complementary',
  total: 'Total',
  noShiftsMonth: 'No punches this month.',
  printSummary: 'Print monthly summary',
  open: 'open',
  corrected: 'corrected',
  worker: 'Worker',

  proposeCorrection: 'Propose a correction',
  kind: 'What do you want to correct',
  kind_amend: 'Change the time of a punch',
  kind_add: 'Add a missing punch',
  kind_void: 'Cancel a duplicate punch',
  pickPunch: 'Punch',
  punchType: 'Punch type',
  newTime: 'Correct date and time',
  reason: 'Reason',
  reasonPlaceholder: 'For example: I forgot to clock out',
  incidentHint: 'If the system failed, start the reason with "Technical incident".',
  sendProposal: 'Send proposal',
  proposalSent: 'Proposal sent. It is waiting for an answer.',
  reasonRequired: 'Write the reason for the correction.',
  timeRequired: 'Enter the correct date and time.',
  punchRequired: 'Choose the punch you want to correct.',
  futureTime: 'The time cannot be later than now.',
  noPunchesToCorrect: 'No punches in the last 31 days.',

  status_pending: 'Waiting for an answer',
  status_applied: 'Applied',
  status_applied_disputed: 'Applied with a disagreement',
  status_rejected: 'Rejected',
  status_disputed: 'Rejected by the worker',
  status_withdrawn: 'Withdrawn',

  proposedBy: 'Proposed by {name} on {date}',
  respondedBy: '{name} on {date}',
  original: 'Original',
  proposed: 'Proposed',
  accept: 'Accept',
  reject: 'Reject',
  enforce: 'Apply anyway',
  withdraw: 'Withdraw',
  discrepancy: "Worker's disagreement",
  rejectReason: 'Reason for rejecting',
  discrepancyPlaceholder: 'Explain why you disagree',
  noteRequired: 'Write the reason before rejecting.',
  enforceConfirm: "The correction will be applied and the worker's disagreement will stay visible. Continue?",
  waitingFor: 'Waiting for an answer from: {who}',
  theWorker: 'the worker',
  theManager: 'the manager',
  needsYou: 'Waiting for your answer',
  allCorrections: 'All corrections',
  myCorrections: 'My corrections',
  noCorrections: 'No corrections.',
  removed: 'cancelled',

  nowTitle: 'Who is working right now',

  warningsTitle: 'Warnings from the last 31 days',
  warningsHint: 'The app never blocks anyone: these warnings point out possible breaches of the Workers\' Statute (arts. 34.3 and 34.4) to review.',
  noWarnings: 'No warnings.',
  warn_longDay: 'More than 9 h worked in one day ({duration})',
  warn_shortRest: 'Rest between working days of only {duration} (minimum 12 h)',
  warn_noBreak: 'More than 6 h in a row without a break ({duration})',
  warn_openShift: 'No clock-out since {date} at {time}',
  warn_anomaly: 'Punches out of order: {detail}',

  exportTitle: 'Export and integrity',
  exportHint: 'CSV files use semicolons and open directly in Excel.',
  exportPunches: 'Download punches for the month (CSV)',
  exportCorrections: 'Download corrections for the month (CSV)',
  verify: 'Check integrity',
  verifyHint: 'Recomputes the hash of every record and checks that the chain is unbroken.',
  verifyOk: 'Chain intact: {punches} punches and {actions} correction steps checked.',
  verifyBroken: 'Chain broken at record no. {seq} of {ledger}. Someone has changed the data.',
  ledger_punches: 'punches',
  ledger_corrections: 'corrections',
  readOnly: 'Read-only access.',

  printTitle: 'Monthly working-time summary',
  printCompany: 'Company',
  printPeriod: 'Period',
  printLegal: 'Summary handed over with the payslip (Spanish Workers\' Statute arts. 12.4.c, 34.9 and 35.5).',
  printSignCompany: 'Company signature',
  printSignWorker: 'Received, worker signature',
  printGenerated: 'Generated on {date}. Hash of the latest record: {hash}',

  csv_seq: 'record_no',
  csv_worker: 'worker',
  csv_type: 'type',
  csv_at: 'date_time',
  csv_recordedAt: 'recorded_at',
  csv_mode: 'mode',
  csv_status: 'status',
  csv_effectiveAt: 'effective_date_time',
  csv_correction: 'correction',
  csv_hash: 'hash',
  csv_prevHash: 'previous_hash',
  csv_kind: 'correction_type',
  csv_action: 'step',
  csv_by: 'by',
  csv_note: 'reason_or_note',
  csv_target: 'affected_punch',
  csv_newAt: 'new_date_time',
  mode_onsite: 'on site',
  punchStatus_original: 'original',
  punchStatus_amended: 'time corrected',
  punchStatus_added: 'added by correction',
  punchStatus_voided: 'cancelled',
  action_propose: 'proposed',
  action_accept: 'accepted',
  action_reject: 'rejected',
  action_enforce: 'applied anyway',
  action_withdraw: 'withdrawn',

  language: 'Language',
  sections: 'Sections',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
};

export const LANGUAGES = Object.freeze({
  es: { label: 'ES', name: 'Español', locale: 'es-ES', strings: ES },
  en: { label: 'EN', name: 'English', locale: 'en-GB', strings: EN },
});

const LANG_KEY = 'punchclock.lang';
const hasBrowser = typeof window !== 'undefined';

function initialLang() {
  if (!hasBrowser) return 'es';
  const saved = window.localStorage.getItem(LANG_KEY);
  if (saved && LANGUAGES[saved]) return saved;
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es';
}

let current = initialLang();

export function getLang() { return current; }
export function getLocale() { return LANGUAGES[current].locale; }

export function setLang(lang) {
  if (!LANGUAGES[lang]) return;
  current = lang;
  if (hasBrowser) {
    window.localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
  }
}

/** Translates a key; falls back to Spanish, then to the key itself. */
export function t(key, vars = {}) {
  const text = LANGUAGES[current].strings[key] ?? ES[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}
