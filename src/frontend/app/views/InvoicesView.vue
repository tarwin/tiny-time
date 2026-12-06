<script setup lang="ts">
// What's not invoiced yet, and every invoice: draft, sent, overdue or paid.
// View opens the printable invoice (invoice.html); Tiny Tally gets a copy as
// a draft for anyone who keeps their books there.
import { computed, ref, watch } from 'vue';
import type { InvoiceListRow, Unbilled, Ymd } from '@shared/types.ts';
import { financialYear, fmtHours } from '@shared/dates.ts';
import { call } from '../../lib/api';
import { money } from '../../lib/format';
import PageTop from '../components/PageTop.vue';
import InvoiceModal from '../modals/InvoiceModal.vue';
import EditInvoiceModal from '../modals/EditInvoiceModal.vue';
import { openModal, store } from '../store';
import { fmtDay, fmtPeriod, sumMoney } from '../format';
import { isOverdue, tallySend } from '../invoices';

const res = ref<{ invoices: InvoiceListRow[]; unbilled: Unbilled[]; today: Ymd } | null>(null);
async function load() { res.value = await call('invoices'); }
watch(() => store.rev, load, { immediate: true });

const newInvoice = (init: { client_id?: number; project_id?: number | null }) => openModal(InvoiceModal, { init });
const edit = (i: InvoiceListRow) => openModal(EditInvoiceModal, { invoice: i });
const view = (i: InvoiceListRow) => call('openInvoice', { id: i.id });

const tiles = computed(() => {
  const { unbilled: ub, invoices: invs, today } = res.value!;
  const ubCur: Record<string, number> = {}, yrCur: Record<string, number> = {}, openCur: Record<string, number> = {};
  for (const u of ub) ubCur[u.currency] = (ubCur[u.currency] || 0) + u.amount;
  // the calendar year, or in India the financial year from April
  const yearOf = (d: Ymd) => (store.india ? financialYear(d) : d.slice(0, 4));
  const yr = yearOf(today);
  const inYear = invs.filter((i) => yearOf(i.date) === yr);
  for (const i of inYear) yrCur[i.currency] = (yrCur[i.currency] || 0) + i.amount;
  const open = invs.filter((i) => i.status !== 'paid');
  for (const i of open) openCur[i.currency] = (openCur[i.currency] || 0) + i.total;
  const overdue = open.filter((i) => isOverdue(i, today)).length;
  return [
    ['Not invoiced', fmtHours(ub.reduce((a, u) => a + u.seconds, 0)) + ' h', ub.reduce((a, u) => a + u.n, 0) + ' entries'],
    ['Worth', sumMoney(ubCur), 'at your task rates'],
    ['Invoiced in ' + yr, sumMoney(yrCur), inYear.length + (inYear.length === 1 ? ' invoice' : ' invoices')],
    ['Unpaid', sumMoney(openCur), open.length ? (overdue ? overdue + ' overdue' : 'none overdue') : 'all paid'],
  ];
});
// GST: invoice services within 30 days of supplying them (Rule 47)
const stale = computed(() => (store.india ? res.value!.unbilled.filter((u) => (Date.parse(res.value!.today) - Date.parse(u.first)) / 864e5 > 30).length : 0));

function pill(i: InvoiceListRow) {
  const t = res.value!.today;
  if (i.status === 'paid') return { cls: 'pill paid', title: i.paid_on ? 'Paid ' + fmtDay(i.paid_on) : undefined, label: 'Paid' };
  if (isOverdue(i, t)) return { cls: 'pill overdue', title: 'Was due ' + fmtDay(i.due_date), label: 'Overdue' };
  if (i.status === 'sent') return { cls: 'pill sent', title: i.due_date ? 'Due ' + fmtDay(i.due_date) : undefined, label: 'Sent' };
  return { cls: 'pill', title: undefined, label: 'Draft' };
}
</script>

<template>
  <PageTop title="Invoices">
    <span class="grow"></span>
    <button class="btn primary" :disabled="!store.cat!.clients.length" @click="newInvoice({})">+ New Invoice</button>
  </PageTop>
  <template v-if="res">
    <div class="tiles">
      <div v-for="t in tiles" :key="t[0]" class="card tile"><div class="l">{{ t[0] }}</div><div class="v">{{ t[1] }}</div><div class="s">{{ t[2] || ' ' }}</div></div>
    </div>

    <h2 class="sect">Not invoiced yet</h2>
    <div v-if="stale" class="card empty-note">{{ stale }} {{ stale === 1 ? 'project has' : 'projects have' }} time older than 30 days. GST invoices for services are due within 30 days of supply.</div>
    <div v-if="!res.unbilled.length" class="card empty-note">All your time is invoiced.</div>
    <div v-else class="card">
      <table class="grid">
        <thead>
          <tr><th>Project</th><th>Since last invoice</th><th class="r">Entries</th><th class="r">Hours</th><th class="r">Amount</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="u in res.unbilled" :key="u.project_id">
            <td>
              <div class="barcell">
                <span class="dot" :style="{ background: u.color }"></span>
                <div><b>{{ u.project }}</b><span class="muted"> · {{ u.client }}</span></div>
              </div>
            </td>
            <td>
              <template v-if="u.last_invoice">{{ (u.last_invoice.number || 'Invoice') + ', ' + fmtDay(u.last_invoice.date) }}</template>
              <span v-else class="muted">Never invoiced</span>
              <div class="muted small">{{ fmtPeriod(u.first, u.last) }}</div>
            </td>
            <td class="r">{{ u.n }}</td>
            <td class="r">{{ fmtHours(u.seconds) }}</td>
            <td class="r">{{ money(u.amount, u.currency) }}</td>
            <td class="r"><button class="btn" @click="newInvoice({ client_id: u.client_id, project_id: u.project_id })">Invoice…</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <h2 class="sect">Invoices</h2>
    <div v-if="!res.invoices.length" class="card empty-note">No invoices yet. When you bill a client, record it here and the time is marked as invoiced.</div>
    <div v-else class="card">
      <table class="grid">
        <thead>
          <tr><th>Number</th><th>Issued</th><th>Client</th><th>Time covered</th><th class="r">Hours</th><th class="r">Amount</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="i in res.invoices" :key="i.id" class="click" @dblclick="view(i)">
            <td><b>{{ i.number || '—' }}</b></td>
            <td>{{ fmtDay(i.date) }}</td>
            <td>{{ i.client }}<span v-if="i.project" class="muted"> · {{ i.project }}</span></td>
            <td class="muted">{{ i.n ? fmtPeriod(i.first, i.last) : 'no entries left' }}</td>
            <td class="r" :title="i.seconds_now !== i.seconds ? `Its entries now add up to ${fmtHours(i.seconds_now)} h` : undefined">{{ fmtHours(i.seconds) }}{{ i.seconds_now !== i.seconds ? ' *' : '' }}</td>
            <td class="r" :title="i.tax_pct ? `${money(i.total, i.currency)} with ${i.tax_pct}% tax` : undefined">{{ money(i.amount, i.currency) }}</td>
            <td><span :class="pill(i).cls" :title="pill(i).title">{{ pill(i).label }}</span></td>
            <td class="r nowrap">
              <button class="lnk" title="See the invoice, save it as a PDF or print it" @click="view(i)">View</button>
              <button class="lnk" @click="edit(i)">Edit</button>
              <button class="lnk" title="Open it in Tiny Tally as a new invoice, filled in" @click="tallySend(i.id)">Tiny Tally</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
</template>
