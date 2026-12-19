// Tiny Time — a local, offline time tracker that lives in the menu bar.
//
// "mainWindow": false — at rest there is NO WebView at all: just this backend,
// a sqlite file and a tray item we draw ourselves (~17 MiB on macOS). Two
// named windows exist only while you use them:
//
//   pop  the little popover that drops from the tray (day view, start/stop,
//        quick entry). Hidden on blur, then CLOSED after a short grace period
//        so WebKit's memory goes away too.
//   app  the full app: timesheet, reports with graphs, clients, projects,
//        tasks, settings. A normal window; while it's open we're a regular
//        Dock app, when it closes we drop back to menu-bar only.
//
// The backend is the clock (a hidden page is throttled to near-zero): a
// running entry stores started_at, and its length is always computed as
// seconds + (now − started_at). Pages are thin renderers.

import * as db from './db.ts';
import { renderTrayPNG, renderTraySquarePNG } from './traypng.ts';
import { parseHarvest, toHarvestCSV, parseInvoices, INVOICE_PROMPT } from './harvest.ts';
import { handoff } from './tally.ts';
import { CSS_FILE, CSS_MAX, STARTER } from './invoicecss.ts';
import { invoiceDoc } from '../shared/invoice.ts';
import { addDays, fmtHM, isYmd, todayYmd as today, weekOf as weekOfStart } from '../shared/dates.ts';
import { COUNTRY_CODES, PAPER, paperOf } from '../shared/countries.ts';
import type { Api, ApiName, Events, TallyResult, View } from '../shared/api.ts';
import type { Business, CountryCode, InvoiceStatus, InvoiceStyle, InvoiceView, PopAnchor, PopSnapshot, Prefs, ShortcutId, UpdateState, Ymd } from '../shared/types.ts';

// every api method, typed from the contract in shared/api.ts
type ApiImpl = { [K in ApiName]: (p: Parameters<Api[K]> extends [] ? void : Parameters<Api[K]>[0], app: TinyApp, meta: TinyApiMeta) => Promise<ReturnType<Api[K]>> };
type Rect = { x: number; y: number; w: number; h: number };

const POP = { w: 380, h: 520 };
// macOS gets the two-zone pill in the menu bar. Windows and Linux trays are
// square: a single icon, the time in its tooltip, and a click opens the popover.
let IS_MAC = true;                       // set in init from app.system.os()
const POP_MAX_W = 560, POP_MIN_H = 430;  // torn-off resize bounds
const POP_CLOSE_AFTER = 45_000;          // ms hidden before the popover's WebView is torn down
const SC_IDS: ShortcutId[] = ['sc_pop', 'sc_timer', 'sc_new', 'sc_app'];
const HELP_URL = 'https://apps.tarwin.art/tiny-time/docs/';

let app: TinyApp;
// app.push, typed by the events in shared/api.ts
const push = <K extends keyof Events>(name: K, data: Events[K], win?: string) => (win ? app.window(win).push(name, data) : app.push(name, data));
const DEFAULT_ACCENT = '#22a676';
// business: you, as your invoices show you. india follows business.country.
const BUSINESS: Business = { country: '', name: '', tax_id: '', registered: false, from: '', payment: '', footer: '', paper: '', logo: '', style: '', custom_css: false };
let prefs: Prefs = { idleEnabled: true, idleMinutes: 10, weekStart: 1, entryFirst: 'notes', india: false, accent: DEFAULT_ACCENT, appearance: 'system', shortcuts: {}, harvestName: { first: '', last: '' }, business: { ...BUSINESS } };
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const accentRGB = () => { const h = isHex(prefs.accent) ? prefs.accent : DEFAULT_ACCENT; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
let popState = 'closed';                 // 'closed' | 'hidden' | 'shown'
let popCloseTimer: ReturnType<typeof setTimeout> | null = null;
let popLastHide = 0;
let popPending: { view: 'new' | null } | null = null;   // for a popover page that's still loading
let popAnchor: PopAnchor | null = null;
// Torn-off popover (Till's trick): drag the header away from the menu bar and
// it becomes a plain window — resizable, normal level, survives losing focus.
// Drag it back under the tray icon to re-attach. The page drives the drag; we
// own the mode and the remembered rect (persisted as 'popwin').
let detached = false;
let detRect: Rect | null = null;         // while detached
let appOpen = false;
let modalOpen = false;                   // a native dialog from the popover is up — don't hide on blur
let lastTrayKey = '';
// Screenshot tour (scripts/screenshots.sh): TINYTIME_TOUR=<dir> runs on demo
// data in that dir and never reads or writes your settings.
const TOUR = tjs.env.TINYTIME_TOUR || '';
const save = (k: string, v: unknown) => (TOUR ? Promise.resolve() : app.store.set(k, v).catch(() => {}));
let idleTick = 0;

const weekOf = (d: Ymd) => weekOfStart(d, prefs.weekStart);

// ── broadcast ────────────────────────────────────────────────────────────────
function changed() {
  updateTray();
  if (popState !== 'closed' || appOpen || invOpen) push('changed', {});
}

// ── tray ─────────────────────────────────────────────────────────────────────
let trayN = 0;
let tmpDir = (tjs.env.TMPDIR || tjs.env.TEMP || '/tmp').replace(/[\\/]$/, '');   // replaced by app.paths().temp in init
const trayPath = () => tmpDir + '/tinytime-tray-' + (trayN ^= 1) + '.png';

function updateTray(force = false) {
  const run = db.running();
  const text = run ? fmtHM(run.seconds) : '-:--';
  const key = (run ? 'run:' + run.id : 'idle') + '|' + text;
  if (!force && key === lastTrayKey) return;
  lastTrayKey = key;
  const last = run ? null : db.lastEntry();
  const menu: TinyMenuItem[] = [
    { id: 'pop', label: 'Open Tiny Time' },
    { id: 'new', label: 'New Time Entry…' },
    { id: 'app', label: 'Dashboard & Reports…' },
    { separator: true },
    run ? { id: 'stop', label: `Stop “${run.project} · ${run.task}”` }
        : last ? { id: 'resume', label: `Start “${last.project} · ${last.task}”` }
               : { id: 'resume', label: 'Start last timer', enabled: false },
    { separator: true },
    { id: 'settings', label: 'Settings…' },
    upd.latest ? { id: 'install-update', label: `Update to ${upd.latest}…` } : { id: 'check-updates', label: 'Check for Updates…' },
    { id: 'quit', label: 'Quit Tiny Time' },
  ];
  const tooltip = IS_MAC
    ? (run ? `Tracking ${run.client} · ${run.project} — ${run.task}` : 'Tiny Time — ▶ starts your last timer, the time opens the day')
    : (run ? `Tiny Time — ${text} on ${run.project} · ${run.task}` : 'Tiny Time — click to open, right-click for the menu');
  const spec: TinyTraySpec = { tooltip, primaryAction: true, menu };
  (async () => {
    try {
      const path = trayPath();
      await tjs.writeFile(path, IS_MAC ? renderTrayPNG(!!run, text, accentRGB()) : renderTraySquarePNG(!!run, accentRGB()));
      app.tray.set({ ...spec, title: '', icon: path, template: false });
    } catch (e) {
      app.tray.set({ ...spec, title: IS_MAC ? text : '', icon: IS_MAC ? (run ? 'sf:pause.fill' : 'sf:play.fill') : (run ? 'emoji:⏸' : 'emoji:▶') });
    }
  })();
}

// The pill is two zones — ▶/‖ on the left, the time on the right — but a
// status item is one click target. tray.position() + mousePosition() tell us
// which half was hit.
async function onTrayClick() {
  if (!IS_MAC) { togglePopover(); return; }          // one zone off the Mac: open the day
  try {
    const [spot, mouse] = await Promise.all([app.tray.position(), app.mousePosition()]);
    if (spot && mouse && typeof mouse.x === 'number') {
      if (mouse.x >= spot.x + spot.width * 0.34) { togglePopover(); return; }
    }
  } catch (e) {}
  toggleTimer();
}

function toggleTimer() {
  const run = db.running();
  if (run) db.stopRunning();
  else {
    const last = db.lastEntry();
    if (!last) { showPopover(db.isEmpty() ? {} : { view: 'new' }); return; }
    db.startEntry(last.id, today());
  }
  changed();
}

// ── popover ──────────────────────────────────────────────────────────────────
async function anchorRect(): Promise<PopAnchor> {
  const W = POP.w;
  let x = 40, y = 32, pointer = W - 60, side: PopAnchor['side'] = 'up';   // side: where the pointer is

  try {
    const spot = await app.tray.position();
    const screens = await app.screens();
    const rects = (screens || []).map((s) => s.visible || s);
    if (spot) {
      const cx = spot.x + spot.width / 2;
      const scr = rects.find((s) => cx >= s.x && cx < s.x + s.width) || rects[0] || { x: 0, y: 0, width: 1440, height: 900 };
      // tray at the bottom of the screen (Windows taskbar): open above it
      if (spot.y > scr.y + scr.height / 2) { side = 'down'; y = spot.y - POP.h - 4; }
      else y = spot.y + spot.height + 4;
      x = Math.round(cx - (W - 46));                 // pointer sits ~46px from the card's right edge
      x = Math.max(scr.x + 8, Math.min(x, scr.x + scr.width - W - 8));
      pointer = Math.round(Math.max(24, Math.min(W - 24, cx - x)));
    } else if (rects[0]) {                           // no tray geometry (Linux): top-right corner
      x = rects[0].x + rects[0].width - W - 12; y = rects[0].y + 8;
    }
  } catch (e) {}
  return { x, y, pointer, side };
}

// keep a remembered torn-off rect on a display that still exists
async function clampDetRect() {
  if (!detRect) return;
  try {
    const rects = ((await app.screens()) || []).map((s) => s.visible || s);
    const cx = detRect.x + detRect.w / 2, cy = detRect.y + 20;
    const scr = rects.find((s) => cx >= s.x && cx < s.x + s.width && cy >= s.y && cy < s.y + s.height)
      || rects[0] || { x: 0, y: 0, width: 1440, height: 900 };
    detRect.w = Math.max(POP.w, Math.min(detRect.w, POP_MAX_W));
    detRect.h = Math.max(POP_MIN_H, Math.min(detRect.h, scr.height));
    detRect.x = Math.max(scr.x, Math.min(detRect.x, scr.x + scr.width - detRect.w));
    detRect.y = Math.max(scr.y, Math.min(detRect.y, scr.y + scr.height - 80));
  } catch (e) {}
}
const savePopWin = () => save('popwin', { detached, rect: detRect });

async function showPopover(opts: { view?: 'new' } = {}) {
  if (popCloseTimer) clearTimeout(popCloseTimer);
  popCloseTimer = null;
  const a = await anchorRect();
  popAnchor = a;
  if (detached && detRect) await clampDetRect();
  const r = detached && detRect ? detRect : { x: a.x, y: a.y, w: POP.w, h: POP.h };
  const fresh = popState === 'closed';
  if (fresh) {
    popPending = { view: opts.view || null };
    app.win.open('pop', {
      page: 'popover.html', title: 'Tiny Time Popover', size: `${r.w}x${r.h}`, x: r.x, y: r.y, show: false,
      chrome: { frame: false, windowControls: false, transparent: true },
    });
  }
  const w = app.window('pop');
  if (detached) {
    try { w.setResizable(true); w.setMinSize(POP.w, POP_MIN_H); } catch (e) {}
    try { w.setLevel('normal'); w.setAllSpaces(false); } catch (e) {}
    w.show();
    // position AFTER show — resizing a hidden window re-centers it on macOS
    try { w.setSize(r.w, r.h); w.setPosition(r.x, r.y); } catch (e) {}
  } else {
    try { w.setResizable(false); if (!fresh) w.setSize(POP.w, POP.h); w.setPosition(a.x, a.y); } catch (e) {}
    try { w.setLevel('floating'); w.setAllSpaces(true); } catch (e) {}
    w.show();
  }
  popState = 'shown';
  push('shown', { anchor: a, detached, view: opts.view || null }, 'pop');
  updateTray(true);
}

// the page's header drag let go: tear off at rect, or snap back under the tray
async function setDetached(on: boolean, rect: Partial<Rect> = {}) {
  const was = detached;
  detached = !!on;
  if (detached) {
    detRect = { x: Math.round(rect.x || 0), y: Math.round(rect.y || 0), w: Math.round(rect.w || 0) || POP.w, h: Math.round(rect.h || 0) || POP.h };
    if (!was) {
      const w = app.window('pop');
      try { w.setResizable(true); w.setMinSize(POP.w, POP_MIN_H); } catch (e) {}
      try { w.setLevel('normal'); w.setAllSpaces(false); } catch (e) {}
    }
    push('mode', { detached: true, anchor: await anchorRect() }, 'pop');
  } else {
    detRect = null;
    await showPopover();                 // snaps under the tray, restores size/level
    push('mode', { detached: false }, 'pop');
  }
  savePopWin();
}

function hidePopover() {
  if (popState !== 'shown' || modalOpen) return;
  popState = 'hidden';
  popLastHide = Date.now();
  try { app.window('pop').hide({ app: false }); } catch (e) {}
  if (popCloseTimer) clearTimeout(popCloseTimer);
  popCloseTimer = setTimeout(() => {
    popCloseTimer = null;
    if (popState !== 'hidden') return;
    popState = 'closed';
    try { app.window('pop').close(); } catch (e) {}
  }, POP_CLOSE_AFTER);
}

async function togglePopover() {
  if (popState === 'shown') {
    // a torn-off window buried under other windows comes forward instead
    if (detached) {
      try { const st = await app.window('pop').getState(); if (st && st.minimized) { app.window('pop').restore(); return; } if (st && st.visible && !st.focused) { app.window('pop').show(); return; } } catch (e) {}
    }
    hidePopover(); return;
  }
  // clicking the tray while the popover is up blurs it first (which hides
  // it) — don't let that same click pop it straight back open
  if (Date.now() - popLastHide < 250) return;
  showPopover();
}

// ── the full app window ──────────────────────────────────────────────────────
function openApp(view?: View | 'new' | null) {
  if (popState === 'shown' && !detached) hidePopover();
  if (!appOpen) {
    appOpen = true;
    appPendingView = view || null;                   // the page asks for it once it's loaded
    try { app.presence('normal'); } catch (e) {}     // Dock icon + ⌘-Tab while it's open
    app.win.open('app', { page: 'app.html', title: 'Tiny Time', size: '1180x760', minSize: '900x580' });
  } else if (view) {
    push('view', { view }, 'app');
  }
  try { app.window('app').show(); } catch (e) {}
}
let appPendingView: View | 'new' | null = null;

// ── idle detection ───────────────────────────────────────────────────────────
async function checkIdle() {
  if (!prefs.idleEnabled) return;
  if (!db.running()) return;
  try {
    const idle = Math.floor(await app.system.idleTime());
    if (!(idle >= Math.max(1, prefs.idleMinutes) * 60)) return;
    const e = db.stopIdle(idle);
    changed();
    if (e) app.notify('Timer stopped', `You were away ${Math.round(idle / 60)} min — “${e.project} · ${e.task}” stopped at ${fmtHM(e.seconds)}.`);
  } catch (e) {}
}

// ── shortcuts ────────────────────────────────────────────────────────────────
async function applyShortcut(id: ShortcutId, combo: string | null) {
  if (!SC_IDS.includes(id)) return false;
  try { app.hotkey.unregister(id); } catch (e) {}
  if (combo) {
    try { app.hotkey.register(id, combo); } catch (e) { return false; }
    prefs.shortcuts[id] = combo;
  } else delete prefs.shortcuts[id];
  await save('prefs', prefs);
  return true;
}

// ── popover snapshot ─────────────────────────────────────────────────────────
function popSnapshot(date?: Ymd | null): PopSnapshot {
  const t = today();
  const sel = isYmd(date) ? date : t;
  const week = weekOf(sel);
  const totals = Object.fromEntries(db.dayTotals(week[0], week[6]).map((r) => [r.date, r.seconds]));
  const tw = weekOf(t);
  const cat = db.catalog();
  const run = db.running();
  return {
    today: t, selDate: sel, weekStart: prefs.weekStart, entryFirst: prefs.entryFirst,
    week: week.map((d) => ({ date: d, total: totals[d] || 0 })),
    entries: db.entriesBetween(sel, sel),
    running: run,
    summary: {
      today: db.totalBetween(t, t),
      week: db.totalBetween(tw[0], tw[6]),
      month: db.totalBetween(t.slice(0, 8) + '01', t.slice(0, 8) + '31'),
    },
    empty: cat.clients.length === 0,
    catalog: cat,
  };
}

// ── api ──────────────────────────────────────────────────────────────────────
const id = (v: unknown) => Number(v) || 0;

export const api: ApiImpl = {
  // popover
  popHello: async () => { const p = popPending; popPending = null; return { anchor: popAnchor, detached, view: p ? p.view : null, accent: prefs.accent, appearance: prefs.appearance }; },
  popState: async ({ date }) => popSnapshot(date),
  hidePopover: async () => { hidePopover(); return true; },
  // blur only dismisses an ATTACHED popover; a torn-off one stays put
  blurPopover: async () => { if (!detached) hidePopover(); return true; },
  setDetached: async ({ detached: on, x, y, w, h }) => { await setDetached(on, { x, y, w, h }); return { detached }; },
  // while torn off: remember moves/resizes so reopen + relaunch restore them
  saveWinRect: async ({ x, y, w, h }) => {
    if (!detached) return false;
    detRect = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    savePopWin(); return true;
  },
  setModal: async ({ on }) => { modalOpen = !!on; return true; },

  // app window
  openApp: async ({ view }) => { openApp(view); return true; },
  appHello: async () => { const v = appPendingView; appPendingView = null; return { view: v, weekStart: prefs.weekStart, entryFirst: prefs.entryFirst, india: !!prefs.india, accent: prefs.accent, appearance: prefs.appearance }; },

  // catalog
  catalog: async () => db.catalog(),
  saveClient: async (c) => { const r = db.saveClient(c); changed(); return r; },
  deleteClient: async ({ id: x }) => { db.deleteClient(id(x)); changed(); return true; },
  saveProject: async (p) => { const r = db.saveProject({ ...p, client_id: id(p.client_id) }); changed(); return r; },
  deleteProject: async ({ id: x }) => { db.deleteProject(id(x)); changed(); return true; },
  saveTask: async (t) => { const r = db.saveTask(t); changed(); return r; },
  deleteTask: async ({ id: x }) => { db.deleteTask(id(x)); changed(); return true; },

  // time
  today: async () => today(),
  entries: async ({ from, to }) => {
    if (!isYmd(from) || !isYmd(to)) throw new Error('Bad date range.');
    return { entries: db.entriesBetween(from, to), running: db.running(), today: today() };
  },
  saveEntry: async (e) => {
    const r = db.saveEntry({ ...e, date: e.date || today() });
    changed(); return r;
  },
  deleteEntry: async ({ id: x }) => { db.deleteEntry(id(x)); changed(); return true; },
  startEntry: async ({ id: x }) => { const r = db.startEntry(id(x), today()); changed(); return r; },
  stopTimer: async () => { db.stopRunning(); changed(); return true; },

  // reports
  report: async ({ from, to, client_id, project_id, invoiced }) => {
    if (!isYmd(from) || !isYmd(to)) throw new Error('Bad date range.');
    return { rows: db.report(from, to, { client_id, project_id, invoiced }), catalog: db.catalog(), today: today() };
  },
  exportCSV: async ({ from, to, client_id, project_id, invoiced }) => {
    const rows = db.exportRows(from, to, { client_id, project_id, invoiced });
    const path = await app.dialog.saveFile({ types: ['csv'], name: from === '0000-01-01' ? `tiny-time-${today()}.csv` : `tiny-time-${from}-to-${to}.csv` });
    if (!path) return null;
    const cell = (v: unknown) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [['Date', 'Client', 'Project', 'Task', 'Notes', 'Hours', 'Rate', 'Amount', 'Currency', 'Invoice', 'Invoice Date'].join(',')];
    for (const r of rows) {
      const h = r.seconds / 3600;
      lines.push([r.date, r.client, r.project, r.task, r.notes, h.toFixed(2), r.rate, (h * r.rate).toFixed(2), r.currency,
        r.invoice_id ? r.invoice_number || '#' + r.invoice_id : '', r.invoice_date || ''].map(cell).join(','));
    }
    await tjs.writeFile(path, new TextEncoder().encode(lines.join('\n') + '\n'));
    return path;
  },

  // Harvest: the same columns as its Detailed time report export. No range = everything.
  exportHarvest: async ({ from, to, client_id, project_id, invoiced }) => {
    const all = !isYmd(from) || !isYmd(to);
    const rows = db.exportRows(all ? '0000-01-01' : from!, all ? '9999-12-31' : to!, { client_id, project_id, invoiced });
    if (!rows.length) throw new Error('There’s no time to export in this range.');
    const name = all ? `harvest-time-${today()}.csv` : `harvest-time-${from}-to-${to}.csv`;
    const path = await app.dialog.saveFile({ types: ['csv'], name });
    if (!path) return null;
    await tjs.writeFile(path, new TextEncoder().encode(toHarvestCSV(rows, prefs.harvestName)));
    return { path, entries: rows.length };
  },
  // pick a file, preview what it would add, confirm, import
  importHarvest: async () => {
    const path = await app.dialog.openFile({ types: ['csv'] });
    if (!path) return null;
    const { rows, skipped, name } = parseHarvest(new TextDecoder().decode(await tjs.readFile(path)));
    if (!rows.length) throw new Error('No time entries found in that file.');
    const pre = db.importRows(rows, { dry: true });
    const list = (label: string, xs: string[]) => (xs.length ? `\nNew ${label}: ${xs.slice(0, 6).join(', ')}${xs.length > 6 ? ` and ${xs.length - 6} more` : ''}` : '');
    // already imported, but Harvest's invoiced flags haven't been turned into invoices yet
    if (!pre.entries && pre.invoiced.length) return { entries: 0, duplicates: pre.duplicates, seconds: 0, invoiced: pre.invoiced, skipped };
    if (!pre.entries) {
      await app.dialog.alert('Nothing new to import', { detail: `All ${pre.duplicates} entries in this file are already in Tiny Time.` });
      return { entries: 0, duplicates: pre.duplicates, seconds: 0, invoiced: [] };
    }
    const detail = `${pre.entries} time entries, ${(pre.seconds / 3600).toFixed(1)} hours.`
      + (pre.duplicates ? `\n${pre.duplicates} already in Tiny Time will be skipped.` : '')
      + (skipped ? `\n${skipped} rows without a date, hours, client, project or task will be skipped.` : '')
      + list('clients', pre.clients) + list('projects', pre.projects) + list('tasks', pre.tasks)
      + (pre.rateNotes.length ? `\n\nSome Harvest rates won't carry over exactly:\n${pre.rateNotes.slice(0, 6).join('\n')}${pre.rateNotes.length > 6 ? `\nand ${pre.rateNotes.length - 6} more` : ''}` : '')
      + (pre.invoiced.length ? `\n\nHarvest marks ${pre.invoiced.length} of these entries as invoiced. Next you can say which invoices they were on.` : '');
    if (!(await app.dialog.confirm('Import from Harvest?', { detail, ok: 'Import', cancel: 'Cancel' }))) return null;
    const res = db.importRows(rows);
    if (name && !prefs.harvestName.first && !prefs.harvestName.last) { prefs.harvestName = name; await save('prefs', prefs); }
    changed();
    return { ...res, skipped };
  },

  // invoices
  invoices: async () => ({ invoices: db.invoices(), unbilled: db.unbilled(), today: today() }),
  invoicePreview: async (sel) => {
    const p = db.invoicePreview(sel);
    return { ...p, suggested: db.suggestInvoiceNumber(p.client ? p.client.id : 'client_id' in sel ? sel.client_id : null, today()) };
  },
  createInvoice: async (inv) => {
    const iid = db.createInvoice(inv);
    changed();
    return { id: iid, tally: inv.tally ? await sendToTally(iid) : null };
  },
  updateInvoice: async (inv) => { db.updateInvoice(inv); changed(); return true; },
  deleteInvoice: async ({ id: x }) => { db.deleteInvoice(id(x)); changed(); return true; },
  sendToTally: async ({ id: x }) => sendToTally(id(x)),
  entriesByIds: async ({ ids }) => db.entriesByIds(ids),
  // Harvest invoices: instructions for a chat bot, and the CSV it writes back
  copyInvoicePrompt: async () => !!(await app.clipboard.write({ text: INVOICE_PROMPT })),
  readInvoiceCSV: async () => {
    const path = await app.dialog.openFile({ types: ['csv', 'txt'] });
    if (!path) return null;
    const res = parseInvoices(new TextDecoder().decode(await tjs.readFile(path)));
    if (!res.invoices.length) throw new Error('No invoices found in that file. Each row needs an issue date (YYYY-MM-DD) and a client.');
    return res;
  },

  // settings
  getPrefs: async () => {
    let autostart: string | boolean = 'unsupported';
    try { autostart = await app.launchAtLogin.get(); } catch (e) {}
    let dataDir = '';
    try { dataDir = (await app.paths()).data; } catch (e) {}
    return { prefs, autostart, dataDir };
  },
  setPrefs: async (patch) => {
    if (patch.idleEnabled !== undefined) prefs.idleEnabled = !!patch.idleEnabled;
    if (patch.idleMinutes !== undefined) prefs.idleMinutes = Math.min(240, Math.max(1, Math.round(Number(patch.idleMinutes)) || 10));
    if (patch.weekStart !== undefined) prefs.weekStart = Number(patch.weekStart) === 0 ? 0 : 1;
    if (patch.entryFirst !== undefined) prefs.entryFirst = patch.entryFirst === 'duration' ? 'duration' : 'notes';
    if (patch.india !== undefined) { prefs.india = !!patch.india; db.setIndia(prefs.india); }
    if (patch.accent !== undefined) prefs.accent = isHex(patch.accent) ? patch.accent.toLowerCase() : DEFAULT_ACCENT;
    if (patch.appearance !== undefined) prefs.appearance = patch.appearance === 'light' || patch.appearance === 'dark' ? patch.appearance : 'system';
    if (patch.harvestName !== undefined) prefs.harvestName = { first: String(patch.harvestName.first || '').trim().slice(0, 100), last: String(patch.harvestName.last || '').trim().slice(0, 100) };
    if (patch.business && typeof patch.business === 'object') setBusiness(patch.business);
    await save('prefs', prefs);
    if (patch.accent !== undefined) updateTray(true);
    if (patch.accent !== undefined || patch.appearance !== undefined) push('theme', { accent: prefs.accent, appearance: prefs.appearance });
    changed();
    return prefs;
  },
  setAutostart: async ({ enabled }) => {
    try { await app.launchAtLogin.set(!!enabled); } catch (e) {}
    try { return await app.launchAtLogin.get(); } catch (e) { return 'unsupported'; }
  },
  setShortcut: async ({ id: sid, combo }) => ({ ok: await applyShortcut(sid, combo || null), shortcuts: prefs.shortcuts }),
  updateState: async () => updState(),
  checkUpdate: async () => runCheck(false),
  installUpdate: async () => { await installUpdate(); return true; },
  revealData: async () => { try { await app.shell.reveal((await app.paths()).data.replace(/\/$/, '') + '/tinytime.db'); } catch (e) {} return true; },
  seedSample: async () => {
    if (!db.isEmpty()) throw new Error('Sample data can only be added to an empty Tiny Time.');
    db.seed(today()); changed(); return true;
  },
  wipeAll: async () => { db.wipe(); changed(); return true; },
  openHelp: async ({ page }) => { openHelp(page); return true; },

  // the printable invoice
  openInvoice: async ({ id: x, style }) => { openInvoice(id(x), { style: !!style }); return true; },
  invHello: async () => { const v = invPending; invPending = null; return { id: v ? v.id : null, style: !!(v && v.style), accent: prefs.accent, appearance: prefs.appearance }; },
  invoiceDoc: async ({ id: x, sample }) => (id(x) ? docFor(id(x)) : { ...sampleDoc(sample), css: prefs.business.custom_css ? await readInvoiceCSS() : '' }),
  // the style panel: on your latest invoice, or a made-up one before your first
  openInvoiceStyle: async () => { openInvoice(0, { style: true }); return true; },
  getInvoiceCSS: async () => { const path = await invoiceCSSPath(); return (await exists(path)) ? { css: await readInvoiceCSS(), path } : { css: STARTER, path, starter: true }; },
  saveInvoiceCSS: async ({ css }) => {
    const bytes = new TextEncoder().encode(String(css || ''));
    if (bytes.length > CSS_MAX) throw new Error('That CSS is over 256 KB. An invoice style needs far less.');
    await tjs.writeFile(await invoiceCSSPath(), bytes);
    return true;
  },
  exportInvoiceHTML: async (p) => exportInvoiceHTML(p),
  revealInvoiceCSS: async () => { try { await app.shell.reveal(await invoiceCSSPath()); } catch (e) {} return true; },
  setInvoiceStatus: async ({ id: x, status, paid_on }) => { db.setInvoiceStatus(id(x), status, paid_on || ''); changed(); return true; },
  saveInvoicePDF: async ({ id: x }) => saveInvoicePDF(id(x)),
  pdfHello: async () => (pdfJob ? { id: pdfJob.id, path: pdfJob.path, accent: prefs.accent } : null),
  pdfDone: async ({ error }) => { if (pdfJob) pdfJob.finish(error ? new Error(String(error)) : null); return true; },
  chooseLogo: async () => {
    const path = await app.dialog.openFile({ types: ['png', 'jpg', 'jpeg', 'svg', 'webp'] });
    if (!path) return null;
    const bytes = await tjs.readFile(path);
    if (bytes.length > 512 * 1024) throw new Error('That image is over 512 KB. A logo for an invoice can be much smaller: try a PNG about 600 pixels wide.');
    const ext = path.toLowerCase().split('.').pop() || '';
    const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    prefs.business.logo = `data:${mime};base64,` + btoa(bin);
    await save('prefs', prefs);
    changed();
    return prefs.business.logo;
  },
};

// the user guide on the microsite; page is a guide slug, e.g. 'invoices' or
// 'clients-projects-tasks#tasks', and anything else opens the front page
function openHelp(page?: string) {
  const url = HELP_URL + (typeof page === 'string' && /^[a-z-]+(#[a-z0-9-]+)?$/.test(page) ? page : '');
  Promise.resolve().then(() => app.shell.open(url)).catch(() => {});
}

// ── the printable invoice ────────────────────────────────────────────────────
function setBusiness(b: Partial<Business>) {
  const t = (v: unknown, max: number) => String(v == null ? '' : v).trim().slice(0, max);
  const cur = prefs.business;
  const next = { ...cur };
  if (b.country !== undefined) next.country = (COUNTRY_CODES as CountryCode[]).includes(b.country) ? b.country : '';
  if (b.name !== undefined) next.name = t(b.name, 200);
  if (b.tax_id !== undefined) next.tax_id = t(b.tax_id, 30);
  if (b.registered !== undefined) next.registered = !!b.registered;
  for (const k of ['from', 'payment', 'footer'] as const) if (b[k] !== undefined) next[k] = String(b[k] || '').slice(0, 2000).replace(/\s+$/, '');
  if (b.paper !== undefined) next.paper = b.paper === 'a4' || b.paper === 'letter' ? b.paper : '';
  if (b.logo !== undefined && !b.logo) next.logo = '';
  if (b.style !== undefined) next.style = STYLES.includes(b.style) ? b.style : '';
  if (b.custom_css !== undefined) next.custom_css = !!b.custom_css;
  prefs.business = next;
  prefs.india = next.country === 'IN';
  db.setIndia(prefs.india);
}
// a sheet the size of the paper, in points: on macOS the PDF is one page the
// size of the page's content, so the window that makes it is exactly that
// the built-in looks (invoice.css); '' is classic
const STYLES: InvoiceStyle[] = ['minimal', 'bold', 'elegant', 'compact'];

async function docFor(iid: number): Promise<InvoiceView> {
  const inv = db.invoice(iid);
  if (!inv) throw new Error('That invoice no longer exists.');
  const b = prefs.business;
  const css = b.custom_css ? await readInvoiceCSS() : '';
  return { ...invoiceDoc(inv, db.client(inv.client_id)!, db.invoiceEntries(iid)), business: { ...b, paper: paperOf(b) }, css, today: today() };
}

// your own CSS for invoices: a file in the data folder, so any editor will do
async function invoiceCSSPath() { return (await app.paths()).data.replace(/[\\/]$/, '') + '/' + CSS_FILE; }
async function readInvoiceCSS() {
  try {
    const bytes = await tjs.readFile(await invoiceCSSPath());
    return new TextDecoder().decode(bytes.length > CSS_MAX ? bytes.subarray(0, CSS_MAX) : bytes);
  } catch (e) { return ''; }
}
// The sheet as a web page, to style in a browser or another editor. It links
// to your invoice-style.css itself, not a copy: edit that file, reload the
// page, and the invoice in Tiny Time changes too.
async function exportInvoiceHTML({ sheet, base, title, paper }: { sheet: string; base: string; title: string; paper: string }) {
  const css = await invoiceCSSPath();
  if (!(await exists(css))) await tjs.writeFile(css, new TextEncoder().encode(STARTER));
  const to = await app.dialog.saveFile({ types: ['html'], name: fileSafe(title) + '.html' });
  if (!to) return null;
  const esc = (x: string) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const slashes = css.replace(/\\/g, '/');
  const href = 'file://' + (slashes.startsWith('/') ? '' : '/') + encodeURI(slashes).replace(/#/g, '%23').replace(/\?/g, '%3F');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<!-- Tiny Time's own invoice styles. Changes here stay in this file. -->
<style>
@page { size: ${paper === 'letter' ? 'letter' : 'A4'}; margin: 0; }
html { background: #e9e9ec; }
body { margin: 0; padding: 32px 16px; }
.sheet { margin: 0 auto; zoom: 1.3; box-shadow: 0 2px 12px rgba(0,0,0,.18); }
@media print { html { background: #fff; } body { padding: 0; } .sheet { zoom: 1.3333; box-shadow: none; min-height: 0; } }
${base}
</style>
<!-- Your CSS: the invoice-style.css Tiny Time uses. Edit it and reload. -->
<link rel="stylesheet" href="${esc(href)}">
</head>
<body>
${sheet}
</body>
</html>
`;
  await tjs.writeFile(to, new TextEncoder().encode(html));
  return { path: to };
}

// id 0 is the sample invoice; style: true opens the style panel beside it
let invPending: { id: number; style: boolean } | null = null;
function openInvoice(iid: number, { style = false } = {}) {
  if (iid && !db.invoice(iid)) return;
  const msg = { id: iid || 0, style };
  if (invOpen) { push('invoice', msg, 'inv'); try { app.window('inv').show(); } catch (e) {} return; }
  invOpen = true; invPending = msg;
  app.win.open('inv', { page: 'invoice.html', title: 'Invoice', size: style ? '1380x1000' : '900x1000', minSize: '700x500' });
}

// The invoice Preview / Edit opens on: your details, a made-up client, and
// one of everything an invoice can have (two projects, a discount, an
// adjustment, tax, notes, a long address), so your CSS meets them all. long:
// 25 lines, to see it run onto a second page. Where you haven't filled in
// your own details yet, made-up ones stand in, so there's something to style.
const SAMPLE_TAX: Record<string, [string, number]> = { AU: ['AUD', 10], NZ: ['NZD', 15], GB: ['GBP', 20], IN: ['INR', 18], CA: ['CAD', 5], US: ['USD', 0] };
const SAMPLE_CLIENT_ID: Record<string, string> = { AU: '12 345 678 901', NZ: '123-456-789', GB: 'GB 123 4567 89', CA: '123456789 RT0001', US: '12-3456789' };
function sampleDoc({ status = 'draft', long = false }: { status?: InvoiceStatus; long?: boolean } = {}): InvoiceView {
  const b = prefs.business, india = b.country === 'IN';
  const [currency, rate] = SAMPLE_TAX[b.country] || ['USD', 0];
  const tax_pct = b.registered ? rate : 0;
  const t = today(), d = (n: number) => addDays(t, -n);
  const plan: [string, string, number, number][] = long
    ? ['Website', 'Mobile App', 'Brand Refresh', 'Newsletter', 'Support'].flatMap((p, pi) =>
      ['Design', 'Development', 'Copywriting', 'Testing', 'Meetings'].map((k, ki): [string, string, number, number] =>
        [p, k, 1.5 + ((pi * 5 + ki) * 7 % 11) * 1.25, 28 - pi * 5 - ki]))
    : [['Website', 'Design', 14.5, 24], ['Website', 'Development', 22, 17], ['Website', 'Meetings', 3.5, 10], ['Mobile App', 'Design', 6, 8], ['Mobile App', 'Testing', 4.25, 3]];
  const rates: Record<string, number> = { Design: 120, Development: 140, Copywriting: 95, Testing: 90, Meetings: 100 };
  const projects = [...new Set(plan.map((x) => x[0]))];
  const tasks = [...new Set(plan.map((x) => x[1]))];
  const entries = plan.map(([project, task, hrs, ago]) => ({
    project_id: projects.indexOf(project) + 1, task_id: tasks.indexOf(task) + 1, project, task, rate: rates[task], seconds: Math.round(hrs * 3600), date: d(ago),
  })).sort((x, y) => x.date.localeCompare(y.date));
  const discount_pct = 5;
  const worked = entries.reduce((a, e) => a + Math.round((e.seconds / 3600) * e.rate * 100) / 100, 0);
  // less the discount, and 50 off for goodwill: that shows as the adjustment line
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const amount = r2(worked - r2((worked * discount_pct) / 100) - 50);
  const inv = { id: 0, number: 'SAMPLE-0042', date: t, due_date: d(-30), currency, status, paid_on: status === 'paid' ? t : '', tax_pct, amount,
    notes: 'Thanks for the work this month. The app’s testing ran over by a few hours, which is billed at the usual rate.\nQuestions about this invoice? Just reply to the email it came with.' };
  const client = {
    name: 'Example Client Pty Ltd', address: 'Accounts Payable\nLevel 4, 123 Example Street\nSampletown 4000\nAttn: Alex Example',
    tax_id: india ? (b.tax_id || '29').slice(0, 2) + 'AAACE1234F1Z5' : SAMPLE_CLIENT_ID[b.country] || 'EX-123456',
    state: india ? (b.tax_id || '29').slice(0, 2) : '', country: india ? 'IN' : '', sac: india ? '998314' : '', terms_days: 30, discount_pct,
  };
  const you = {
    ...b,
    name: b.name || 'Your Name Here',
    from: b.from || '1 Your Street\nYour Town\nyou@example.com',
    payment: b.payment || 'Bank transfer to Your Name Here\nAccount 12345678\nReference **{number}**',
    footer: b.footer || 'Thank you for your business.',
  };
  return { ...invoiceDoc(inv, client, entries), business: { ...you, paper: paperOf(b) }, css: '', sample: true, today: t };
}
let invOpen = false;

const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-');
async function saveInvoicePDF(iid: number) {
  const inv = db.invoice(iid);
  if (!inv) throw new Error('That invoice no longer exists.');
  const cl = db.client(inv.client_id);
  const to = await app.dialog.saveFile({ types: ['pdf'], name: fileSafe(`Invoice ${inv.number || inv.id} - ${cl ? cl.name : ''}`.trim()) + '.pdf' });
  if (!to) return null;
  await renderPDF(iid, to);
  // saved to send: a draft becomes sent
  if (inv.status === 'draft') { db.setInvoiceStatus(iid, 'sent'); changed(); }
  try { await app.shell.reveal(to); } catch (e) {}
  return { path: to };
}

// A hidden window, exactly one sheet of paper, draws the invoice and writes
// the PDF itself (frontend/invoice/PdfApp.vue), then says so with pdfDone.
let pdfJob: { id: number; path: string; finish: (err: Error | null) => void } | null = null;
function renderPDF(iid: number, path: string) {
  return new Promise<string>((resolve, reject) => {
    if (pdfJob) { reject(new Error('Another PDF is still being saved.')); return; }
    const finish = (err: Error | null) => {
      clearTimeout(timer); pdfJob = null;
      try { app.window('invpdf').close(); } catch (e) {}
      if (err) reject(err); else resolve(path);
    };
    const timer = setTimeout(() => finish(new Error('Saving the PDF took too long.')), 20_000);
    pdfJob = { id: iid, path, finish };
    const p = PAPER[paperOf(prefs.business)];
    app.win.open('invpdf', { page: 'invoice-pdf.html', title: 'Invoice PDF', size: `${p.w}x${p.h}`, show: false });
  });
}

// ── Tiny Tally ───────────────────────────────────────────────────────────────
// Write the invoice as a .tallyinvoice file and open it: Tiny Tally picks it up
// as a new invoice, filled in. Without Tiny Tally, offer to save the file.
async function sendToTally(invoiceId: number): Promise<TallyResult> {
  const inv = db.invoice(invoiceId);
  if (!inv) throw new Error('That invoice no longer exists.');
  const data = handoff(inv, db.client(inv.client_id)!, db.invoiceEntries(invoiceId));
  const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n');
  const name = `Tiny Time invoice ${(inv.number || String(inv.id)).replace(/[\\/:*?"<>|]+/g, '-')}.tallyinvoice`;
  const path = tmpDir + '/' + name;
  await tjs.writeFile(path, bytes);
  try {
    await app.shell.open(path);
    return { opened: true };
  } catch (e) {
    const ok = await app.dialog.confirm('Tiny Tally isn’t installed', {
      detail: 'Tiny Tally opens these invoices as drafts. You can get it from apps.tarwin.art/tiny-tally, or save the invoice file to open later.',
      ok: 'Save Invoice File…', cancel: 'Cancel',
    });
    if (!ok) return { opened: false };
    const to = await app.dialog.saveFile({ types: ['tallyinvoice'], name });
    if (to) await tjs.writeFile(to, bytes);
    return { opened: false, saved: to || null };
  }
}

// ── hooks ────────────────────────────────────────────────────────────────────
export function onTray(tid: string | null) {
  if (tid === null) { onTrayClick(); return; }
  if (tid === 'pop') { togglePopover(); return; }
  if (tid === 'new') { showPopover({ view: 'new' }); return; }
  if (tid === 'app') { openApp(); return; }
  if (tid === 'settings') { openApp('settings'); return; }
  if (tid === 'stop') { db.stopRunning(); changed(); return; }
  if (tid === 'resume') { const l = db.lastEntry(); if (l) { db.startEntry(l.id, today()); changed(); } return; }
  if (tid === 'check-updates') { checkForUpdates(); return; }
  if (tid === 'install-update') { offerUpdate(); return; }
  if (tid === 'quit') { app.quit(); }
}

// ── self-update (tinyjs verifies sha256 + signature, swaps, relaunches) ──────
// tinyjs checks the manifest itself ("update": { "auto": "daily" } in
// tinyjs.json) and calls onUpdateAvailable. A found update shows in the
// menu-bar menu, as a banner in the app window and in Settings, and as a
// notification at most once a day. Nothing installs without being asked.
const upd: UpdateState = { current: '', latest: null, notes: null, checkedAt: 0, checking: false, installing: false, error: '' };
const updState = () => ({ ...upd });

async function foundUpdate(info: { latest: string; current?: string; notes?: string | null }) {
  const fresh = info.latest !== upd.latest;
  Object.assign(upd, { latest: info.latest, notes: info.notes || null, error: '' });
  if (info.current) upd.current = info.current;
  if (fresh) { updateTray(true); push('update', updState()); }
  if (TOUR) return;
  let last = null as { version: string; day: Ymd } | null;
  try { last = (await app.store.get('updateNotified')) as { version: string; day: Ymd } | null; } catch (e) {}
  if (last && last.version === info.latest && last.day === today()) return;
  await save('updateNotified', { version: info.latest, day: today() });
  app.notify(`Tiny Time ${info.latest} is ready`, 'Click to see what’s new and update.', { id: 'update' });
}

// quiet: the launch check, which says nothing unless there's an update
async function runCheck(quiet: boolean) {
  upd.checking = true; upd.error = '';
  push('update', updState());
  try {
    const r = await app.update.check();
    upd.checkedAt = Date.now();
    if (r && r.current) upd.current = r.current;
    if (r && r.available && r.latest) await foundUpdate({ ...r, latest: r.latest });
    else if (upd.latest) { upd.latest = null; upd.notes = null; updateTray(true); }
  } catch (e) {
    upd.error = errText(e);
    if (!quiet) throw e;
  } finally {
    upd.checking = false;
    push('update', updState());
  }
  return updState();
}

async function installUpdate() {
  upd.installing = true; push('update', updState());
  try { await app.update.install(); }   // resolves just before the relaunch
  catch (e) { upd.installing = false; upd.error = errText(e); push('update', updState()); throw e; }
  return true;
}

// the menu-bar way in: a dialog works with no window open
async function offerUpdate() {
  const ok = await app.dialog.confirm(`Tiny Time ${upd.latest} is ready`, {
    detail: (upd.notes ? upd.notes + '\n\n' : '') + `You have ${upd.current || 'an older version'}. Tiny Time restarts to update; a running timer keeps running.`,
    ok: 'Restart and Update', cancel: 'Later' });
  if (!ok) return;
  try { await installUpdate(); } catch (e) { app.notify('Couldn’t install the update', upd.error); }
}

async function checkForUpdates() {
  try {
    await runCheck(false);
    if (upd.latest) await offerUpdate();
    else app.notify('Tiny Time is up to date', (upd.current || '') + ' is the latest version.');
  } catch (e) {
    app.notify('Couldn’t check for updates', upd.error);
  }
}
export function onUpdateAvailable(info: { latest: string; current?: string; notes?: string | null }) { foundUpdate(info); }
export function onNotificationClick(nid: string) { if (nid === 'update') openApp('settings'); }

export function onHotkey(hid: string) {
  if (hid === 'sc_pop') togglePopover();
  else if (hid === 'sc_timer') toggleTimer();
  else if (hid === 'sc_new') showPopover({ view: 'new' });
  else if (hid === 'sc_app') openApp();
}

export function onMenu(mid: string) {
  if (mid === 'settings') openApp('settings');
  else if (mid === 'help') openHelp();
  else if (mid && mid.startsWith('view:')) openApp(mid.slice(5) as View);
  else if (mid === 'new') openApp('new');
}

export function onWindowClosed(wid: string) {
  if (wid === 'pop') { popState = 'closed'; if (popCloseTimer) clearTimeout(popCloseTimer); popCloseTimer = null; modalOpen = false; }
  if (wid === 'inv') invOpen = false;
  if (wid === 'invpdf' && pdfJob) pdfJob.finish(new Error('The PDF window closed before the PDF was saved.'));
  if (wid === 'app') {
    appOpen = false;
    try { app.presence('menubar'); } catch (e) {}
  }
}

// a sleep longer than the idle limit counts as idle too
export function onSystem(kind: string) {
  if (kind === 'wake') checkIdle();
}

// ── boot ─────────────────────────────────────────────────────────────────────
export async function init(a: TinyApp) {
  app = a;
  try { IS_MAC = app.system.os() === 'macos'; } catch (e) {}
  try { const t = (await app.paths()).temp; if (t) tmpDir = t.replace(/[\\/]$/, ''); } catch (e) {}
  if (!TOUR) try {
    const saved = (await app.store.get('prefs')) as (Partial<Prefs> & { business?: Partial<Business> }) | null;
    if (saved && typeof saved === 'object') prefs = { ...prefs, ...saved, shortcuts: { ...(saved.shortcuts || {}) }, harvestName: { first: '', last: '', ...(saved.harvestName || {}) },
      // before 0.5, India was its own switch
      business: { ...BUSINESS, ...(saved.india && !(saved.business || {}).country ? { country: 'IN' } : {}), ...(saved.business || {}) } };
  } catch (e) {}
  if (!TOUR) try {
    const pw = (await app.store.get('popwin')) as { detached?: boolean; rect?: Rect } | null;
    if (pw && pw.detached && pw.rect) { detached = true; detRect = pw.rect; }
  } catch (e) {}
  await db.open(TOUR || (await app.paths()).data);
  prefs.india = prefs.business.country === 'IN';
  db.setIndia(prefs.india);
  for (const sid of SC_IDS) if (prefs.shortcuts[sid]) { try { app.hotkey.register(sid, prefs.shortcuts[sid]); } catch (e) {} }

  app.menu.set([
    { role: 'app', items: [{ id: 'settings', label: 'Settings…', key: ',' }] },
    { title: 'View', items: [
      { id: 'view:time', label: 'Timesheet', key: '1' },
      { id: 'view:reports', label: 'Reports', key: '2' },
      { id: 'view:invoices', label: 'Invoices', key: '7' },
      { id: 'view:clients', label: 'Clients', key: '3' },
      { id: 'view:projects', label: 'Projects', key: '4' },
      { id: 'view:tasks', label: 'Tasks', key: '5' },
      { id: 'view:data', label: 'Import & Export', key: '6' },
      ...(IS_MAC ? [] : [{ separator: true }, { id: 'settings', label: 'Settings', key: ',' }]),
    ] },
    { title: 'Help', items: [{ id: 'help', label: 'Tiny Time Help' }] },
  ]);

  try { upd.current = (await app.info()).version || ''; } catch (e) {}
  // our own quiet check a minute after launch and then daily, on top of
  // tinyjs's, so Settings can say when it last looked
  if (!TOUR) { setTimeout(() => runCheck(true), 60_000); setInterval(() => runCheck(true), 24 * 3600_000); }

  updateTray(true);
  setInterval(() => {
    const run = db.running();
    updateTray();
    if (run && (popState === 'shown' || appOpen)) push('tick', { id: run.id, seconds: run.seconds });
    if (run && ++idleTick >= 15) { idleTick = 0; checkIdle(); }
  }, 1000);

  if (TOUR) { runTour(); return; }
  // first run: say hello so a menu-bar-only app isn't invisible
  if (db.isEmpty()) setTimeout(() => showPopover(), 400);
  // dev convenience: TINYTIME_OPEN=reports tinyjs dev  (or =pop)
  const devOpen = tjs.env.TINYTIME_OPEN;
  if (devOpen) setTimeout(() => (devOpen === 'pop' ? showPopover() : openApp(devOpen as View)), 600);
}

// ── screenshot tour ──────────────────────────────────────────────────────────
// For each shot: set the scene, write shot.json { seq, name, win }, and wait
// for scripts/screenshots.sh to answer with done-<seq> once it has captured
// the window. Then 'finished'.
const errText = (e: unknown) => String((e as Error)?.message || e);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function exists(p: string) { try { await tjs.stat(p); return true; } catch (e) { return false; } }
async function runTour() {
  const enc = new TextEncoder();
  db.seed(today());
  db.tourToday(today());
  // one past invoice, so the Invoices page has history as well as unbilled time
  const acme = db.catalog().clients.find((c) => c.name === 'Acme Corp');
  const ago = (n: number) => addDays(today(), -n);
  const acmeInv = acme ? db.createInvoice({ client_id: acme.id, to: ago(22), number: 'ACME-0041', date: ago(20), status: 'sent' }) : null;
  prefs = { ...prefs, accent: DEFAULT_ACCENT, appearance: 'light', weekStart: 1, business: { ...BUSINESS, country: 'AU', name: 'Sam Rivera Design',
    tax_id: '51 824 753 556', registered: true, from: '12 Example Street\nFitzroy VIC 3065\nsam@example.com',
    payment: 'Example Bank · BSB 062-000 · Account 1234 5678\nPlease use **{number}** as the reference.', footer: 'Thank you for your business!' } };
  updateTray(true);
  let seq = 0;
  const theme = async (appearance: 'light' | 'dark', accent = DEFAULT_ACCENT) => {
    prefs.appearance = appearance; prefs.accent = accent;
    updateTray(true); push('theme', { accent, appearance }); await sleep(400);
  };
  const shot = async (name: string, win: string, title?: string) => {
    await sleep(900);
    seq++;
    await tjs.writeFile(TOUR + '/shot.json', enc.encode(JSON.stringify({ seq, name, win, title })));
    for (let i = 0; i < 300 && !(await exists(TOUR + '/done-' + seq)); i++) await sleep(100);
  };
  const tour = (w: string, step: Events['tour']) => push('tour', step, w);

  await sleep(800);
  await showPopover(); await shot('popover', 'pop');
  await theme('dark'); await shot('popover-dark', 'pop');
  await theme('light');
  tour('pop', { sheet: 'new' }); await shot('popover-entry', 'pop');
  tour('pop', { sheet: null });
  await setDetached(true, { x: 200, y: 140, w: 420, h: 560 });
  try { app.window('pop').setSize(420, 560); app.window('pop').setPosition(200, 140); } catch (e) {}
  await shot('torn-off', 'pop');
  await setDetached(false); detached = false;
  hidePopover();

  openApp('time'); await sleep(1500); await shot('timesheet', 'app');
  tour('app', { timeMode: 'week', weeksBack: 1 }); await shot('week', 'app');
  tour('app', { timeMode: 'day', weeksBack: 0 });
  openApp('reports'); tour('app', { preset: 'last30' }); await shot('reports', 'app');
  await theme('dark'); await shot('reports-dark', 'app');
  await theme('light');
  openApp('clients'); tour('app', { modal: 'client' }); await shot('client', 'app');
  tour('app', { modal: null });
  openApp('projects'); tour('app', { modal: 'project' }); await shot('project', 'app');
  tour('app', { modal: null });
  openApp('tasks'); await shot('tasks', 'app');
  openApp('invoices'); await shot('invoices', 'app');
  tour('app', { modal: 'invoice' }); await shot('invoice', 'app');
  tour('app', { modal: null });
  if (acmeInv) {
    openInvoice(acmeInv); await sleep(1200); await shot('invoice-view', 'inv', 'Invoice ACME-0041 · Acme Corp');
    try { await renderPDF(acmeInv, TOUR + '/invoice.pdf'); } catch (e) { console.log('tour pdf: ' + errText(e)); }
    // each style, for the guide's gallery
    for (const st of ['', ...STYLES] as InvoiceStyle[]) {
      prefs.business.style = st; changed();
      await sleep(600); await shot('style-' + (st || 'classic'), 'inv', 'Invoice ACME-0041 · Acme Corp');
    }
    prefs.business.style = ''; changed();
    // Preview / Edit…: the sample, with the panel beside it
    push('invoice', { id: 0, style: true }, 'inv');
    await sleep(1200); await shot('invoice-styles', 'inv', 'Sample Invoice');
    try { app.window('inv').close(); } catch (e) {}
  }
  openApp('data'); await shot('import-export', 'app');
  await theme('light', '#6250d6');
  openApp('settings'); await shot('settings', 'app');
  await tjs.writeFile(TOUR + '/finished', enc.encode('1'));
}

