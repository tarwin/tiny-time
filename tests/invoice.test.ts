// The invoice's sums and the rules each country puts on it. Run: pnpm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INDIA_EXPORT_LUT, INDIA_EXPORT_PAID, inkOn, invoiceDoc, invoiceModel, richParts, taxOn } from '../src/shared/invoice.ts';
import type { Business, InvoiceView } from '../src/shared/types.ts';

const inv = (o = {}) => ({ id: 7, number: 'INV-7', date: '2026-07-10', due_date: '2026-08-09', notes: '', currency: 'AUD',
  status: 'draft' as const, paid_on: '' as const, tax_pct: 0, amount: 0, ...o });
const client = (o = {}) => ({ name: 'Acme', address: '', tax_id: '', state: '', country: '', sac: '', terms_days: 30, discount_pct: 0, ...o });
const e = (project_id: number, task_id: number, hours: number, rate: number, date: string, project = 'Site', task = 'Design') =>
  ({ project_id, task_id, project, task, rate, seconds: Math.round(hours * 3600), date });
const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((a, l) => a + l.amount, 0) * 100) / 100;

test('taxOn rounds to the cent', () => {
  assert.equal(taxOn(100, 10), 10);
  assert.equal(taxOn(33.33, 18), 6);       // 5.9994 → 6.00
  assert.equal(taxOn(10.05, 10), 1.01);    // 1.005 → 1.01
  assert.equal(taxOn(100, 0), 0);
});

test('one line per project and task, and they add up to the amount', () => {
  const entries = [e(1, 1, 2, 100, '2026-07-01'), e(1, 2, 1, 80, '2026-07-02', 'Site', 'Build'), e(1, 1, 1.5, 100, '2026-07-03')];
  const d = invoiceDoc(inv({ amount: 430 }), client(), entries);
  assert.equal(d.lines.length, 2);
  assert.deepEqual(d.lines.map((l) => l.description), ['Build', 'Design']);   // one project: just the task
  assert.equal(d.lines[1].hours, 3.5);
  assert.equal(d.lines[1].period, '1 – 3 Jul 2026');
  assert.equal(sum(d.lines), 430);
  assert.equal(d.invoice.project, 'Site');
  assert.equal(d.invoice.period, '1 – 3 Jul 2026');
});

test('several projects name the project on each line', () => {
  const d = invoiceDoc(inv({ amount: 300 }), client(), [e(1, 1, 1, 100, '2026-07-01', 'Alpha'), e(2, 1, 2, 100, '2026-07-02', 'Beta')]);
  assert.deepEqual(d.lines.map((l) => l.description), ['Alpha: Design', 'Beta: Design']);
  assert.equal(d.invoice.project, '');
});

test('a cent or two of rounding goes on the last time line', () => {
  // 3 × 20 min at 100/h: each line 33.33, the invoice 100
  const entries = [e(1, 1, 1 / 3, 100, '2026-07-01', 'S', 'A'), e(1, 2, 1 / 3, 100, '2026-07-01', 'S', 'B'), e(1, 3, 1 / 3, 100, '2026-07-01', 'S', 'C')];
  const d = invoiceDoc(inv({ amount: 100 }), client(), entries);
  assert.equal(d.lines.length, 3);
  assert.equal(d.lines[2].amount, 33.34);
  assert.equal(sum(d.lines), 100);
});

test('a typed amount shows as an adjustment', () => {
  const d = invoiceDoc(inv({ amount: 250 }), client(), [e(1, 1, 2, 100, '2026-07-01')]);
  assert.equal(d.lines.at(-1)!.description, 'Adjustment');
  assert.equal(d.lines.at(-1)!.amount, 50);
  assert.equal(sum(d.lines), 250);
});

test('the client discount is its own line', () => {
  const d = invoiceDoc(inv({ amount: 180 }), client({ discount_pct: 10 }), [e(1, 1, 2, 100, '2026-07-01')]);
  assert.deepEqual(d.lines.map((l) => [l.description, l.amount]), [['Design', 200], ['Discount (10%)', -20]]);
});

test('tax and total', () => {
  const d = invoiceDoc(inv({ amount: 1234.56, tax_pct: 10 }), client(), [e(1, 1, 12.3456, 100, '2026-07-01')]);
  assert.equal(d.tax, 123.46);
  assert.equal(d.total, 1358.02);
});

// ── the model ────────────────────────────────────────────────────────────────
const B: Business = { country: '', name: 'Me', tax_id: '', registered: false, from: '', payment: 'Pay to {number}', footer: '', paper: '', logo: '', style: '', custom_css: false };
function view(b: Partial<Business>, i = {}, c = {}, amount = 1000): InvoiceView {
  const doc = invoiceDoc(inv({ amount, ...i }), client(c), [e(1, 1, amount / 100, 100, '2026-07-01')]);
  return { ...doc, business: { ...B, ...b, paper: b.paper || 'a4' }, css: '', today: '2026-07-10' };
}
const money = (x: number) => x.toFixed(2);

test('Australia: Tax Invoice with ABN and GST when registered', () => {
  const m = invoiceModel(view({ country: 'AU', registered: true, tax_id: '51 824 753 556' }, { tax_pct: 10 }), money);
  assert.equal(m.title, 'Tax Invoice');
  assert.equal(m.idLine, 'ABN 51 824 753 556');
  assert.deepEqual(m.taxRows, [['GST 10%', 100]]);
  assert.equal(m.netLabel, 'Subtotal');
});

test('Australia, registered, no tax: says GST-free', () => {
  assert.deepEqual(invoiceModel(view({ country: 'AU', registered: true }), money).taxRows, [['GST-free', 0]]);
});

test('not registered: plain Invoice and no tax line', () => {
  const m = invoiceModel(view({ country: 'AU' }), money);
  assert.equal(m.title, 'Invoice');
  assert.deepEqual(m.taxRows, []);
  assert.equal(m.netLabel, '');
});

test('US: no registration switch, US dates', () => {
  const m = invoiceModel(view({ country: 'US', registered: true }), money);
  assert.equal(m.title, 'Invoice');
  assert.equal(m.us, true);
  assert.equal(m.issuedLabel, 'Date');
  assert.equal(m.vars.date, 'Jul 10, 2026');
  assert.deepEqual(m.taxRows, []);
});

test('India within the state: CGST and SGST halves that add up', () => {
  const m = invoiceModel(view({ country: 'IN', registered: true, tax_id: '27AAAPL1234C1Z5' }, { tax_pct: 18, currency: 'INR' }, { state: '27', sac: '998314' }, 1000.05), money);
  assert.equal(m.title, 'Tax Invoice');
  assert.equal(m.taxRows.length, 2);
  assert.equal(m.taxRows[0][0], 'CGST @ 9%');
  assert.equal(m.taxRows[1][0], 'SGST @ 9%');
  assert.equal(Math.round((m.taxRows[0][1] + m.taxRows[1][1]) * 100) / 100, taxOn(1000.05, 18));
  assert.equal(m.place, 'Maharashtra (27)');
  assert.equal(m.clientState, 'State: Maharashtra (27)');
  assert.equal(m.sac, '998314');
  assert.equal(m.netLabel, 'Taxable value');
  assert.equal(m.signatory, true);
  assert.equal(m.endorse, '');
});

test('India to another state: IGST', () => {
  const m = invoiceModel(view({ country: 'IN', registered: true, tax_id: '27AAAPL1234C1Z5' }, { tax_pct: 18 }, { state: '29' }), money);
  assert.deepEqual(m.taxRows, [['IGST @ 18%', 180]]);
  assert.equal(m.place, 'Karnataka (29)');
});

test('India export without tax: IGST 0% and the LUT endorsement', () => {
  const m = invoiceModel(view({ country: 'IN', registered: true, tax_id: '27AAAPL1234C1Z5' }, {}, { country: 'US' }), money);
  assert.deepEqual(m.taxRows, [['IGST @ 0%', 0]]);
  assert.equal(m.endorse, INDIA_EXPORT_LUT);
  assert.equal(m.place, 'Outside India (export)');
  assert.equal(m.clientState, '');
});

test('India export with tax paid: the other endorsement', () => {
  const m = invoiceModel(view({ country: 'IN', registered: true }, { tax_pct: 18 }, { country: 'GB' }), money);
  assert.deepEqual(m.taxRows, [['IGST @ 18%', 180]]);
  assert.equal(m.endorse, INDIA_EXPORT_PAID);
});

test('the client tax ID gets the right label', () => {
  assert.equal(invoiceModel(view({ country: 'AU' }, {}, { tax_id: '51 824 753 556' }), money).clientId, 'ABN 51 824 753 556');
  assert.equal(invoiceModel(view({ country: 'IN' }, {}, { tax_id: '29ABCDE1234F1Z5' }), money).clientId, 'GSTIN 29ABCDE1234F1Z5');
  assert.equal(invoiceModel(view({ country: 'GB' }, {}, { tax_id: 'GB123' }), money).clientId, 'Tax ID GB123');
});

test('due on receipt, and paid hides payment details', () => {
  assert.equal(invoiceModel(view({}, { due_date: '2026-07-10' }), money).due, 'On receipt');
  assert.equal(invoiceModel(view({}, { due_date: '2026-08-09' }), money).due, '9 Aug 2026');
  assert.equal(invoiceModel(view({}), money).showPayment, true);
  assert.equal(invoiceModel(view({}, { status: 'paid' }), money).showPayment, false);
});

test('letter paper', () => {
  assert.equal(invoiceModel(view({ paper: 'letter' }), money).paper.w, 612);
});

test('your text: placeholders, bold, links, never HTML', () => {
  const parts = richParts('Ref **{number}** <b>x</b> at https://pay.example/x or me@example.com', { number: 'INV-7' });
  assert.deepEqual(parts, [
    { t: 'text', s: 'Ref ' }, { t: 'bold', s: 'INV-7' }, { t: 'text', s: ' <b>x</b> at ' },
    { t: 'link', s: 'https://pay.example/x', href: 'https://pay.example/x' }, { t: 'text', s: ' or ' },
    { t: 'link', s: 'me@example.com', href: 'mailto:me@example.com' },
  ]);
  assert.deepEqual(richParts('{nope}', {}), [{ t: 'text', s: '{nope}' }]);
});

test('a pale accent is darkened to read on paper', () => {
  assert.equal(inkOn('#22a676'), inkOn('#22a676'));
  const lum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  assert.ok(lum(inkOn('#ffe066')) < lum('#ffe066'));
  assert.equal(inkOn('#1a1a1a'), '#1a1a1a');
});
