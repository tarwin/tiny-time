<script setup lang="ts">
// The sheet. Every decision about what's on it is in invoiceModel (shared/
// invoice.ts); this only lays it out. Its class names are a promise to
// anyone's own CSS (the guide and the starter invoice-style.css list them):
// rename one and someone's invoice breaks.
import { computed } from 'vue';
import { inkOn, invoiceModel, STYLES } from '@shared/invoice.ts';
import { fmtDate } from '@shared/dates.ts';
import type { InvoiceView } from '@shared/types.ts';
import { money } from '../lib/format';
import Rich from './Rich.vue';

const props = defineProps<{ doc: InvoiceView; accent: string }>();
const m = (x: number) => money(x, props.doc.invoice.currency);
const v = computed(() => invoiceModel(props.doc, m));
const b = computed(() => props.doc.business);
const inv = computed(() => props.doc.invoice);
const cl = computed(() => props.doc.client);
const style = computed(() => ((STYLES as readonly string[]).includes(b.value.style) ? b.value.style : 'classic'));
const vars = computed(() => ({
  '--pw': v.value.paper.w + 'px',
  '--ph': v.value.paper.h + 'px',
  '--ink-accent': inkOn(props.accent),
}));
</script>

<template>
  <div :class="'sheet style-' + style" :data-country="v.country || 'other'" :data-status="inv.status || 'draft'" :style="vars">
    <div class="hd">
      <div class="from">
        <img v-if="b.logo" class="logo" :src="b.logo" alt="">
        <div v-if="b.name" class="bname">{{ b.name }}</div>
        <Rich v-if="b.from" :text="b.from" :vars="v.vars" cls="address" />
        <div v-if="v.idLine" class="taxid">{{ v.idLine }}</div>
      </div>
      <div class="meta">
        <div class="title">{{ v.title }}</div>
        <div class="kv">
          <template v-if="inv.number"><span class="k">Number</span><span class="v number">{{ inv.number }}</span></template>
          <span class="k">{{ v.issuedLabel }}</span><span class="v date">{{ fmtDate(inv.date, v.us) }}</span>
          <template v-if="v.due"><span class="k">Due</span><span class="v due">{{ v.due }}</span></template>
          <template v-if="v.place"><span class="k">Place of supply</span><span class="v place">{{ v.place }}</span></template>
        </div>
        <div v-if="v.paid" class="stamp">PAID</div>
      </div>
    </div>
    <div class="to">
      <div class="billto">
        <div class="lab">Bill to</div>
        <div class="cname">{{ cl.name }}</div>
        <div v-if="cl.address" class="pre address">{{ cl.address }}</div>
        <div v-if="v.clientId" class="taxid">{{ v.clientId }}</div>
        <div v-if="v.clientState" class="state">{{ v.clientState }}</div>
      </div>
      <div v-if="inv.project || inv.period" class="job">
        <div class="lab">{{ inv.project ? 'Project' : 'Period' }}</div>
        <div v-if="inv.project" class="cname">{{ inv.project }}</div>
        <div v-if="inv.period" class="period">{{ inv.period }}</div>
      </div>
    </div>
    <table class="lines">
      <thead>
        <tr>
          <th class="desc">Description</th>
          <th v-if="v.sac" class="r sac">SAC</th>
          <th class="r hours">Hours</th>
          <th class="r rate">Rate</th>
          <th class="r amount">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(l, i) in doc.lines" :key="i" :class="l.hours != null ? 'time' : 'other'">
          <td class="desc">{{ l.description }}<div v-if="l.period" class="sub">{{ l.period }}</div></td>
          <td v-if="v.sac" class="r sac">{{ l.hours != null ? v.sac : '' }}</td>
          <td class="r hours">{{ l.hours != null ? l.hours.toFixed(2) : '' }}</td>
          <td class="r rate">{{ l.rate != null ? m(l.rate) : '' }}</td>
          <td class="r amount">{{ m(l.amount) }}</td>
        </tr>
      </tbody>
    </table>
    <div class="totals">
      <div v-if="v.netLabel" class="row subtotal"><span>{{ v.netLabel }}</span><span>{{ m(doc.net) }}</span></div>
      <div v-for="([k, x], i) in v.taxRows" :key="i" class="row tax"><span>{{ k }}</span><span>{{ m(x) }}</span></div>
      <div class="row grand"><span>Total {{ inv.currency }}</span><span>{{ m(doc.total) }}</span></div>
      <div v-if="v.paid" class="row paid"><span>{{ inv.paid_on ? 'Paid ' + fmtDate(inv.paid_on, v.us) : 'Paid' }}</span><span>{{ m(doc.total) }}</span></div>
    </div>
    <div v-if="v.endorse" class="endorse">{{ v.endorse }}</div>
    <div class="blocks">
      <div v-if="inv.notes" class="notes"><div class="lab">Notes</div><Rich :text="inv.notes" :vars="v.vars" /></div>
      <div v-if="v.showPayment" class="payment"><div class="lab">How to pay</div><Rich :text="b.payment" :vars="v.vars" /></div>
    </div>
    <div v-if="v.signatory" class="sign"><div>For {{ b.name || '' }}</div><div class="line">Authorised signatory</div></div>
    <div class="grow"></div>
    <div v-if="b.footer" class="foot"><Rich :text="b.footer" :vars="v.vars" /></div>
  </div>
</template>
