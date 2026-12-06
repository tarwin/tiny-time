<script setup lang="ts">
// Harvest only says WHICH entries were invoiced. Ask for each invoice's number
// and issue date; entries are split by date: each invoice takes the invoiced
// entries after the previous one's cut-off, up to its own. The cut-off is the
// last day the invoice billed for, or its issue date when that isn't known.
// The rows can be typed, or filled from a CSV that a chat bot wrote from the
// invoice PDFs (Harvest exports invoices only as PDFs).
import { computed, ref } from 'vue';
import type { CsvInvoice, Entry } from '@shared/types.ts';
import { fmtHours } from '@shared/dates.ts';
import { call, errMsg } from '../../lib/api';
import { money } from '../../lib/format';
import Icon from '../../components/Icon.vue';
import Modal from '../components/Modal.vue';
import { closeModal, go } from '../store';
import { fmtPeriod } from '../format';

interface Row { id: number; num: string; date: string; upto: string; amt: string; hours: number | null }
interface Group { client: string; currency: string; entries: Entry[]; rows: Row[] }

const props = defineProps<{ ids: number[] }>();
const groups = ref<Group[] | null>(null);
const err = ref('');
const note = ref('');
let rowId = 0;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const cut = (r: Row) => (ISO.test(r.upto) ? r.upto : r.date);
// invoice rows sorted by cut-off → [{ r, list }], plus what's left after the last
function split(g: Group) {
  const rows = g.rows.filter((r) => ISO.test(r.date)).sort((a, b) => (cut(a) < cut(b) ? -1 : 1));
  let prev = '';
  const out = rows.map((r) => { const list = g.entries.filter((e) => e.date > prev && e.date <= cut(r)); prev = cut(r); return { r, list }; });
  return { out, left: g.entries.filter((e) => e.date > prev) };
}
const worth = (list: Entry[]) => list.reduce((a, e) => a + (e.seconds / 3600) * e.rate, 0);
const total = (list: Entry[]) => list.reduce((a, e) => a + e.seconds, 0);

// what each row takes, and what's left over, per group
const shown = computed(() => (groups.value || []).map((g) => {
  const { out, left } = split(g);
  const rows: Record<number, { text: string; warn: boolean; ph: string }> = {};
  for (const r of g.rows) rows[r.id] = { text: 'pick the issue date', warn: false, ph: '' };
  for (const { r, list } of out) {
    const secs = total(list);
    // the invoice's own hours, when the CSV had them: a mismatch means the split is off
    const off = r.hours != null && list.length > 0 && Math.abs(secs / 3600 - r.hours) > 0.05;
    rows[r.id] = {
      text: list.length ? `${list.length} entries · ${fmtHours(secs)} h · ${money(worth(list), g.currency)}` + (off ? ` · the invoice says ${r.hours} h` : '') : 'no invoiced entries up to this date',
      warn: off, ph: list.length ? money(worth(list), g.currency) : '',
    };
  }
  const n = left.length;
  return { rows, left: n ? `${n} invoiced ${n === 1 ? 'entry is' : 'entries are'} after the last date (${fmtHours(total(left))} h). ${n === 1 ? 'It stays' : 'They stay'} not invoiced unless you add an invoice for ${n === 1 ? 'it' : 'them'}.` : '' };
}));

const addRow = (g: Group, v: Partial<CsvInvoice> = {}) => {
  g.rows.push({ id: ++rowId, num: v.number || '', date: v.date || '', upto: v.to || '', amt: v.amount != null ? String(v.amount) : '', hours: v.hours != null ? v.hours : null });
};
const removeRow = (g: Group, r: Row) => { g.rows = g.rows.filter((x) => x.id !== r.id); };

async function load() {
  try {
    const entries = (await call('entriesByIds', { ids: props.ids })).filter((e) => !e.invoice_id);
    if (!entries.length) { closeModal(); return; }
    const byClient = new Map<number, Group>();
    for (const e of entries) {
      if (!byClient.has(e.client_id)) byClient.set(e.client_id, { client: e.client, currency: e.currency, entries: [], rows: [] });
      byClient.get(e.client_id)!.entries.push(e);
    }
    groups.value = [...byClient.values()];
    for (const g of groups.value) addRow(g, { date: g.entries[g.entries.length - 1].date });
  } catch (x) {
    closeModal();
    tiny.dialog.alert('Couldn’t set up the Harvest invoices', { detail: errMsg(x) + '\n\nYour time was imported. Import the same file again to come back to this step.' });
  }
}
load();

async function copyPrompt() {
  try {
    await call('copyInvoicePrompt');
    note.value = 'Copied. Paste it into a chat bot such as Claude or ChatGPT, attach your Harvest invoice PDFs (or their ZIP), and save the CSV it gives back. Then use Fill from CSV.';
  } catch (x) { err.value = errMsg(x); }
}
async function fill() {
  err.value = '';
  try {
    const res = await call('readInvoiceCSV');
    if (!res || !groups.value) return;
    const key = (s: string) => String(s || '').trim().toLowerCase();
    const byClient = new Map(groups.value.map((g) => [key(g.client), g]));
    const others = new Set<string>();
    const filled = new Set<Group>();
    let n = 0;
    for (const inv of res.invoices) {
      const g = byClient.get(key(inv.client));
      if (!g) { others.add(inv.client); continue; }
      // the CSV replaces what was typed for that client
      if (!filled.has(g)) { filled.add(g); g.rows = []; }
      addRow(g, inv); n++;
    }
    note.value = `Filled in ${n} ${n === 1 ? 'invoice' : 'invoices'}. Check them before saving.`
      + (others.size ? ` Skipped ${res.invoices.length - n} for clients with no invoiced time in this import: ${[...others].slice(0, 5).join(', ')}${others.size > 5 ? ' and more' : ''}. A client’s name in the CSV has to match its name here.` : '')
      + (res.skipped ? ` ${res.skipped} ${res.skipped === 1 ? 'row had' : 'rows had'} no issue date or client.` : '');
  } catch (x) { err.value = errMsg(x); }
}

async function save() {
  try {
    for (const g of groups.value || []) {
      for (const { r, list } of split(g).out) {
        if (!list.length) continue;
        await call('createInvoice', { entry_ids: list.map((e) => e.id), number: r.num, date: r.date, amount: r.amt.trim(), notes: 'Imported from Harvest', status: 'paid' });
      }
    }
    closeModal(); go('invoices');
  } catch (x) { err.value = errMsg(x); }
}
</script>

<template>
  <Modal v-if="groups" title="Invoices from Harvest" cls="wide hvmodal">
    <div class="hint" style="margin-top: 0">Harvest’s export marks which entries were invoiced, but not on which invoice. Add each invoice’s number, issue date and, if you know it, the last day it billed for (it’s on the invoice PDFs). Each invoice takes the invoiced entries after the previous invoice, up to that day.</div>
    <div class="hint">Lots of invoices? Harvest exports them only as PDFs, but a chat bot can read those and write a list for you. Copy the instructions, give them to the chat bot with your invoice PDFs or their ZIP, then fill the rows in from the CSV it makes.</div>
    <div class="line">
      <button class="btn" @click="copyPrompt">Copy Instructions for a Chat Bot</button>
      <button class="btn" @click="fill"><Icon name="upload" />Fill from CSV…</button>
    </div>
    <div class="hint">{{ note }}</div>
    <div class="line hvrow hvhead muted small"><span style="width: 110px">Number</span><span class="d">Issued on</span><span class="d">Time up to</span><span style="width: 110px">Amount</span></div>
    <div v-for="(g, gi) in groups" :key="gi" class="hvgroup">
      <div><b>{{ g.client }}</b><span class="muted"> · {{ g.entries.length }} invoiced entries · {{ fmtHours(total(g.entries)) }} h · {{ fmtPeriod(g.entries[0].date, g.entries[g.entries.length - 1].date) }}</span></div>
      <div>
        <div v-for="r in g.rows" :key="r.id" class="line hvrow">
          <input v-model="r.num" class="in sm" placeholder="Number" style="width: 110px">
          <input v-model="r.date" class="in sm" type="date" title="Issued on">
          <input v-model="r.upto" class="in sm" type="date" title="Time up to: the last day this invoice billed for. Blank = the issue date.">
          <input v-model="r.amt" class="in sm num" style="width: 110px" title="Amount billed, before tax. Blank = what the time is worth." :placeholder="shown[gi].rows[r.id].ph">
          <span :class="['muted small grow', { warn: shown[gi].rows[r.id].warn }]">{{ shown[gi].rows[r.id].text }}</span>
          <button class="lnk danger" title="Remove" @click="removeRow(g, r)">✕</button>
        </div>
      </div>
      <button class="lnk" @click="addRow(g)">+ Add another invoice</button>
      <div class="hint">{{ shown[gi].left }}</div>
    </div>
    <div class="err">{{ err }}</div>
    <template #actions>
      <span class="hint" style="margin: 0">Skip this and nothing is lost: import the file again later to come back here.</span>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Skip</button>
      <button class="btn primary" @click="save">Save Invoices</button>
    </template>
  </Modal>
</template>
