<script setup lang="ts">
// You, as your invoices show you. Each field saves when you leave it.
import { computed } from 'vue';
import type { Business, CountryCode, InvoiceStyle, Paper } from '@shared/types.ts';
import { COUNTRIES, countryOf } from '@shared/countries.ts';
import { call, errMsg } from '../../lib/api';
import { store } from '../store';
import Field from './Field.vue';

const props = defineProps<{ b: Business }>();
const C = computed(() => countryOf(props.b.country));
const COUNTRY_LIST = (Object.entries(COUNTRIES) as [CountryCode, (typeof COUNTRIES)[CountryCode]][])
  .sort((x, y) => (x[0] === '' ? 1 : y[0] === '' ? -1 : x[1].name.localeCompare(y[1].name)));
const STYLE_OPTIONS: [InvoiceStyle, string][] = [['', 'Classic'], ['minimal', 'Minimal'], ['bold', 'Bold'], ['elegant', 'Elegant'], ['compact', 'Compact (for long invoices)']];

const val = (e: Event) => (e.target as HTMLInputElement).value;
const setB = (patch: Partial<Business>) => call('setPrefs', { business: patch }).then((x) => { Object.assign(props.b, x.business); store.india = !!x.india; });
async function chooseLogo() {
  try { const l = await call('chooseLogo'); if (l) props.b.logo = l; } catch (x) { tiny.dialog.alert('Couldn’t use that image', { detail: errMsg(x) }); }
}
const openStyle = () => call('openInvoiceStyle');
</script>

<template>
  <div>
    <div class="cols">
      <div>
        <Field label="Country">
          <select class="in" @change="setB({ country: val($event) as CountryCode })">
            <option v-for="[code, c] in COUNTRY_LIST" :key="code" :value="code" :selected="code === (b.country || '')">{{ c.name }}</option>
          </select>
        </Field>
      </div>
      <div>
        <Field label="Paper">
          <select class="in" @change="setB({ paper: val($event) as Paper | '' })">
            <option value="" :selected="!b.paper">Usual for {{ C.name === 'Somewhere else' ? 'your country' : C.name }} ({{ ['US', 'CA'].includes(b.country) ? 'US Letter' : 'A4' }})</option>
            <option value="a4" :selected="b.paper === 'a4'">A4</option>
            <option value="letter" :selected="b.paper === 'letter'">US Letter</option>
          </select>
        </Field>
      </div>
    </div>
    <div v-if="b.country === 'IN'" class="hint">GST invoice numbers, the April–March year and GST details on clients. See Billing from India in the help.</div>
    <div class="cols">
      <div><Field label="Name"><input class="in" :value="b.name || ''" placeholder="Your name or business name" @change="setB({ name: val($event) })"></Field></div>
      <div><Field :label="C.idLabel"><input class="in" :value="b.tax_id || ''" :placeholder="b.country === 'US' ? 'Optional. Never your SSN' : 'Optional'" @change="setB({ tax_id: val($event) })"></Field></div>
    </div>
    <div v-if="b.country === 'AU'" class="hint">Put your ABN on every invoice. Without it, a business paying you may have to withhold tax.</div>
    <label v-if="C.reg" class="check">
      <input type="checkbox" :checked="!!b.registered" @change="setB({ registered: ($event.target as HTMLInputElement).checked })">{{ C.reg }}<span class="muted">{{ C.title !== 'Invoice' ? ` (invoices are titled “${C.title}”)` : '' }}</span>
    </label>
    <Field label="Address and contact"><textarea class="in" rows="3" :placeholder="'Street, city\nyou@example.com · phone'" :value="b.from || ''" @change="setB({ from: val($event) })"></textarea></Field>
    <Field label="How to pay you" hint="Shown until the invoice is paid."><textarea class="in" rows="3" :placeholder="'Bank, BSB and account, IBAN, or a payment link\nPlease use {number} as the reference.'" :value="b.payment || ''" @change="setB({ payment: val($event) })"></textarea></Field>
    <Field label="Footer"><textarea class="in" rows="1" placeholder="Thank you for your business!" :value="b.footer || ''" @change="setB({ footer: val($event) })"></textarea></Field>
    <div class="hint">In these boxes, {number}, {date}, {due_date}, {total}, {client}, {project} and {period} fill in from the invoice. **Bold** works, and links and email addresses can be clicked in the PDF.</div>
    <label class="f">Logo</label>
    <div class="line">
      <img v-if="b.logo" :src="b.logo" alt="" style="max-height: 36px; max-width: 140px; background: #fff; border-radius: 4px; padding: 3px">
      <span v-else class="muted">No logo</span>
      <button class="btn" @click="chooseLogo">{{ b.logo ? 'Change…' : 'Choose…' }}</button>
      <button v-if="b.logo" class="btn ghost" @click="setB({ logo: '' })">Remove</button>
    </div>
    <label class="f">Style</label>
    <div class="line">
      <select class="in" @change="setB({ style: val($event) as InvoiceStyle })">
        <option v-for="[v, l] in STYLE_OPTIONS" :key="v" :value="v" :selected="(b.style || '') === v">{{ l }}</option>
      </select>
      <button class="btn" title="See each style on your latest invoice, and write your own CSS" @click="openStyle">Preview &amp; CSS…</button>
    </div>
    <div v-if="b.custom_css" class="hint">Plus your own CSS, in Preview &amp; CSS….</div>
  </div>
</template>
