// Tiny Time — the printable invoice. Two pages load this:
//   invoice.html      the preview window: toolbar (status, Print…, Save PDF…) over the sheet
//   invoice-pdf.html  a hidden window exactly one sheet in size, which draws the
//                     invoice, writes the PDF and closes (main.js renderPDF)
// The data comes from the backend (invoicedoc.js); the wording per country is
// lib.js COUNTRIES. Your text boxes are plain text with {placeholders},
// **bold** and links, never HTML.

import { $, h, call, money, errMsg, applyTheme, countryOf, fmtDate, IN_STATES } from './lib.js';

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
function rich(text, vars) {
  const filled = String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const out = h('div', { class: 'pre' });
  for (const part of filled.split(/(\*\*[^*\n]+\*\*|https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+)/g)) {
    if (!part) continue;
    if (/^\*\*.+\*\*$/.test(part)) out.append(h('b', null, part.slice(2, -2)));
    else if (/^https?:\/\//.test(part)) out.append(h('a', { href: part }, part));
    else if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(part)) out.append(h('a', { href: 'mailto:' + part }, part));
    else out.append(part);
  }
  return out;
}

// ── the sheet ────────────────────────────────────────────────────────────────
function sheet(d, accent) {
  const b = d.business, inv = d.invoice, cl = d.client, C = countryOf(b.country);
  const us = !!C.usDates;
  const cur = inv.currency;
  const m = (x) => money(x, cur);
  const registered = !!(C.reg && b.registered);
  const india = b.country === 'IN';

  // India: GST by state, or integrated tax across states and on exports
  let taxRows = [], endorse = '', place = '';
  if (india) {
    const home = (b.tax_id || '').slice(0, 2);
    const exportSale = !!cl.country && cl.country !== 'IN';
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

  const vars = { number: inv.number || '', date: fmtDate(inv.date, us), due_date: fmtDate(inv.due_date, us), total: m(d.total),
    client: cl.name, period: inv.period, project: inv.project, business: b.name || '' };
  const title = registered ? C.title : 'Invoice';
  const showSac = india && cl.sac;
  const p = PAPER[b.paper] || PAPER.a4;

  const s = h('div', { class: 'sheet' });
  s.style.setProperty('--pw', p.w + 'px');
  s.style.setProperty('--ph', p.h + 'px');
  s.style.setProperty('--ink-accent', inkOn(accent));
  s.append(...kids(
    h('div', { class: 'hd' },
      h('div', { class: 'from' },
        b.logo ? h('img', { class: 'logo', src: b.logo, alt: '' }) : null,
        b.name ? h('div', { class: 'bname' }, b.name) : null,
        b.from ? rich(b.from, vars) : null,
        b.tax_id ? h('div', null, `${C.idLabel} ${b.tax_id}`) : null),
      h('div', { class: 'meta' },
        h('div', { class: 'title' }, title),
        h('div', { class: 'kv' },
          inv.number ? [h('span', { class: 'k' }, 'Number'), h('span', { class: 'v' }, inv.number)] : null,
          h('span', { class: 'k' }, us ? 'Date' : 'Issued'), h('span', { class: 'v' }, fmtDate(inv.date, us)),
          inv.due_date ? [h('span', { class: 'k' }, 'Due'), h('span', { class: 'v' }, inv.due_date <= inv.date ? 'On receipt' : fmtDate(inv.due_date, us))] : null,
          place ? [h('span', { class: 'k' }, 'Place of supply'), h('span', { class: 'v' }, place)] : null),
        inv.status === 'paid' ? h('div', { class: 'stamp' }, 'PAID') : null)),
    h('div', { class: 'to' },
      h('div', null,
        h('div', { class: 'lab' }, 'Bill to'),
        h('div', { class: 'cname' }, cl.name),
        cl.address ? h('div', { class: 'pre' }, cl.address) : null,
        cl.tax_id ? h('div', null, (india ? 'GSTIN ' : (b.country === 'AU' && /^[\d ]{11,14}$/.test(cl.tax_id) ? 'ABN ' : 'Tax ID ')) + cl.tax_id) : null,
        india && cl.state && !(cl.country && cl.country !== 'IN') ? h('div', null, `State: ${IN_STATES[cl.state] || ''} (${cl.state})`) : null),
      inv.project || inv.period ? h('div', null,
        h('div', { class: 'lab' }, inv.project ? 'Project' : 'Period'),
        inv.project ? h('div', { class: 'cname' }, inv.project) : null,
        inv.period ? h('div', null, inv.period) : null) : null),
    h('table', { class: 'lines' },
      h('thead', null, h('tr', null,
        h('th', null, 'Description'), showSac ? h('th', { class: 'r' }, 'SAC') : null,
        h('th', { class: 'r' }, 'Hours'), h('th', { class: 'r' }, 'Rate'), h('th', { class: 'r' }, 'Amount'))),
      h('tbody', null, d.lines.map((l) => h('tr', null,
        h('td', null, l.description, l.period ? h('div', { class: 'sub' }, l.period) : null),
        showSac ? h('td', { class: 'r' }, l.hours != null ? cl.sac : '') : null,
        h('td', { class: 'r' }, l.hours != null ? l.hours.toFixed(2) : ''),
        h('td', { class: 'r' }, l.rate != null ? m(l.rate) : ''),
        h('td', { class: 'r' }, m(l.amount)))))),
    h('div', { class: 'totals' },
      taxRows.length ? h('div', { class: 'row' }, h('span', null, india ? 'Taxable value' : 'Subtotal'), h('span', null, m(d.net))) : null,
      taxRows.map(([k, v]) => h('div', { class: 'row' }, h('span', null, k), h('span', null, m(v)))),
      h('div', { class: 'row grand' }, h('span', null, `Total ${cur}`), h('span', null, m(d.total))),
      inv.status === 'paid' ? h('div', { class: 'row paid' }, h('span', null, inv.paid_on ? 'Paid ' + fmtDate(inv.paid_on, us) : 'Paid'), h('span', null, m(d.total))) : null),
    endorse ? h('div', { class: 'endorse' }, endorse) : null,
    h('div', { class: 'blocks' },
      inv.notes ? h('div', null, h('div', { class: 'lab' }, 'Notes'), rich(inv.notes, vars)) : null,
      b.payment && inv.status !== 'paid' ? h('div', null, h('div', { class: 'lab' }, 'How to pay'), rich(b.payment, vars)) : null),
    india && registered ? h('div', { class: 'sign' }, h('div', null, 'For ' + (b.name || '')), h('div', { class: 'line' }, 'Authorised signatory')) : null,
    h('div', { class: 'grow' }),
    b.footer ? h('div', { class: 'foot' }, rich(b.footer, vars)) : null));
  return s;
}

function pageSize(b) {
  const p = PAPER[b.paper] || PAPER.a4;
  let st = $('pagesize');
  if (!st) { st = h('style', { id: 'pagesize' }); document.head.append(st); }
  st.textContent = `@page { size: ${p.css}; margin: 0; }`;
}

// ── preview window ───────────────────────────────────────────────────────────
let accent = '#22a676';
async function load() {
  try { doc = await call('invoiceDoc', { id }); }
  catch (x) { $('desk').replaceChildren(h('div', { class: 'note' }, errMsg(x))); $('bar').replaceChildren(); return; }
  const inv = doc.invoice, b = doc.business;
  document.title = 'Invoice ' + (inv.number || '') + ' · ' + doc.client.name;
  try { tiny.win.setTitle(document.title); } catch (e) {}
  pageSize(b);
  const busy = (btn, fn) => async () => { btn.disabled = true; try { await fn(); } catch (x) { tiny.dialog.alert('Something went wrong', { detail: errMsg(x) }); } btn.disabled = false; };
  const status = (st) => call('setInvoiceStatus', { id, status: st, paid_on: st === 'paid' ? doc.today : '' });
  const seg = h('div', { class: 'seg', title: 'Saving a PDF marks a draft as sent' },
    [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']].map(([v, l]) => h('button', { class: inv.status === v ? 'on' : '', onclick: () => status(v) }, l)));
  const pdfBtn = h('button', { class: 'btn primary' }, 'Save PDF…');
  pdfBtn.onclick = busy(pdfBtn, () => call('saveInvoicePDF', { id }));
  const overdue = inv.status !== 'paid' && inv.due_date && inv.due_date < doc.today;
  $('bar').replaceChildren(...kids(
    h('h1', null, 'Invoice ' + (inv.number || '')),
    h('span', { class: 'muted' }, doc.client.name),
    overdue ? h('span', { style: { color: 'var(--danger)', fontWeight: 600 } }, 'Overdue') : null,
    h('span', { class: 'grow' }),
    seg,
    h('button', { class: 'btn', title: 'Your name, address, tax ID, logo and payment details', onclick: () => call('openApp', { view: 'settings' }) }, 'Your Details…'),
    h('button', { class: 'btn', onclick: () => tiny.win.print() }, 'Print…'),
    pdfBtn));
  $('desk').replaceChildren(...kids(
    !b.name ? h('div', { class: 'note' }, h('span', { class: 'grow' }, 'Add your name, address and how to pay you, and they show on every invoice.'),
      h('button', { class: 'btn', onclick: () => call('openApp', { view: 'settings' }) }, 'Open Settings')) : null,
    h('div', { style: { height: b.name ? '0' : '16px' } }),
    sheet(doc, accent)));
}

// ── PDF window: draw, wait for the logo, write the PDF, report back ─────────
async function makePDF() {
  const job = await call('pdfHello');
  if (!job) return;
  try {
    const d = await call('invoiceDoc', { id: job.id });
    pageSize(d.business);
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
  tiny.api.on('invoice', (x) => { id = x.id; load(); });
  tiny.api.on('changed', () => load());
  tiny.api.on('theme', (t) => { if (t.accent) { accent = t.accent; load(); } });
  load();
}
