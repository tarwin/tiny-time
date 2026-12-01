// The printable invoice's data: what invoice.html draws. Lines come from the
// invoice's entries, one per project and task, and always add up to the amount
// recorded on the invoice: a cent of rounding goes on the last line, and a
// typed amount (or a rate changed since) shows as an adjustment line.
// Wording and tax rules per country are in the page (lib.js COUNTRIES).

import { period } from './tally.js';

const round2 = (x) => Math.round(x * 100) / 100;
// tax on an amount, to the cent
export const taxOn = (amount, taxPct) => Math.round(amount * (taxPct || 0)) / 100;

// inv: the invoice row; client: its client; entries: its entries (ENTRY_COLS shape)
export function invoiceDoc(inv, client, entries) {
  const groups = new Map();
  for (const e of entries) {
    const k = e.project_id + ':' + e.task_id;
    if (!groups.has(k)) groups.set(k, { project: e.project, task: e.task, rate: e.rate, seconds: 0, from: e.date, to: e.date });
    const g = groups.get(k);
    g.seconds += e.seconds;
    if (e.date < g.from) g.from = e.date;
    if (e.date > g.to) g.to = e.date;
  }
  // one project: its name goes in the heading, so the lines just name the task
  const oneProject = new Set(entries.map((e) => e.project_id)).size === 1;
  const lines = [...groups.values()].sort((a, b) => a.project.localeCompare(b.project) || a.task.localeCompare(b.task)).map((g) => ({
    description: oneProject ? g.task : `${g.project}: ${g.task}`,
    period: period(g.from, g.to),
    hours: round2(g.seconds / 3600),
    rate: g.rate,
    amount: round2((g.seconds / 3600) * g.rate),
  }));
  const worked = round2(lines.reduce((a, l) => a + l.amount, 0));
  if (client.discount_pct > 0 && worked) {
    lines.push({ description: `Discount (${client.discount_pct}%)`, amount: -round2(worked * client.discount_pct / 100) });
  }
  const diff = round2(inv.amount - lines.reduce((a, l) => a + l.amount, 0));
  const timeLines = lines.filter((l) => l.hours != null);
  if (Math.abs(diff) >= 0.01) {
    // a few cents is rounding; anything more is a typed amount or a changed rate
    if (Math.abs(diff) < 0.05 && timeLines.length) timeLines[timeLines.length - 1].amount = round2(timeLines[timeLines.length - 1].amount + diff);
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
