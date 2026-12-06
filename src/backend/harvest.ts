import type { CsvInvoice, Entry, Ymd } from '../shared/types.ts';

// Tiny Time — Harvest CSV in and out. Pure functions, no database: main.js
// reads/writes the files, db.js does the inserts.
//
// The format is Harvest's "Detailed time" report export (Reports → Detailed
// time → Export → CSV). We read it and write the same columns back, so a file
// we export can be imported again here, or kept alongside your Harvest ones.

export const HARVEST_COLUMNS = ['Date', 'Client', 'Project', 'Project Code', 'Task', 'Notes', 'Hours', 'Billable?',
  'Invoiced?', 'Approved?', 'First Name', 'Last Name', 'Employee Id', 'Roles', 'Teams', 'Employee?', 'Billable Rate',
  'Billable Amount', 'Cost Rate', 'Cost Amount', 'Currency', 'External Reference URL'];

// Harvest writes the currency as "United States Dollar - USD"
const CURRENCY_NAMES: Record<string, string> = {
  USD: 'United States Dollar', EUR: 'Euro', GBP: 'British Pound', AUD: 'Australian Dollar', CAD: 'Canadian Dollar',
  NZD: 'New Zealand Dollar', JPY: 'Japanese Yen', CHF: 'Swiss Franc', SEK: 'Swedish Krona', NOK: 'Norwegian Krone',
  DKK: 'Danish Krone', SGD: 'Singapore Dollar', HKD: 'Hong Kong Dollar', INR: 'Indian Rupee', ZAR: 'South African Rand',
  BRL: 'Brazilian Real', MXN: 'Mexican Peso', PLN: 'Polish Zloty', CZK: 'Czech Koruna', IDR: 'Indonesian Rupiah',
};

// RFC 4180: quoted fields, "" escapes, newlines inside quotes, CRLF or LF
export function parseCSV(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false, i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === '') { quoted = true; i++; continue; }
    if (ch === ',') { row.push(field); field = ''; i++; continue; }
    if (ch === '\r' || ch === '\n') {
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += ch; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// "1,250.0" (Harvest's thousands separator) or "1,5" (a decimal comma) → number
function toNum(v: unknown) {
  const s = String(v || '').trim();
  if (!s) return NaN;
  return Number(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'));
}

// "1.5", "1,5", "1:30" → seconds
function hoursToSeconds(v: unknown) {
  const s = String(v || '').trim();
  const hm = s.match(/^(\d+):(\d{1,2})$/);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2]) * 60;
  const n = toNum(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 3600) : null;
}

// "United States Dollar - USD" → "USD"
function currencyCode(v: unknown) {
  const m = String(v || '').trim().match(/([A-Za-z]{3})\s*$/);
  return m ? m[1].toUpperCase() : '';
}

// Harvest dates are YYYY-MM-DD in the detailed export; allow a trailing time
function isoDate(v: unknown): Ymd | null {
  const m = String(v || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// → { rows: [{ date, client, project, task, notes, seconds, rate, currency }], skipped, name }
/** a row of Harvest's export, as db.importRows takes it */
export interface HarvestRow { date: Ymd; client: string; project: string; task: string; notes: string; seconds: number;
  rate: number | null; currency: string; invoiced: boolean }

export function parseHarvest(text: string): { rows: HarvestRow[]; skipped: number; name: { first: string; last: string } | null } {
  const table = parseCSV(text);
  if (!table.length) throw new Error('That file is empty.');
  const head = table[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => { for (const nm of names) { const i = head.indexOf(nm); if (i >= 0) return i; } return -1; };
  const C: Record<string, number> = {
    date: col('date', 'spent date'), client: col('client'), project: col('project'), task: col('task'),
    notes: col('notes'), hours: col('hours'), rate: col('billable rate'), currency: col('currency'),
    first: col('first name'), last: col('last name'), invoiced: col('invoiced?', 'invoiced'),
  };
  const missing = ['date', 'client', 'project', 'task', 'hours'].filter((k) => C[k] < 0);
  if (missing.length) throw new Error(`This doesn’t look like a Harvest time export: no ${missing.map((k) => k[0].toUpperCase() + k.slice(1)).join(', ')} column.`);

  const rows: HarvestRow[] = [];
  let skipped = 0;
  const names = new Map<string, number>();
  for (let r = 1; r < table.length; r++) {
    const t = table[r];
    const get = (i: number) => (i >= 0 && i < t.length ? t[i].trim() : '');
    const date = isoDate(get(C.date));
    const seconds = hoursToSeconds(get(C.hours));
    const client = get(C.client), project = get(C.project), task = get(C.task);
    if (!date || seconds == null || !client || !project || !task) { skipped++; continue; }
    const rate = toNum(get(C.rate));
    rows.push({ date, client, project, task, notes: get(C.notes), seconds,
      rate: Number.isFinite(rate) && rate >= 0 ? rate : null, currency: currencyCode(get(C.currency)),
      invoiced: /^(yes|true|1)$/i.test(get(C.invoiced)) });
    const nm = [get(C.first), get(C.last)].join('\t');
    if (nm.trim()) names.set(nm, (names.get(nm) || 0) + 1);
  }
  // the person most rows belong to, so exports can be signed the same way
  let name: { first: string; last: string } | null = null;
  if (names.size) {
    const [first, last] = [...names.entries()].sort((a, b) => b[1] - a[1])[0][0].split('\t');
    name = { first, last };
  }
  return { rows, skipped, name };
}

const cell = (v: unknown) => { const s = String(v == null ? '' : v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
// Harvest prints numbers like 250.0, 0.5, 617.5 and 1,250.0
const hnum = (x: number) => {
  const r = Math.round(x * 100) / 100;
  const [i, f] = (Number.isInteger(r) ? r.toFixed(1) : String(r)).split('.');
  return i.replace(/\B(?=(\d{3})+$)/g, ',') + '.' + f;
};

// entries (db.exportRows shape) → Harvest detailed-time CSV text
export function toHarvestCSV(rows: Entry[], name: { first?: string; last?: string } = {}) {
  const lines = [HARVEST_COLUMNS.join(',')];
  for (const r of rows) {
    const hours = Math.round((r.seconds / 3600) * 100) / 100;
    const cur = String(r.currency || 'USD').toUpperCase();
    const amount = hours * (r.rate || 0);
    lines.push([
      r.date, r.client, r.project, '', r.task, r.notes, hnum(hours), r.rate > 0 ? 'Yes' : 'No',
      r.invoice_id ? 'Yes' : 'No', 'No', name.first || '', name.last || '', '', '', '', 'Yes', hnum(r.rate || 0),
      hnum(amount), '0.0', '0.0', CURRENCY_NAMES[cur] ? `${CURRENCY_NAMES[cur]} - ${cur}` : cur, '',
    ].map(cell).join(','));
  }
  return lines.join('\n') + '\n';
}

// ── invoices ─────────────────────────────────────────────────────────────────
// Harvest exports invoices only as PDFs. Rather than read PDFs ourselves, we
// give people instructions to paste into a chat bot along with the PDFs (or
// their ZIP); it writes back a CSV with these columns, which fills in the
// "Invoices from Harvest" step.
export const INVOICE_COLUMNS = ['Number', 'Issue Date', 'Client', 'Period Start', 'Period End', 'Hours', 'Subtotal', 'Tax', 'Total', 'Currency'];

export const INVOICE_PROMPT = `I'm attaching invoices exported from Harvest as PDF files (or a ZIP of them). Read every invoice and give me one CSV file with exactly one row per invoice.

Use exactly these columns, in this order, with this header row:
${INVOICE_COLUMNS.join(',')}

What goes in each column:
- Number: the invoice number or ID, exactly as printed (for example 1042 or INV-2024-007).
- Issue Date: the date the invoice was issued, as YYYY-MM-DD.
- Client: the name of the client the invoice is addressed to, exactly as printed.
- Period Start and Period End: the first and last day of the work the invoice bills for, as YYYY-MM-DD. Look in the subject, the notes and the line item descriptions; Harvest often writes the period there, like "2024-03-01 – 2024-03-31". Leave both empty if the invoice doesn't say.
- Hours: the total hours billed, the sum of the quantities of the hourly line items, as a plain number such as 37.5. Leave it empty if the invoice doesn't bill by the hour.
- Subtotal: the amount before tax, as a plain number with a dot for decimals and no thousands separators or currency symbol, such as 4125.00. If a discount is shown, use the amount after the discount and before tax.
- Tax: the total tax amount as a plain number, or 0 if there is none.
- Total: the total amount of the invoice as a plain number.
- Currency: the three-letter currency code, such as USD, EUR or AUD.

Rules:
- One row per invoice. Don't skip any and don't add rows for anything else.
- Never guess. If a value isn't on the invoice, leave that cell empty.
- Wrap a value in double quotes if it contains a comma.
- Sort the rows by Issue Date, oldest first.
- Give me the result as a downloadable .csv file. If you can't make files, reply with only the CSV text in a code block and nothing else.
- After the CSV, tell me which invoices you were unsure about, if any.`;

// "$4,125.00", "4.125,00 €", "4125" → number (NaN when empty)
function money(v: unknown) {
  let s = String(v || '').replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  // a decimal comma: "4.125,00" or "4125,5"
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s.replace(/,/g, ''));
}

// → { invoices: [{ number, date, client, from, to, hours, amount, currency }], skipped }
export function parseInvoices(text: string): { invoices: CsvInvoice[]; skipped: number } {
  // chat bots like to wrap CSV in a ``` code block, with words around it
  const fenced = String(text).match(/```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i);
  if (fenced) text = fenced[1];
  const table = parseCSV(text);
  if (!table.length) throw new Error('That file is empty.');
  const head = table[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => { for (const nm of names) { const i = head.indexOf(nm); if (i >= 0) return i; } return -1; };
  const C: Record<string, number> = {
    number: col('number', 'invoice number', 'invoice id', 'id'), date: col('issue date', 'issued', 'date'),
    client: col('client'), from: col('period start'), to: col('period end'), hours: col('hours'),
    subtotal: col('subtotal', 'amount before tax'), total: col('total', 'amount'), tax: col('tax'), currency: col('currency'),
  };
  const missing = [['number', 'Number'], ['date', 'Issue Date'], ['client', 'Client']].filter(([k]) => C[k] < 0);
  if (missing.length) throw new Error(`This doesn’t look like an invoice list: no ${missing.map(([, l]) => l).join(', ')} column. The first row should be: ${INVOICE_COLUMNS.join(', ')}`);

  const invoices: CsvInvoice[] = [];
  let skipped = 0;
  for (let r = 1; r < table.length; r++) {
    const t = table[r];
    const get = (i: number) => (i >= 0 && i < t.length ? t[i].trim() : '');
    const date = isoDate(get(C.date));
    const client = get(C.client);
    if (!date || !client) { skipped++; continue; }
    // before tax: the subtotal, or the total less tax
    let amount = money(get(C.subtotal));
    if (!Number.isFinite(amount)) {
      const total = money(get(C.total)), tax = money(get(C.tax));
      amount = Number.isFinite(total) ? total - (Number.isFinite(tax) ? tax : 0) : NaN;
    }
    const hours = toNum(get(C.hours));
    invoices.push({
      number: get(C.number), date, client,
      from: isoDate(get(C.from)), to: isoDate(get(C.to)),
      hours: Number.isFinite(hours) && hours >= 0 ? hours : null,
      amount: Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null,
      currency: currencyCode(get(C.currency)),
    });
  }
  invoices.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { invoices, skipped };
}
