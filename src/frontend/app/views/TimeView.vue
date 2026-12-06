<script setup lang="ts">
// The timesheet: a day's entries, or the week as a grid of project · task × day.
import { computed, ref, watch } from 'vue';
import type { Entry } from '@shared/types.ts';
import { addDays, dayLabel, DOW, fmtHM, fmtHMS, MON, parseYmd, weekOf } from '@shared/dates.ts';
import { call } from '../../lib/api';
import { money } from '../../lib/format';
import Icon from '../../components/Icon.vue';
import Seg from '../../components/Seg.vue';
import PageTop from '../components/PageTop.vue';
import EntryModal from '../modals/EntryModal.vue';
import { amountOf, confirmDanger, go, isRunning, openModal, store } from '../store';
import { fmtDay } from '../format';

const sel = computed(() => store.time.sel || store.today);
const week = computed(() => weekOf(sel.value, store.weekStart));
const entries = ref<Entry[]>([]);

async function load() {
  const w = week.value;
  entries.value = (await call('entries', { from: w[0], to: w[6] })).entries;
}
watch([() => store.rev, week], load, { immediate: true });

const step = (n: number) => { store.time.sel = addDays(sel.value, store.time.mode === 'day' ? n : 7 * n); };
const title = computed(() => {
  if (store.time.mode === 'day') return dayLabel(sel.value, store.today);
  const ws = parseYmd(week.value[0]), we = parseYmd(week.value[6]);
  return `Week of ${ws.getDate()} ${MON[ws.getMonth()]} – ${we.getDate()} ${MON[we.getMonth()]} ${we.getFullYear()}`;
});
/** an entry's seconds, live while it runs */
const secs = (e: Entry) => (isRunning(e) ? store.running!.seconds : e.seconds);

// the week bar: each day's total, and the week's
const bar = computed(() => {
  const tot: Record<string, number> = {};
  let wk = 0;
  for (const e of entries.value) { const s = secs(e); tot[e.date] = (tot[e.date] || 0) + s; wk += s; }
  return { days: week.value.map((d) => ({ d, label: DOW[parseYmd(d).getDay()] + ' ' + parseYmd(d).getDate(), total: tot[d] || 0 })), week: wk };
});
const pickDay = (d: string) => { store.time.sel = d; store.time.mode = 'day'; };

const dayEntries = computed(() => entries.value.filter((e) => e.date === sel.value));
const newEntry = () => openModal(EntryModal, { date: sel.value });
const edit = (e: Entry) => openModal(EntryModal, { entry: e });
async function del(e: Entry) {
  if (await confirmDanger('Delete this time entry?', `${fmtHM(e.seconds)} on ${e.project} · ${e.task}` + (e.invoice_id ? `. It’s on invoice ${e.invoice_number || ''}, which keeps the amount it was billed for.` : ''))) call('deleteEntry', { id: e.id });
}
const toggle = (e: Entry) => (isRunning(e) ? call('stopTimer') : call('startEntry', { id: e.id }));

// the week grid: project · task rows × days
const grid = computed(() => {
  const rows = new Map<string, { e: Entry; days: Record<string, number>; total: number }>();
  for (const e of entries.value) {
    const k = e.project_id + ':' + e.task_id;
    let r = rows.get(k);
    if (!r) rows.set(k, (r = { e, days: {}, total: 0 }));
    const s = secs(e);
    r.days[e.date] = (r.days[e.date] || 0) + s;
    r.total += s;
  }
  const list = [...rows.values()].sort((a, b) => a.e.client.localeCompare(b.e.client) || a.e.project.localeCompare(b.e.project) || a.e.task.localeCompare(b.e.task));
  const col: Record<string, number> = {};
  let all = 0;
  for (const r of list) { all += r.total; for (const d of week.value) col[d] = (col[d] || 0) + (r.days[d] || 0); }
  return { list, col, all };
});
</script>

<template>
  <PageTop :title="title">
    <template #before>
      <!-- the arrows sit left of the title, so a longer or shorter date never moves them -->
      <button class="iconbtn" title="Previous" @click="step(-1)"><Icon name="left" /></button>
      <button class="iconbtn" title="Next" @click="step(1)"><Icon name="right" /></button>
    </template>
    <button v-if="sel !== store.today" class="btn" @click="store.time.sel = store.today">Today</button>
    <span class="grow"></span>
    <Seg v-model="store.time.mode" :options="[['day', 'Day'], ['week', 'Week']]" />
    <button class="btn primary" @click="newEntry">+ New Entry</button>
  </PageTop>

  <div v-if="!store.cat!.projects.length" class="card empty-note">
    <div>You need a client and a project before you can track time.</div>
    <button class="btn primary" @click="go('clients')">Add a Client</button>
  </div>
  <template v-else>
    <div class="weekbar">
      <div v-for="w in bar.days" :key="w.d" :class="['wd', { sel: w.d === sel && store.time.mode === 'day', today: w.d === store.today, has: w.total }]" @click="pickDay(w.d)">
        <div class="n">{{ w.label }}</div>
        <div class="v">{{ fmtHM(w.total) }}</div>
      </div>
      <div class="wd tot"><div class="n">Week</div><div class="v">{{ fmtHM(bar.week) }}</div></div>
    </div>

    <template v-if="store.time.mode === 'week'">
      <div v-if="!grid.list.length" class="card empty-note">No time this week.</div>
      <div v-else class="card">
        <table class="grid">
          <thead>
            <tr>
              <th>Project / Task</th>
              <th v-for="d in bar.days" :key="d.d" class="r">{{ d.label }}</th>
              <th class="r">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in grid.list" :key="r.e.project_id + ':' + r.e.task_id">
              <td>
                <div class="barcell">
                  <span class="dot" :style="{ background: r.e.color }"></span>
                  <div><div><b>{{ r.e.project }}</b><span class="muted"> · {{ r.e.client }}</span></div><div class="muted">{{ r.e.task }}</div></div>
                </div>
              </td>
              <td v-for="d in week" :key="d" :class="'r' + (r.days[d] ? '' : ' zero')">{{ fmtHM(r.days[d] || 0) }}</td>
              <td class="r"><b>{{ fmtHM(r.total) }}</b></td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td v-for="d in week" :key="d" class="r">{{ fmtHM(grid.col[d] || 0) }}</td>
              <td class="r">{{ fmtHM(grid.all) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>

    <div v-else-if="!dayEntries.length" class="card empty-note">
      <div>No time on this day.</div>
      <button class="btn primary" @click="newEntry">{{ sel === store.today ? 'Start a Timer' : 'Add Time' }}</button>
    </div>
    <div v-else class="card elist">
      <div v-for="e in dayEntries" :key="e.id" :class="['row', { run: isRunning(e) }]" @dblclick="edit(e)">
        <div class="bar" :style="{ background: e.color }"></div>
        <div class="m">
          <div class="p">{{ e.project }} <span class="c">({{ e.client }})</span></div>
          <div class="t">{{ e.task }}<span v-if="e.invoice_id" class="badge grey" style="margin-left: 8px" :title="'Invoiced ' + fmtDay(e.invoice_date)">Invoiced{{ e.invoice_number ? ' · ' + e.invoice_number : '' }}</span></div>
          <div v-if="e.notes" class="nt">{{ e.notes }}</div>
        </div>
        <div class="rowact">
          <button class="lnk" @click="edit(e)">Edit</button>
          <button class="lnk danger" @click="del(e)">Delete</button>
        </div>
        <div class="amt">{{ amountOf(e) ? money(amountOf(e), e.currency) : '' }}</div>
        <div class="tm">{{ isRunning(e) ? fmtHMS(secs(e)) : fmtHM(e.seconds) }}</div>
        <button class="tog" :title="isRunning(e) ? 'Stop timer' : 'Start timer'" @click="toggle(e)"><Icon :name="isRunning(e) ? 'stop' : 'play'" /></button>
      </div>
    </div>
  </template>
</template>
