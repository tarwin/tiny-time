// Tiny Time — the printable invoice. Two pages load this:
//   invoice.html      the preview window: toolbar (status, Print…, Save PDF…) over the sheet
//   invoice-pdf.html  a hidden window exactly one sheet in size, which draws the
//                     invoice, writes the PDF and closes (main.js renderPDF)
// The data comes from the backend (invoicedoc.js); the wording per country is
// lib.js COUNTRIES. Your text boxes are plain text with {placeholders},
// **bold** and links, never HTML. Its look is a style (invoice.css) plus,
// if you've turned it on, your own invoice-style.css; neither changes what's on it.

import { $, h, call, money, errMsg, applyTheme, countryOf, fmtDate, IN_STATES, FILE_MANAGER } from './lib.js';

const MODE = document.body.dataset.mode;
const PAPER = { a4: { w: 595, h: 842, css: 'A4' }, letter: { w: 612, h: 792, css: 'letter' } };
let id = null;
// append and replaceChildren turn null into the text "null"; h() doesn't
const kids = (...k) => k.flat().filter((x) => x != null && x !== false);
let doc = null;

// ── the accent as ink on white paper (pale accents darkened until they read) ──
function inkOn(hex) {
  let c = /^#[0-9a-f]{6}$/i.test(hex || '') ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [34, 166, 118];
  const lum = (x) => { const [r, g, b] = x.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (let i = 0; i < 20 && 1.05 / (lum(c) + 0.05) < 4; i++) c = c.map((v) => v * 0.92);
  return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

// ── your text: {placeholders}, **bold**, and links ───────────────────────────
function rich(text, vars, cls) {
  const filled = String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const out = h('div', { class: cls ? 'pre ' + cls : 'pre' });
  for (const part of filled.split(/(\*\*[^*\n]+\*\*|https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+)/g)) {
    if (!part) continue;
    if (/^\*\*.+\*\*$/.test(part)) out.append(h('b', null, part.slice(2, -2)));
    else if (/^https?:\/\//.test(part)) out.append(h('a', { href: part }, part));
    else if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(part)) out.append(h('a', { href: 'mailto:' + part }, part));
    else out.append(part);
  }
  return out;
}

// ── what goes on it ──────────────────────────────────────────────────────────
// Every decision the law or the country makes is taken here: the title, the
// tax rows, India's place of supply and endorsement, which IDs show. sheet()
// only lays this out, and a style (built in or your own CSS) only restyles
// sheet()'s DOM, so no style can lose a required detail by accident.
function model(d) {
  const b = d.business, inv = d.invoice, cl = d.client, C = countryOf(b.country);
  const us = !!C.usDates;
  const m = (x) => money(x, inv.currency);
  const registered = !!(C.reg && b.registered);
  const india = b.country === 'IN';
  const exportSale = india && !!cl.country && cl.country !== 'IN';

  // India: GST by state, or integrated tax across states and on exports
  let taxRows = [], endorse = '', place = '';
  if (india) {
    const home = (b.tax_id || '').slice(0, 2);
    place = exportSale ? 'Outside India (export)' : cl.state ? `${IN_STATES[cl.state] || 'State'} (${cl.state})` : '';
    if (inv.tax_pct > 0 && !exportSale && cl.state && cl.state === home) {
      const half = Math.round(d.tax * 50) / 100;
      taxRows = [[`CGST @ ${inv.tax_pct / 2}%`, half], [`SGST @ ${inv.tax_pct / 2}%`, Math.round((d.tax - half) * 100) / 100]];
    } else if (inv.tax_pct > 0) taxRows = [[`IGST @ ${inv.tax_pct}%`, d.tax]];
    else if (registered) taxRows = [[exportSale ? 'IGST @ 0%' : 'GST @ 0%', 0]];
    if (exportSale) endorse = inv.tax_pct > 0 ? 'SUPPLY MEANT FOR EXPORT ON PAYMENT OF INTEGRATED TAX'
      : 'SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING WITHOUT PAYMENT OF INTEGRATED TAX';
  } else if (inv.tax_pct > 0) taxRows = [[`${C.tax} ${inv.tax_pct}%`, d.tax]];
  else if (registered) taxRows = [[C.zero, 0]];

  const paid = inv.status === 'paid';
  return {
    b, inv, cl, m, us, paid, taxRows, endorse, place,
    country: b.country || '',
    title: registered ? C.title : 'Invoice',
    idLine: b.tax_id ? `${C.idLabel} ${b.tax_id}` : '',
    clientId: cl.tax_id ? (india ? 'GSTIN ' : (b.country === 'AU' && /^[\d ]{11,14}$/.test(cl.tax_id) ? 'ABN ' : 'Tax ID ')) + cl.tax_id : '',
    clientState: india && cl.state && !exportSale ? `State: ${IN_STATES[cl.state] || ''} (${cl.state})` : '',
    sac: india && cl.sac ? cl.sac : '',
    netLabel: taxRows.length ? (india ? 'Taxable value' : 'Subtotal') : '',
    due: inv.due_date ? (inv.due_date <= inv.date ? 'On receipt' : fmtDate(inv.due_date, us)) : '',
    showPayment: !!b.payment && !paid,
    signatory: india && registered,
    vars: { number: inv.number || '', date: fmtDate(inv.date, us), due_date: fmtDate(inv.due_date, us), total: m(d.total),
      client: cl.name, period: inv.period, project: inv.project, business: b.name || '' },
    paper: PAPER[b.paper] || PAPER.a4,
  };
}

// ── the sheet ────────────────────────────────────────────────────────────────
// Its class names are a promise to anyone's own CSS (the guide lists them, as
// does the starter invoice-style.css): rename one and someone's invoice breaks.
const STYLES = ['classic', 'minimal', 'bold', 'elegant', 'compact'];
function sheet(d, accent) {
  const v = model(d), { b, inv, cl, m, us, vars } = v;
  const style = STYLES.includes(b.style) ? b.style : 'classic';
  const s = h('div', { class: 'sheet style-' + style, 'data-country': v.country || 'other', 'data-status': inv.status || 'draft' });
  s.style.setProperty('--pw', v.paper.w + 'px');
  s.style.setProperty('--ph', v.paper.h + 'px');
  s.style.setProperty('--ink-accent', inkOn(accent));
  const col = (cls, txt) => h('th', { class: 'r ' + cls }, txt);
  s.append(...kids(
    h('div', { class: 'hd' },
      h('div', { class: 'from' },
        b.logo ? h('img', { class: 'logo', src: b.logo, alt: '' }) : null,
        b.name ? h('div', { class: 'bname' }, b.name) : null,
        b.from ? rich(b.from, vars, 'address') : null,
        v.idLine ? h('div', { class: 'taxid' }, v.idLine) : null),
      h('div', { class: 'meta' },
        h('div', { class: 'title' }, v.title),
        h('div', { class: 'kv' },
          inv.number ? [h('span', { class: 'k' }, 'Number'), h('span', { class: 'v number' }, inv.number)] : null,
          h('span', { class: 'k' }, us ? 'Date' : 'Issued'), h('span', { class: 'v date' }, fmtDate(inv.date, us)),
          v.due ? [h('span', { class: 'k' }, 'Due'), h('span', { class: 'v due' }, v.due)] : null,
          v.place ? [h('span', { class: 'k' }, 'Place of supply'), h('span', { class: 'v place' }, v.place)] : null),
        v.paid ? h('div', { class: 'stamp' }, 'PAID') : null)),
    h('div', { class: 'to' },
      h('div', { class: 'billto' },
        h('div', { class: 'lab' }, 'Bill to'),
        h('div', { class: 'cname' }, cl.name),
        cl.address ? h('div', { class: 'pre address' }, cl.address) : null,
        v.clientId ? h('div', { class: 'taxid' }, v.clientId) : null,
        v.clientState ? h('div', { class: 'state' }, v.clientState) : null),
      inv.project || inv.period ? h('div', { class: 'job' },
        h('div', { class: 'lab' }, inv.project ? 'Project' : 'Period'),
        inv.project ? h('div', { class: 'cname' }, inv.project) : null,
        inv.period ? h('div', { class: 'period' }, inv.period) : null) : null),
    h('table', { class: 'lines' },
      h('thead', null, h('tr', null,
        h('th', { class: 'desc' }, 'Description'), v.sac ? col('sac', 'SAC') : null,
        col('hours', 'Hours'), col('rate', 'Rate'), col('amount', 'Amount'))),
      h('tbody', null, d.lines.map((l) => h('tr', { class: l.hours != null ? 'time' : 'other' },
        h('td', { class: 'desc' }, l.description, l.period ? h('div', { class: 'sub' }, l.period) : null),
        v.sac ? h('td', { class: 'r sac' }, l.hours != null ? v.sac : '') : null,
        h('td', { class: 'r hours' }, l.hours != null ? l.hours.toFixed(2) : ''),
        h('td', { class: 'r rate' }, l.rate != null ? m(l.rate) : ''),
        h('td', { class: 'r amount' }, m(l.amount)))))),
    h('div', { class: 'totals' },
      v.netLabel ? h('div', { class: 'row subtotal' }, h('span', null, v.netLabel), h('span', null, m(d.net))) : null,
      v.taxRows.map(([k, x]) => h('div', { class: 'row tax' }, h('span', null, k), h('span', null, m(x)))),
      h('div', { class: 'row grand' }, h('span', null, `Total ${inv.currency}`), h('span', null, m(d.total))),
      v.paid ? h('div', { class: 'row paid' }, h('span', null, inv.paid_on ? 'Paid ' + fmtDate(inv.paid_on, us) : 'Paid'), h('span', null, m(d.total))) : null),
    v.endorse ? h('div', { class: 'endorse' }, v.endorse) : null,
    h('div', { class: 'blocks' },
      inv.notes ? h('div', { class: 'notes' }, h('div', { class: 'lab' }, 'Notes'), rich(inv.notes, vars)) : null,
      v.showPayment ? h('div', { class: 'payment' }, h('div', { class: 'lab' }, 'How to pay'), rich(b.payment, vars)) : null),
    v.signatory ? h('div', { class: 'sign' }, h('div', null, 'For ' + (b.name || '')), h('div', { class: 'line' }, 'Authorised signatory')) : null,
    h('div', { class: 'grow' }),
    b.footer ? h('div', { class: 'foot' }, rich(b.footer, vars)) : null));
  return s;
}

// your own CSS (Settings › Your own CSS), after invoice.css so it wins
function customCSS(css) {
  let st = $('custom-css');
  if (!st) { st = h('style', { id: 'custom-css' }); document.head.append(st); }
  st.textContent = css || '';
}

function pageSize(b) {
  const p = PAPER[b.paper] || PAPER.a4;
  let st = $('pagesize');
  if (!st) { st = h('style', { id: 'pagesize' }); document.head.append(st); }
  st.textContent = `@page { size: ${p.css}; margin: 0; }`;
}

// ── preview window ───────────────────────────────────────────────────────────
let accent = '#22a676';
let styling = false;      // the style panel is open beside the invoice
async function load() {
  try { doc = await call('invoiceDoc', { id }); }
  catch (x) { $('desk').replaceChildren(h('div', { class: 'note' }, errMsg(x))); $('bar').replaceChildren(); return; }
  const inv = doc.invoice, b = doc.business;
  document.title = doc.sample ? 'Invoice Styles' : 'Invoice ' + (inv.number || '') + ' · ' + doc.client.name;
  try { tiny.win.setTitle(document.title); } catch (e) {}
  pageSize(b);
  // with the panel open, the editor is what's showing, saved or not
  customCSS(styling && studio ? (b.custom_css ? studio.editor.value : '') : doc.css);
  const busy = (btn, fn) => async () => { btn.disabled = true; try { await fn(); } catch (x) { tiny.dialog.alert('Something went wrong', { detail: errMsg(x) }); } btn.disabled = false; };
  const status = (st) => call('setInvoiceStatus', { id, status: st, paid_on: st === 'paid' ? doc.today : '' });
  const seg = h('div', { class: 'seg', title: 'Saving a PDF marks a draft as sent' },
    [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']].map(([v, l]) => h('button', { class: inv.status === v ? 'on' : '', onclick: () => status(v) }, l)));
  const pdfBtn = h('button', { class: 'btn primary' }, 'Save PDF…');
  pdfBtn.onclick = busy(pdfBtn, () => call('saveInvoicePDF', { id }));
  const overdue = !doc.sample && inv.status !== 'paid' && inv.due_date && inv.due_date < doc.today;
  $('bar').replaceChildren(...kids(
    h('h1', null, doc.sample ? 'Invoice Styles' : 'Invoice ' + (inv.number || '')),
    h('span', { class: 'muted' }, doc.sample ? 'on a sample invoice, until you make one' : doc.client.name),
    overdue ? h('span', { style: { color: 'var(--danger)', fontWeight: 600 } }, 'Overdue') : null,
    h('span', { class: 'grow' }),
    doc.sample ? null : seg,
    h('button', { class: 'btn' + (styling ? ' on' : ''), title: 'Choose a style, and write your own CSS', onclick: () => setStyling(!styling) }, 'Style'),
    h('button', { class: 'btn', title: 'Your name, address, tax ID, logo and payment details', onclick: () => call('openApp', { view: 'settings' }) }, 'Your Details…'),
    doc.sample ? null : h('button', { class: 'btn', onclick: () => tiny.win.print() }, 'Print…'),
    doc.sample ? null : pdfBtn));
  $('desk').replaceChildren(...kids(
    !b.name ? h('div', { class: 'note' }, h('span', { class: 'grow' }, 'Add your name, address and how to pay you, and they show on every invoice.'),
      h('button', { class: 'btn', onclick: () => call('openApp', { view: 'settings' }) }, 'Open Settings')) : null,
    h('div', { style: { height: b.name ? '0' : '16px' } }),
    sheet(doc, accent)));
  if (styling && studio) studio.paint();
}

// ── the style panel: a live thumbnail of each style, and your own CSS ───────
// Thumbnails are this invoice drawn small in each style; your CSS applies to
// them too, since it's on the whole page. Typing restyles everything at once
// and saves invoice-style.css a moment later.
const STYLE_NAMES = { classic: 'Classic', minimal: 'Minimal', bold: 'Bold', elegant: 'Elegant', compact: 'Compact' };
let studio = null;
async function setStyling(on) {
  styling = on;
  document.body.classList.toggle('styling', on);
  if (on && !doc) await load();
  if (on && !studio && doc) studio = await makeStudio();
  $('panel').hidden = !on;
  if (on && window.innerWidth < 1300) { try { await tiny.win.setSize(1380, Math.max(window.innerHeight, 900)); } catch (e) {} }
  load();
}

async function makeStudio() {
  const got = await call('getInvoiceCSS');
  let timer = null, saving = false;
  const state = h('span', { class: 'muted' }, got.starter ? 'Not saved yet' : 'Saved');
  const editor = h('textarea', { class: 'css', spellcheck: false, autocapitalize: 'off', autocomplete: 'off' });
  editor.value = got.css;
  const save = async () => {
    clearTimeout(timer); timer = null; saving = true;
    try { await call('saveInvoiceCSS', { css: editor.value }); state.textContent = 'Saved'; state.className = 'muted'; }
    catch (x) { state.textContent = errMsg(x); state.className = 'err'; }
    saving = false;
  };
  const setB = (patch) => { Object.assign(doc.business, patch); return call('setPrefs', { business: patch }); };
  editor.addEventListener('input', () => {
    // writing CSS means you want it used
    if (!doc.business.custom_css) { setB({ custom_css: true }); use.checked = true; }
    customCSS(editor.value);
    state.textContent = 'Editing…'; state.className = 'muted';
    clearTimeout(timer); timer = setTimeout(save, 600);
  });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); }
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
  });
  const use = h('input', { type: 'checkbox', checked: !!doc.business.custom_css,
    onchange: (e) => { setB({ custom_css: e.target.checked }); customCSS(e.target.checked ? editor.value : ''); } });
  const thumbs = h('div', { class: 'thumbs' });
  const panel = $('panel');
  panel.replaceChildren(
    h('div', { class: 'ph' }, h('h2', null, 'Style'), h('button', { class: 'btn ghost x', title: 'Close', onclick: () => setStyling(false) }, '×')),
    h('div', { class: 'hint' }, 'For every invoice, old ones included.'),
    thumbs,
    h('div', { class: 'ph' }, h('h2', null, 'Your CSS'), h('span', { class: 'grow' }), state),
    h('label', { class: 'check' }, use, 'Add it on top of the style'),
    editor,
    h('div', { class: 'tools' },
      h('button', { class: 'btn', title: 'Open invoice-style.css in your text editor', onclick: async () => { await save(); call('editInvoiceCSS'); } }, 'Open in Editor…'),
      h('button', { class: 'btn ghost', onclick: () => call('revealInvoiceCSS') }, 'Show in ' + FILE_MANAGER),
      h('span', { class: 'grow' }),
      h('button', { class: 'lnk', onclick: () => call('openHelp', { page: 'invoices#your-own-css' }) }, 'Help')),
    h('div', { class: 'hint' }, 'The comment at the top lists what you can style. 1px is 1pt on paper; var(--ink-accent) is your accent.'));
  return {
    editor,
    paint() {
      const cur = STYLES.includes(doc.business.style) ? doc.business.style : 'classic';
      const p = PAPER[doc.business.paper] || PAPER.a4, k = 0.18;
      thumbs.replaceChildren(...STYLES.map((st) => {
        const mini = h('div', { class: 'mini' }, sheet({ ...doc, business: { ...doc.business, style: st } }, accent));
        Object.assign(mini.style, { width: p.w * k + 'px', height: p.h * k + 'px' });
        mini.style.setProperty('--thumb', k);
        return h('button', { class: 'thumb' + (st === cur ? ' on' : ''), onclick: () => { setB({ style: st === 'classic' ? '' : st }); load(); } },
          mini, h('span', null, STYLE_NAMES[st]));
      }));
    },
    // back from another app: take up any change made to the file there
    async refresh() {
      if (timer || saving) return;
      const g = await call('getInvoiceCSS');
      if (!g.starter && g.css !== editor.value) { editor.value = g.css; state.textContent = 'Saved'; }
    },
  };
}

// ── PDF window: draw, wait for the logo, write the PDF, report back ─────────
async function makePDF() {
  const job = await call('pdfHello');
  if (!job) return;
  try {
    const d = await call('invoiceDoc', { id: job.id });
    pageSize(d.business);
    customCSS(d.css);
    $('desk').replaceChildren(sheet(d, job.accent));
    await Promise.all([...document.images].map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    // a hidden window gets no animation frames: give layout a moment instead
    await new Promise((r) => setTimeout(r, 300));
    await tiny.win.printToPDF(job.path);
    await call('pdfDone', {});
  } catch (x) {
    await call('pdfDone', { error: errMsg(x) });
  }
}

if (MODE === 'pdf') makePDF();
else {
  const hello = await call('invHello');
  id = hello.id; accent = hello.accent || accent;
  applyTheme({ accent: hello.accent, appearance: hello.appearance });
  tiny.api.on('invoice', (x) => { id = x.id; if (x.style && !styling) setStyling(true); else load(); });
  tiny.api.on('changed', () => load());
  tiny.api.on('theme', (t) => { if (t.accent) { accent = t.accent; load(); } });
  // back from editing invoice-style.css in another app: show the change
  window.addEventListener('focus', async () => {
    if (styling && studio) { await studio.refresh(); load(); } else if (doc && doc.business.custom_css) load();
  });
  if (hello.style) setStyling(true); else load();
}
