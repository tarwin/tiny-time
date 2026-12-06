<script setup lang="ts">
// Reports: hours and amounts over a range, filtered by client, project and
// whether it's been invoiced; a chart, a breakdown and a billing summary.
import { computed, ref, watch } from 'vue';
import type { ReportRow, Ymd } from '@shared/types.ts';
import { addDays, fmtHM, fmtHours, parseYmd, weekOf, ymd } from '@shared/dates.ts';
import { call } from '../../lib/api';
import { money, termsLabel } from '../../lib/format';
import Icon from '../../components/Icon.vue';
import Seg from '../../components/Seg.vue';
import PageTop from '../components/PageTop.vue';
import TimeChart from '../components/TimeChart.vue';
import { harvestExport } from '../harvest';
import { store, type ReportPreset } from '../store';

type Preset = ReportPreset;
const PRESETS: [Preset, string][] = [['week', 'This Week'], ['lastweek', 'Last Week'], ['last30', 'Last 30 Days'], ['month', 'This Month'], ['lastmonth', 'Last Month'],
  ['quarter', 'This Quarter'], ['year', 'This Year'], ['last12', 'Last 12 Months'], ['all', 'All Time'], ['custom', 'Custom…']];
const R = store.rep;
const preset = computed<Preset>({ get: () => R.preset, set: (v) => { R.preset = v; } });

function presetRange(p: Preset): [Ymd, Ymd] {
  const today = store.today;
  const t = parseYmd(today), y = t.getFullYear(), mo = t.getMonth();
  const w = weekOf(today, store.weekStart);
  switch (p) {
    case 'week': return [w[0], w[6]];
    case 'lastweek': return [addDays(w[0], -7), addDays(w[6], -7)];
    case 'last30': return [addDays(today, -29), today];
    case 'month': return [ymd(new Date(y, mo, 1)), ymd(new Date(y, mo + 1, 0))];
    case 'lastmonth': return [ymd(new Date(y, mo - 1, 1)), ymd(new Date(y, mo, 0))];
    case 'quarter': { const q = Math.floor(mo / 3) * 3; return [ymd(new Date(y, q, 1)), ymd(new Date(y, q + 3, 0))]; }
    case 'year': return [ymd(new Date(y, 0, 1)), ymd(new Date(y, 11, 31))];
    case 'last12': return [ymd(new Date(y, mo - 11, 1)), ymd(new Date(y, mo + 1, 0))];
    case 'all': return ['0000-01-01', today];   // narrowed to the first entry once the rows are in
  }
  return [R.from || ymd(new Date(y, mo, 1)), R.to || today];
}

const filter = () => ({ client_id: R.client || null, project_id: R.project || null, invoiced: R.invoiced || null });
const range = computed(() => presetRange(preset.value).join('|'));
const res = ref<{ rows: ReportRow[]; from: Ymd; to: Ymd } | null>(null);
let seq = 0;
async function load() {
  const n = ++seq;
  let [from, to] = presetRange(preset.value);
  const rows = (await call('report', { from, to, ...filter() })).rows;
  if (n !== seq) return;
  if (preset.value === 'all') {        // rows come sorted by date
    from = rows.length ? rows[0].date : store.today;
    if (rows.length && rows[rows.length - 1].date > to) to = rows[rows.length - 1].date;
  }
  R.from = from; R.to = to;
  res.value = { rows, from, to };
}
watch([() => store.rev, range, () => R.client, () => R.project, () => R.invoiced], load, { immediate: true });

const setDate = (k: 'from' | 'to', e: Event) => { preset.value = 'custom'; R[k] = (e.target as HTMLInputElement).value; };
const projects = computed(() => store.cat!.projects.filter((p) => !R.client || String(p.client_id) === String(R.client)));
const sel = () => ({ from: res.value!.from, to: res.value!.to, ...filter() });
async function exportCSV() { const p = await call('exportCSV', sel()); if (p) tiny.notify('Exported', p); }

// enrich rows
type Row = ReportRow & { hours: number; amount: number; currency: string };
const rows = computed<Row[]>(() => (res.value ? res.value.rows : []).map((r) => {
  const t = store.cat!.byTask[r.task_id], c = store.cat!.byClient[r.client_id];
  const rate = r.rate != null ? r.rate : t ? t.rate : 0, hours = r.seconds / 3600;
  return { ...r, rate, hours, amount: hours * rate, currency: c ? c.currency : 'USD' };
}));
const totalSec = computed(() => rows.value.reduce((a, r) => a + r.seconds, 0));

// hero tiles
const tiles = computed(() => {
  const list = rows.value, total = totalSec.value;
  const days = new Set(list.map((r) => r.date)).size;
  const byCur: Record<string, number> = {};
  for (const r of list) byCur[r.currency] = (byCur[r.currency] || 0) + r.amount;
  const curs = Object.entries(byCur).sort((a, b) => b[1] - a[1]);
  const billableSec = list.filter((r) => r.rate > 0).reduce((a, r) => a + r.seconds, 0);
  return [
    ['Total hours', fmtHours(total), fmtHM(total) + ' h:mm'],
    ['Billable amount', curs.length ? money(curs[0][1], curs[0][0]) : '—', curs.slice(1).map(([c, v]) => money(v, c)).join(' · ') || (curs.length ? 'before discount & tax' : '')],
    ['Billable hours', fmtHours(billableSec), total ? Math.round((billableSec / total) * 100) + '% of tracked time' : ''],
    ['Average per day worked', fmtHours(days ? total / days : 0), days + ' day' + (days === 1 ? '' : 's') + ' with time'],
  ];
});

// breakdown
const breakdown = computed(() => {
  const by = R.by, cat = store.cat!;
  const groups = new Map<number, { key: number; seconds: number; amounts: Record<string, number> }>();
  for (const r of rows.value) {
    const key = by === 'client' ? r.client_id : by === 'task' ? r.task_id : r.project_id;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, seconds: 0, amounts: {} }));
    g.seconds += r.seconds; g.amounts[r.currency] = (g.amounts[r.currency] || 0) + r.amount;
  }
  const list = [...groups.values()].sort((a, b) => b.seconds - a.seconds);
  const maxS = list[0] ? list[0].seconds : 1;
  const label = (key: number): [string, string | null | undefined, string] => {
    if (by === 'client') return [cat.byClient[key]?.name || '?', null, '#888'];
    if (by === 'task') return [cat.byTask[key]?.name || '?', null, 'var(--accent)'];
    const p = cat.byProject[key]; return [p?.name || '?', p ? cat.byClient[p.client_id]?.name : undefined, p?.color || '#888'];
  };
  return list.map((g) => {
    const [name, sub, color] = label(g.key);
    return { ...g, name, sub, color, pct: (g.seconds / maxS) * 100,
      amount: Object.entries(g.amounts).filter(([, v]) => v > 0).map(([c, v]) => money(v, c)).join(' + ') };
  });
});

// billing summary per client — applies each client's discount and tax
const billing = computed(() => {
  const perClient = new Map<number, { seconds: number; sub: number }>();
  for (const r of rows.value) {
    let p = perClient.get(r.client_id);
    if (!p) perClient.set(r.client_id, (p = { seconds: 0, sub: 0 }));
    p.seconds += r.seconds; p.sub += r.amount;
  }
  return [...perClient.entries()].sort((a, b) => b[1].sub - a[1].sub).map(([cid, p]) => {
    const c = store.cat!.byClient[cid] || { name: '?', currency: 'USD', discount_pct: 0, tax_pct: 0, terms_days: 30 };
    const disc = p.sub * (c.discount_pct / 100), taxed = (p.sub - disc) * (c.tax_pct / 100), total = p.sub - disc + taxed;
    return { cid, c, p, disc, taxed, total };
  });
});
</script>

<template>
  <!-- filters — one row above the charts -->
  <PageTop title="Reports">
    <select v-model="preset" class="in sm">
      <option v-for="[v, l] in PRESETS" :key="v" :value="v">{{ l }}</option>
    </select>
    <template v-if="res">
      <input class="in sm" type="date" :value="res.from" @change="setDate('from', $event)" />
      <span class="muted">→</span>
      <input class="in sm" type="date" :value="res.to" @change="setDate('to', $event)" />
    </template>
    <select v-model="R.client" class="in sm" @change="R.project = ''">
      <option value="">All clients</option>
      <option v-for="c in store.cat!.clients" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
    </select>
    <select v-model="R.project" class="in sm">
      <option value="">All projects</option>
      <option v-for="p in projects" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
    </select>
    <select v-model="R.invoiced" class="in sm">
      <option value="">Invoiced or not</option>
      <option value="no">Not invoiced</option>
      <option value="yes">Invoiced</option>
    </select>
    <span class="grow"></span>
    <button class="btn" :disabled="!res" @click="exportCSV"><Icon name="download" />Export CSV</button>
    <button class="btn" title="The columns of Harvest’s Detailed time export" :disabled="!res" @click="harvestExport(sel())"><Icon name="download" />Harvest CSV</button>
  </PageTop>

  <template v-if="res">
    <div v-if="!rows.length" class="card empty-note">No time tracked in this range.</div>
    <template v-else>
      <div class="tiles">
        <div v-for="[l, v, s] in tiles" :key="l" class="card tile"><div class="l">{{ l }}</div><div class="v">{{ v }}</div><div class="s">{{ s || ' ' }}</div></div>
      </div>

      <!-- hours over time, stacked by project -->
      <TimeChart :rows="rows" :from="res.from" :to="res.to" />

      <div class="card panel">
        <div class="panel-h"><h2>Breakdown</h2><Seg v-model="R.by" :options="[['client', 'Clients'], ['project', 'Projects'], ['task', 'Tasks']]" /></div>
        <table class="grid">
          <thead>
            <tr><th>{{ R.by === 'client' ? 'Client' : R.by === 'task' ? 'Task' : 'Project' }}</th><th style="width: 38%"></th><th class="r">Hours</th><th class="r">%</th><th class="r">Amount</th></tr>
          </thead>
          <tbody>
            <tr v-for="g in breakdown" :key="g.key">
              <td><div class="barcell"><span v-if="R.by === 'project'" class="dot" :style="{ background: g.color }"></span><div>{{ g.name }}<span v-if="g.sub" class="muted"> · {{ g.sub }}</span></div></div></td>
              <td><div class="barcell"><div class="track"><div class="fill" :style="{ width: g.pct + '%', background: R.by === 'project' ? g.color : 'var(--accent)' }"></div></div></div></td>
              <td class="r">{{ fmtHours(g.seconds) }}</td>
              <td class="r muted">{{ Math.round((g.seconds / totalSec) * 100) + '%' }}</td>
              <td class="r"><template v-if="g.amount">{{ g.amount }}</template><span v-else class="muted">—</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card panel">
        <div class="panel-h"><h2>Billing summary</h2><span class="muted">Uses each client’s currency, discount, tax and terms</span></div>
        <table class="grid">
          <thead>
            <tr><th v-for="(t, i) in ['Client', 'Hours', 'Subtotal', 'Discount', 'Tax', 'Total', 'Terms']" :key="t" :class="i && i < 6 ? 'r' : ''">{{ t }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="{ cid, c, p, disc, taxed, total } in billing" :key="cid">
              <td>{{ c.name }}</td>
              <td class="r">{{ fmtHours(p.seconds) }}</td>
              <td class="r">{{ money(p.sub, c.currency) }}</td>
              <td :class="'r' + (disc ? '' : ' zero')">{{ disc ? '−' + money(disc, c.currency) + ` (${c.discount_pct}%)` : '—' }}</td>
              <td :class="'r' + (taxed ? '' : ' zero')">{{ taxed ? money(taxed, c.currency) + ` (${c.tax_pct}%)` : '—' }}</td>
              <td class="r"><b>{{ money(total, c.currency) }}</b></td>
              <td class="muted">{{ termsLabel(c.terms_days) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>
