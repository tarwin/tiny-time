<script setup lang="ts">
// a client: name, address, currency, terms, tax and discount, and India's GST details
import { nextTick, ref } from 'vue';
import type { CatalogClient } from '@shared/types.ts';
import { call, errMsg } from '../../lib/api';
import { CURRENCIES, TERMS } from '../../lib/format';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, confirmDanger, store } from '../store';

const props = defineProps<{ client?: CatalogClient | null }>();
const c = props.client || { name: '', address: '', currency: 'USD', terms_days: 30, tax_pct: 0, discount_pct: 0, archived: 0, tax_id: '', state: '', country: '', sac: '' };
const id = props.client ? props.client.id : undefined;
const india = store.india;
const name = ref(c.name);
const addr = ref(c.address);
const curList = CURRENCIES.includes(c.currency) ? CURRENCIES : [c.currency, ...CURRENCIES];
const cur = ref(c.currency);
const curOther = ref('');
const curOtherEl = ref<HTMLInputElement>();
const isPreset = TERMS.some(([d]) => d === c.terms_days);
const terms = ref<number | 'custom'>(isPreset ? c.terms_days : 'custom');
const days = ref<number | ''>(c.terms_days);
const daysEl = ref<HTMLInputElement>();
const tax = ref<number | ''>(c.tax_pct);
const disc = ref<number | ''>(c.discount_pct);
const gstin = ref(c.tax_id || '');
const state = ref(c.state || '');
const country = ref(c.country || '');
const sac = ref(c.sac || '');
const arch = ref(!!c.archived);
const err = ref('');

const curChange = () => { if (cur.value === '__other') nextTick(() => curOtherEl.value?.focus()); };
const termsChange = () => { if (terms.value === 'custom') nextTick(() => daysEl.value?.focus()); };

async function save() {
  const currency = cur.value === '__other' ? curOther.value.trim().toUpperCase() : cur.value;
  if (!/^[A-Z]{3}$/.test(currency)) { err.value = 'Currency should be a 3-letter code like USD.'; return; }
  try {
    await call('saveClient', { id, name: name.value, address: addr.value, currency,
      terms_days: terms.value === 'custom' ? Number(days.value) : Number(terms.value),
      tax_pct: Number(tax.value), discount_pct: Number(disc.value), archived: arch.value ? 1 : 0,
      tax_id: gstin.value, state: state.value, country: country.value, sac: sac.value });
    closeModal();
  } catch (x) { err.value = errMsg(x); }
}
async function del() {
  if (!(await confirmDanger(`Delete “${c.name}”?`, 'This can’t be undone.'))) return;
  try { await call('deleteClient', { id: id! }); closeModal(); } catch (x) { err.value = errMsg(x); }
}
</script>

<template>
  <Modal :title="id ? 'Edit Client' : 'New Client'">
    <Field label="Name"><input v-model="name" class="in" placeholder="Company or person"></Field>
    <Field label="Address"><textarea v-model="addr" class="in" rows="3" placeholder="Street, city, country"></textarea></Field>
    <div class="cols">
      <div>
        <Field label="Currency">
          <select v-model="cur" class="in" @change="curChange">
            <option v-for="x in curList" :key="x" :value="x">{{ x }}</option>
            <option value="__other">Other…</option>
          </select>
        </Field>
        <input v-show="cur === '__other'" ref="curOtherEl" v-model="curOther" class="in" placeholder="ISO code, e.g. THB" maxlength="3" style="margin-top: 6px">
      </div>
      <div>
        <Field label="Payment terms">
          <select v-model="terms" class="in" @change="termsChange">
            <option v-for="[d, l] in TERMS" :key="d" :value="d">{{ l }}</option>
            <option value="custom">Custom…</option>
          </select>
        </Field>
        <input v-show="terms === 'custom'" ref="daysEl" v-model="days" class="in num" type="number" min="0" max="365" style="margin-top: 6px" placeholder="Days">
      </div>
    </div>
    <div class="cols">
      <div><Field label="Tax"><div class="withunit"><input v-model="tax" class="in num" type="number" min="0" max="100" step="0.01"><span class="u">%</span></div></Field></div>
      <div><Field label="Discount"><div class="withunit"><input v-model="disc" class="in num" type="number" min="0" max="100" step="0.01"><span class="u">%</span></div></Field></div>
    </div>
    <template v-if="!india">
      <Field label="Their tax ID" hint="Their ABN, VAT number or similar, if your invoices should show it."><input v-model="gstin" class="in" placeholder="Optional" maxlength="20"></Field>
    </template>
    <template v-else>
      <div class="cols">
        <div><Field label="GSTIN"><input v-model="gstin" class="in" placeholder="27AAPFU0939F1ZV" maxlength="15"></Field></div>
        <div><Field label="GST state code"><input v-model="state" class="in" placeholder="27" maxlength="2"></Field></div>
      </div>
      <div class="cols">
        <div><Field label="Country code"><input v-model="country" class="in" placeholder="Blank if in India, or US, GB…" maxlength="2"></Field></div>
        <div><Field label="SAC code"><input v-model="sac" class="in" placeholder="998314" maxlength="8"></Field></div>
      </div>
    </template>
    <label v-if="id" class="check" style="margin-top: 14px"><input v-model="arch" type="checkbox">Archived — hide from timers and pickers</label>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button v-if="id" class="btn danger ghost" @click="del">Delete</button>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn primary" @click="save">Save Client</button>
    </template>
  </Modal>
</template>
