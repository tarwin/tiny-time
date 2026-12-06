// The printable invoice, in two steps:
//
//   invoiceDoc()   the backend: an invoice row, its client and its entries →
//                  lines that always add up to what the invoice billed
//   invoiceModel() the page: every decision the law or the country makes —
//                  the title, the tax rows, India's place of supply and export
//                  endorsement, which IDs show. The sheet only lays this out,
//                  and a style (built in or your own CSS) only restyles the
//                  sheet, so no style can lose a required detail by accident.

import { countryOf, IN_STATES, PAPER } from './countries.ts';
import { fmtDate, period } from './dates.ts';
import type { Client, DocLine, Entry, Invoice, InvoiceDoc, InvoiceView } from './types.ts';

const round2 = (x: number) => Math.round(x * 100) / 100;
/** tax on an amount, to the cent */
export const taxOn = (amount: number, taxPct: number) => Math.round(amount * (taxPct || 0)) / 100;

type DocEntry = Pick<Entry, 'project_id' | 'task_id' | 'project' | 'task' | 'rate' | 'seconds' | 'date'>;
type DocInvoice = Pick<Invoice, 'id' | 'number' | 'date' | 'due_date' | 'notes' | 'currency' | 'status' | 'paid_on' | 'tax_pct' | 'amount'>;
type DocClient = Pick<Client, 'name' | 'address' | 'tax_id' | 'state' | 'country' | 'sac' | 'terms_days' | 'discount_pct'>;

/** Lines are one per project and task, and always add up to the amount on the
 *  invoice: a cent of rounding goes on the last line, and a typed amount (or a
 *  rate changed since) shows as an adjustment line. entries: sorted by date. */
export function invoiceDoc(inv: DocInvoice, client: DocClient, entries: DocEntry[]): InvoiceDoc {
  const groups = new Map<string, { project: string; task: string; rate: number; seconds: number; from: string; to: string }>();
  for (const e of entries) {
    const k = e.project_id + ':' + e.task_id;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { project: e.project, task: e.task, rate: e.rate, seconds: 0, from: e.date, to: e.date }));
    g.seconds += e.seconds;
    if (e.date < g.from) g.from = e.date;
    if (e.date > g.to) g.to = e.date;
  }
  // one project: its name goes in the heading, so the lines just name the task
  const oneProject = new Set(entries.map((e) => e.project_id)).size === 1;
  const lines: DocLine[] = [...groups.values()]
    .sort((a, b) => a.project.localeCompare(b.project) || a.task.localeCompare(b.task))
    .map((g) => ({
      description: oneProject ? g.task : `${g.project}: ${g.task}`,
      period: period(g.from, g.to),
      hours: round2(g.seconds / 3600),
      rate: g.rate,
      amount: round2((g.seconds / 3600) * g.rate),
    }));
  const worked = round2(lines.reduce((a, l) => a + l.amount, 0));
  if (client.discount_pct > 0 && worked) {
    lines.push({ description: `Discount (${client.discount_pct}%)`, amount: -round2((worked * client.discount_pct) / 100) });
  }
  const diff = round2(inv.amount - lines.reduce((a, l) => a + l.amount, 0));
  const timeLines = lines.filter((l) => l.hours != null);
  if (Math.abs(diff) >= 0.01) {
    // a few cents is rounding; anything more is a typed amount or a changed rate
    const last = timeLines[timeLines.length - 1];
    if (Math.abs(diff) < 0.05 && last) last.amount = round2(last.amount + diff);
    else lines.push({ description: 'Adjustment', amount: diff });
  }
  const tax = taxOn(inv.amount, inv.tax_pct);
  return {
    invoice: {
      id: inv.id, number: inv.number, date: inv.date, due_date: inv.due_date, notes: inv.notes, currency: inv.currency,
      status: inv.status, paid_on: inv.paid_on, tax_pct: inv.tax_pct,
      project: oneProject && entries.length ? entries[0].project : '',
      period: entries.length ? period(entries[0].date, entries[entries.length - 1].date) : '',
      hours: round2(entries.reduce((a, e) => a + e.seconds, 0) / 3600),
    },
    client: {
      name: client.name, address: client.address, tax_id: client.tax_id, state: client.state, country: client.country, sac: client.sac,
      terms_days: client.terms_days,
    },
    lines,
    net: inv.amount, tax, total: round2(inv.amount + tax),
  };
}

// ── what goes on the sheet ───────────────────────────────────────────────────
export const INDIA_EXPORT_PAID = 'SUPPLY MEANT FOR EXPORT ON PAYMENT OF INTEGRATED TAX';
export const INDIA_EXPORT_LUT = 'SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING WITHOUT PAYMENT OF INTEGRATED TAX';

export interface InvoiceModel {
  country: string;
  us: boolean;
  paid: boolean;
  title: string;
  /** your tax ID, labelled: "ABN 51 824 753 556" */
  idLine: string;
  /** the client's tax ID, labelled */
  clientId: string;
  /** India, within the country: the client's state */
  clientState: string;
  /** India: the SAC code column */
  sac: string;
  /** [label, amount] */
  taxRows: [string, number][];
  /** '' when there's no tax line: then the total stands alone */
  netLabel: string;
  /** India: the export endorsement */
  endorse: string;
  /** India: the place of supply */
  place: string;
  issuedLabel: string;
  /** "On receipt", or the due date */
  due: string;
  showPayment: boolean;
  /** India, registered: "For <you> / Authorised signatory" */
  signatory: boolean;
  /** what {placeholders} in your text fill in with */
  vars: Record<string, string>;
  paper: { w: number; h: number; css: string };
}

/** money: formats an amount in the invoice's currency (the page has Intl, the backend doesn't) */
export function invoiceModel(d: InvoiceView, money: (x: number) => string): InvoiceModel {
  const b = d.business, inv = d.invoice, cl = d.client, C = countryOf(b.country);
  const us = !!C.usDates;
  const registered = !!(C.reg && b.registered);
  const india = b.country === 'IN';
  const exportSale = india && !!cl.country && cl.country !== 'IN';

  // India: GST by state (CGST + SGST), or integrated tax across states and on exports
  let taxRows: [string, number][] = [], endorse = '', place = '';
  if (india) {
    const home = (b.tax_id || '').slice(0, 2);
    place = exportSale ? 'Outside India (export)' : cl.state ? `${IN_STATES[cl.state] || 'State'} (${cl.state})` : '';
    if (inv.tax_pct > 0 && !exportSale && cl.state && cl.state === home) {
      const half = Math.round(d.tax * 50) / 100;
      taxRows = [[`CGST @ ${inv.tax_pct / 2}%`, half], [`SGST @ ${inv.tax_pct / 2}%`, round2(d.tax - half)]];
    } else if (inv.tax_pct > 0) taxRows = [[`IGST @ ${inv.tax_pct}%`, d.tax]];
    else if (registered) taxRows = [[exportSale ? 'IGST @ 0%' : 'GST @ 0%', 0]];
    if (exportSale) endorse = inv.tax_pct > 0 ? INDIA_EXPORT_PAID : INDIA_EXPORT_LUT;
  } else if (inv.tax_pct > 0) taxRows = [[`${C.tax} ${inv.tax_pct}%`, d.tax]];
  else if (registered && C.zero) taxRows = [[C.zero, 0]];

  const paid = inv.status === 'paid';
  return {
    country: b.country || '',
    us, paid, taxRows, endorse, place,
    title: registered ? C.title : 'Invoice',
    idLine: b.tax_id ? `${C.idLabel} ${b.tax_id}` : '',
    clientId: cl.tax_id ? (india ? 'GSTIN ' : b.country === 'AU' && /^[\d ]{11,14}$/.test(cl.tax_id) ? 'ABN ' : 'Tax ID ') + cl.tax_id : '',
    clientState: india && cl.state && !exportSale ? `State: ${IN_STATES[cl.state] || ''} (${cl.state})` : '',
    sac: india && cl.sac ? cl.sac : '',
    netLabel: taxRows.length ? (india ? 'Taxable value' : 'Subtotal') : '',
    issuedLabel: us ? 'Date' : 'Issued',
    due: inv.due_date ? (inv.due_date <= inv.date ? 'On receipt' : fmtDate(inv.due_date, us)) : '',
    showPayment: !!b.payment && !paid,
    signatory: india && registered,
    vars: {
      number: inv.number || '', date: fmtDate(inv.date, us), due_date: fmtDate(inv.due_date, us), total: money(d.total),
      client: cl.name, period: inv.period, project: inv.project, business: b.name || '',
    },
    paper: PAPER[b.paper] || PAPER.a4,
  };
}

/** your text: {placeholders} filled in, then split into plain text, **bold**,
 *  web links and email addresses — never HTML */
export type RichPart = { t: 'text' | 'bold'; s: string } | { t: 'link'; s: string; href: string };
export function richParts(text: string, vars: Record<string, string>): RichPart[] {
  const filled = String(text || '').replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
  const out: RichPart[] = [];
  for (const part of filled.split(/(\*\*[^*\n]+\*\*|https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+)/g)) {
    if (!part) continue;
    if (/^\*\*.+\*\*$/.test(part)) out.push({ t: 'bold', s: part.slice(2, -2) });
    else if (/^https?:\/\//.test(part)) out.push({ t: 'link', s: part, href: part });
    else if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(part)) out.push({ t: 'link', s: part, href: 'mailto:' + part });
    else out.push({ t: 'text', s: part });
  }
  return out;
}

/** the accent as ink on white paper: pale accents darkened until they read */
export function inkOn(hex: string) {
  let c = /^#[0-9a-f]{6}$/i.test(hex || '') ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [34, 166, 118];
  const lum = (x: number[]) => {
    const [r, g, b] = x.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (let i = 0; i < 20 && 1.05 / (lum(c) + 0.05) < 4; i++) c = c.map((v) => v * 0.92);
  return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

export const STYLES = ['classic', 'minimal', 'bold', 'elegant', 'compact'] as const;
export type StyleName = (typeof STYLES)[number];
export const STYLE_NAMES: Record<StyleName, string> = { classic: 'Classic', minimal: 'Minimal', bold: 'Bold', elegant: 'Elegant', compact: 'Compact' };
