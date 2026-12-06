<script setup lang="ts">
// a new invoice: a client's (or one project's) uninvoiced time up to a day
import { computed, onMounted, ref } from 'vue';
import type { InvoicePreview } from '@shared/types.ts';
import { fmtHours } from '@shared/dates.ts';
import { call, errMsg } from '../../lib/api';
import { money } from '../../lib/format';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, go, store } from '../store';
import { fmtPeriod } from '../format';

const props = defineProps<{ init: { client_id?: number; project_id?: number | null } }>();
const cat = store.cat!;
const today = store.today;
const clients = cat.clients.filter((c) => !c.archived || c.id === props.init.client_id);
if (!clients.length) onMounted(() => { closeModal(); go('clients'); });

const client = ref(clients.find((c) => c.id === props.init.client_id)?.id ?? clients[0]?.id ?? 0);
const projects = computed(() => cat.projects.filter((p) => p.client_id === client.value));
const project = ref(projects.value.find((p) => p.id === props.init.project_id)?.id ?? null);
const upTo = ref(today);
const num = ref('');
const date = ref(today);
const amt = ref('');
const amtPh = ref('');
const notes = ref('');
const err = ref('');
const pre = ref<InvoicePreview | null>(null);
const cur = computed(() => cat.byClient[client.value]?.currency || 'USD');
let numTouched = false, seq = 0;

async function load() {
  const my = ++seq;
  err.value = '';
  try {
    const p = await call('invoicePreview', { client_id: client.value, project_id: project.value || null, to: upTo.value || today });
    if (my !== seq) return;
    pre.value = p;
    if (!numTouched) num.value = p.suggested;
    amtPh.value = p.n ? money(p.net, cur.value) + ', from the time' : '';
  } catch (x) { err.value = errMsg(x); }
}
const clientChanged = () => { project.value = null; numTouched = false; load(); };
if (clients.length) load();

async function save(then?: 'tally' | 'view') {
  if (!pre.value || !pre.value.n) { err.value = 'There’s no uninvoiced time to put on this invoice.'; return; }
  try {
    const r = await call('createInvoice', { client_id: client.value, project_id: project.value || null, to: upTo.value || today,
      number: num.value, date: date.value, amount: amt.value.trim(), notes: notes.value, tally: then === 'tally' });
    closeModal();
    if (then === 'view') call('openInvoice', { id: r.id });
  } catch (x) { err.value = errMsg(x); }
}
</script>

<template>
  <Modal v-if="clients.length" title="New Invoice" cls="wide">
    <div class="cols">
      <div><Field label="Client"><select v-model="client" class="in" @change="clientChanged"><option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option></select></Field></div>
      <div>
        <Field label="Project">
          <select v-model="project" class="in" @change="load">
            <option :value="null">All projects</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </Field>
      </div>
    </div>
    <Field label="Time up to and including"><input v-model="upTo" class="in" type="date" @change="load"></Field>
    <div>
      <!-- the lines of the preview -->
      <div v-if="pre && !pre.n" class="invsum muted">No uninvoiced time here up to that date. A running timer isn’t included until it’s stopped.</div>
      <div v-else-if="pre" class="invsum">
        <div class="muted">{{ pre.n }} {{ pre.n === 1 ? 'entry' : 'entries' }} · {{ fmtPeriod(pre.from, pre.to) }}</div>
        <div v-for="(l, k) in pre.lines" :key="k" class="ln"><span>{{ l.project + ': ' + l.task }}</span><span class="muted">{{ fmtHours(l.seconds) + ' h × ' + money(l.rate, cur) }}</span><b>{{ money(l.amount, cur) }}</b></div>
        <div v-if="pre.client?.discount_pct" class="ln"><span>Less {{ pre.client.discount_pct }}% discount</span><span></span><b>{{ '−' + money(pre.amount - pre.net, cur) }}</b></div>
        <div class="ln tot"><span>Total before tax</span><span class="muted">{{ fmtHours(pre.seconds) + ' h' }}</span><b>{{ money(pre.net, cur) }}</b></div>
      </div>
    </div>
    <div class="cols">
      <div><Field label="Invoice number"><input v-model="num" class="in" @input="numTouched = true"></Field></div>
      <div><Field label="Issued on"><input v-model="date" class="in" type="date"></Field></div>
    </div>
    <Field label="Amount billed" hint="Leave blank to use what the time is worth. Type the amount if you billed something else."><input v-model="amt" class="in num" :placeholder="amtPh"></Field>
    <Field label="Notes" hint="Printed on the invoice."><textarea v-model="notes" class="in" rows="2" placeholder="Notes (optional)"></textarea></Field>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button class="btn ghost" title="Save it here, then open it in Tiny Tally as a new invoice" @click="save('tally')">Save &amp; Open in Tiny Tally</button>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn" title="Record it without opening the invoice" @click="save()">Save</button>
      <button class="btn primary" title="Save it, then see the invoice to save as a PDF or print" @click="save('view')">Save &amp; View Invoice</button>
    </template>
  </Modal>
</template>
