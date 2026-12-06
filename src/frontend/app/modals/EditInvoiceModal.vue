<script setup lang="ts">
// an invoice's number, dates, amount, tax, status and notes; or delete it
import { ref, watch } from 'vue';
import type { InvoiceListRow, InvoiceStatus } from '@shared/types.ts';
import { fmtHours } from '@shared/dates.ts';
import { call, errMsg } from '../../lib/api';
import { money } from '../../lib/format';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, confirmDanger, store } from '../store';
import { fmtPeriod } from '../format';
import { tallySend } from '../invoices';

const props = defineProps<{ invoice: InvoiceListRow }>();
const i = props.invoice;
const num = ref(i.number);
const date = ref(i.date);
const amt = ref(i.amount_set ? String(i.amount) : '');
const notes = ref(i.notes);
const due = ref(i.due_date || '');
const tax = ref<string | number>(i.tax_pct || 0);
const status = ref<InvoiceStatus>(i.status);
const paidOn = ref(i.paid_on || '');
const err = ref('');
watch(status, (s) => { if (s === 'paid' && !paidOn.value) paidOn.value = store.today; }, { immediate: true });
const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

async function save() {
  try {
    await call('updateInvoice', { id: i.id, number: num.value, date: date.value, amount: amt.value.trim(), notes: notes.value,
      due_date: due.value, tax_pct: tax.value, status: status.value, paid_on: paidOn.value });
    closeModal(); return true;
  } catch (x) { err.value = errMsg(x); return false; }
}
async function del() {
  if (await confirmDanger(`Delete invoice ${i.number || ''}?`, `Its ${i.n} ${i.n === 1 ? 'entry goes' : 'entries go'} back to not invoiced. The time itself stays.`)) {
    await call('deleteInvoice', { id: i.id }); closeModal();
  }
}
const toTally = async () => { if (await save()) tallySend(i.id); };
const view = async () => { if (await save()) call('openInvoice', { id: i.id }); };
</script>

<template>
  <Modal :title="'Invoice ' + (i.number || '')">
    <div class="invsum">
      <div><b>{{ i.client }}</b><span v-if="i.project" class="muted"> · {{ i.project }}</span></div>
      <div class="muted">{{ entries(i.n) }} · {{ fmtHours(i.seconds) }} h · {{ i.n ? fmtPeriod(i.first, i.last) : 'no entries left' }}</div>
    </div>
    <div class="cols">
      <div><Field label="Invoice number"><input v-model="num" class="in"></Field></div>
      <div><Field label="Issued on"><input v-model="date" class="in" type="date"></Field></div>
    </div>
    <div class="cols">
      <div><Field label="Amount billed, before tax"><input v-model="amt" class="in num" :placeholder="i.amount_set ? '' : money(i.amount, i.currency) + ', from the time'"></Field></div>
      <div><Field label="Tax"><div class="withunit"><input v-model="tax" class="in num" type="number" min="0" max="100" step="0.01"><span class="u">%</span></div></Field></div>
    </div>
    <div class="hint">Leave the amount blank for what its time is worth at today’s rates.</div>
    <div class="cols">
      <div><Field label="Due"><input v-model="due" class="in" type="date"></Field></div>
      <div>
        <Field label="Status">
          <select v-model="status" class="in"><option value="draft">Draft</option><option value="sent">Sent</option><option value="paid">Paid</option></select>
        </Field>
      </div>
    </div>
    <div v-show="status === 'paid'"><Field label="Paid on"><input v-model="paidOn" class="in" type="date"></Field></div>
    <Field label="Notes" hint="Printed on the invoice."><textarea v-model="notes" class="in" rows="2" placeholder="Notes (optional)"></textarea></Field>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button class="btn danger ghost" @click="del">Delete</button>
      <span class="grow"></span>
      <button class="btn ghost" @click="toTally">Open in Tiny Tally</button>
      <button class="btn" @click="view">View Invoice</button>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn primary" @click="save">Save</button>
    </template>
  </Modal>
</template>
