// Tiny Time → Tiny Tally. An invoice goes over as a .tallyinvoice file: JSON
// that Tiny Tally opens as a new invoice, filled in, for you to check and
// save. Neither app reads the other's database. The format is documented in
// Tiny Tally's src/shared/invoiceHandoff.ts.

import { period } from '../shared/dates.ts';
import type { Client, Entry, Invoice } from '../shared/types.ts';

const round2 = (x: number) => Math.round(x * 100) / 100;

// inv: the invoice row; client: its client; entries: its entries (ENTRY_COLS shape)
type Line = { project: string; task: string; rate: number; seconds: number; from: string; to: string };
type HandoffLine = { description: string; quantity: number; unitPrice: number; hsn?: string };

export function handoff(inv: Invoice, client: Client, entries: Entry[]) {
  const lines = new Map<string, Line>();
  for (const e of entries) {
    const k = e.project_id + ':' + e.task_id;
    let l = lines.get(k);
    if (!l) lines.set(k, (l = { project: e.project, task: e.task, rate: e.rate, seconds: 0, from: e.date, to: e.date }));
    l.seconds += e.seconds;
    if (e.date < l.from) l.from = e.date;
    if (e.date > l.to) l.to = e.date;
  }
  const out: HandoffLine[] = [...lines.values()].map((l) => ({
    description: `${l.project}: ${l.task} (${period(l.from, l.to)})`,
    quantity: round2(l.seconds / 3600),
    unitPrice: l.rate,
    ...(client.sac ? { hsn: client.sac } : {}),
  }));
  const worked = out.reduce((a, l) => a + l.quantity * l.unitPrice, 0);
  // the client's discount, then whatever was typed as the billed amount
  if (client.discount_pct > 0) out.push({ description: `Discount (${client.discount_pct}%)`, quantity: 1, unitPrice: -round2(worked * client.discount_pct / 100) });
  if (inv.amount_set) {
    const adjust = round2(inv.amount - out.reduce((a, l) => a + l.quantity * l.unitPrice, 0));
    if (Math.abs(adjust) >= 0.01) out.push({ description: 'Adjustment', quantity: 1, unitPrice: adjust });
  }
  return {
    tallyInvoice: 1,
    source: 'Tiny Time',
    customer: { name: client.name, address: client.address || '', taxId: client.tax_id || '', state: client.state || '', country: client.country || '' },
    number: inv.number || '',
    issueDate: inv.date,
    dueDays: client.terms_days,
    currency: client.currency,
    reference: '',
    notes: inv.notes || '',
    lines: out,
  };
}
