<script setup lang="ts">
// Stacked bars of hours per day/week/month, one segment per project. Top 7
// projects keep their own color; the rest fold into "Other" (gray) so no
// generated hues ever appear.
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import type { ReportRow, Ymd } from '@shared/types.ts';
import { addDays, dayLabel, fmtHM, MON, parseYmd, weekOf, ymd } from '@shared/dates.ts';
import { store } from '../store';

const props = defineProps<{ rows: ReportRow[]; from: Ymd; to: Ymd }>();

type Series = { id: number | 'other'; name: string; color: string };

// the chart is drawn in real px (no stretched text), so it follows the page's width
const root = ref<HTMLElement | null>(null);
const width = ref(0);
const measure = () => { const m = root.value?.closest('.main'); width.value = m ? m.clientWidth : 0; };
let rz: ReturnType<typeof setTimeout> | undefined;
const onResize = () => { clearTimeout(rz); rz = setTimeout(measure, 150); };
onMounted(() => { measure(); window.addEventListener('resize', onResize); });
onUnmounted(() => { clearTimeout(rz); window.removeEventListener('resize', onResize); });

const H = 240, L = 36, B = 24, T = 8;

const chart = computed(() => {
  const { rows, from, to } = props;
  const cat = store.cat!;
  const span = Math.round((parseYmd(to).getTime() - parseYmd(from).getTime()) / 864e5) + 1;
  const unit = span <= 45 ? 'day' : span <= 190 ? 'week' : 'month';
  const bucketOf = (d: Ymd) => (unit === 'day' ? d : unit === 'week' ? weekOf(d, store.weekStart)[0] : d.slice(0, 7));
  const buckets: string[] = [];
  if (unit === 'day') for (let d = from; d <= to; d = addDays(d, 1)) buckets.push(d);
  else if (unit === 'week') for (let d = weekOf(from, store.weekStart)[0]; d <= to; d = addDays(d, 7)) buckets.push(d);
  else { const s = parseYmd(from); for (let x = new Date(s.getFullYear(), s.getMonth(), 1); ymd(x) <= to; x.setMonth(x.getMonth() + 1)) buckets.push(ymd(x).slice(0, 7)); }

  const projTot: Record<number, number> = {};
  for (const r of rows) projTot[r.project_id] = (projTot[r.project_id] || 0) + r.seconds;
  const ranked = Object.keys(projTot).map(Number).sort((a, b) => projTot[b] - projTot[a]);
  const keep = ranked.length > 8 ? ranked.slice(0, 7) : ranked;
  const series: Series[] = keep.map((id) => ({ id, name: cat.byProject[id]?.name || '?', color: cat.byProject[id]?.color || '#888' }));
  if (ranked.length > keep.length) series.push({ id: 'other', name: 'Other', color: '#8b9096' });
  const sid = (pid: number) => (keep.includes(pid) ? pid : 'other');

  const data = new Map<string, Record<string, number>>(buckets.map((b) => [b, {}]));
  for (const r of rows) { const b = data.get(bucketOf(r.date)); if (b) b[sid(r.project_id)] = (b[sid(r.project_id)] || 0) + r.seconds; }

  const W = Math.max(480, width.value - 56 - 38);
  const maxH = Math.max(1, ...[...data.values()].map((b) => Object.values(b).reduce((a, s) => a + s, 0) / 3600));
  const step = maxH <= 4 ? 1 : maxH <= 10 ? 2 : maxH <= 25 ? 5 : maxH <= 60 ? 10 : maxH <= 120 ? 20 : 50;
  const top = Math.ceil(maxH / step) * step;
  const y = (hrs: number) => T + (H - T - B) * (1 - hrs / top);
  const slot = (W - L) / buckets.length;
  const bw = Math.max(3, Math.min(34, slot * 0.66));
  const ticks: { y: number; label: string; dash: string }[] = [];
  for (let v = 0; v <= top; v += step) ticks.push({ y: y(v), label: v + 'h', dash: v ? '2 3' : '' });
  const every = Math.ceil(buckets.length / 14);
  const bucketLabel = (b: string) => {
    if (unit === 'month') return MON[Number(b.slice(5, 7)) - 1] + (b.slice(5, 7) === '01' ? ' ' + b.slice(0, 4) : '');
    const d = parseYmd(b); return d.getDate() + ' ' + MON[d.getMonth()];
  };

  const bars = buckets.map((b, i) => {
    const cx = L + slot * i + slot / 2, x = cx - bw / 2;
    const vals = data.get(b)!;
    let acc = 0;
    const segs = series.filter((se) => vals[se.id]);
    const paths = segs.map((se, j) => {
      const hrs = vals[se.id] / 3600;
      const y0 = y(acc), y1 = y(acc + hrs);
      const hgt = Math.max(0, y0 - y1 - (j < segs.length - 1 ? 2 : 0));   // 2px surface gap between segments
      const isTop = j === segs.length - 1, r = Math.min(4, bw / 2, hgt);
      const yy = y0 - hgt;
      acc += hrs;
      return {
        fill: se.color,
        d: isTop
          ? `M${x},${y0} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${y0} Z`
          : `M${x},${y0} V${yy} H${x + bw} V${y0} Z`,
      };
    });
    return {
      b, cx, paths, slotX: L + slot * i,
      label: i % every === 0 ? bucketLabel(b) : null,
      tipTitle: unit === 'week' ? 'Week of ' + bucketLabel(b) : unit === 'day' ? dayLabel(b, store.today) : bucketLabel(b),
      tipItems: segs.map((se) => [se, vals[se.id]] as [Series, number]).reverse(),
    };
  });
  return { unit, series, W, ticks, bars, slot };
});

// the hover tooltip: the bucket's projects, top segment first
const tipEl = ref<HTMLElement | null>(null);
const tip = ref<{ title: string; items: [Series, number][]; total: number } | null>(null);
const tipPos = ref({ left: '0px', top: '0px' });
async function showTip(ev: PointerEvent, title: string, items: [Series, number][]) {
  tip.value = { title, items, total: items.reduce((a, [, v]) => a + v, 0) };
  await nextTick();
  const t = tipEl.value;
  if (!t) return;
  const r = t.getBoundingClientRect();
  let x = ev.clientX + 14, yy = ev.clientY + 14;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
  if (yy + r.height > innerHeight - 8) yy = ev.clientY - r.height - 14;
  tipPos.value = { left: x + 'px', top: yy + 'px' };
}
const hideTip = () => { tip.value = null; };
onUnmounted(hideTip);
</script>

<template>
  <div ref="root" class="card panel">
    <div class="panel-h"><h2>Hours per {{ chart.unit }} by project</h2></div>
    <div v-if="chart.series.length > 1" class="legend">
      <span v-for="se in chart.series" :key="se.id"><i :style="{ background: se.color }"></i>{{ se.name }}</span>
    </div>
    <svg class="chart" :viewBox="`0 0 ${chart.W} ${H}`" :width="chart.W" :height="H">
      <g class="grid">
        <line v-for="t in chart.ticks" :key="t.label" :x1="L" :x2="chart.W" :y1="t.y" :y2="t.y" :stroke-dasharray="t.dash" />
      </g>
      <!-- hit target bigger than the mark -->
      <rect v-for="bar in chart.bars" :key="'hit' + bar.b" class="hit" :x="bar.slotX" :y="T" :width="chart.slot" :height="H - T - B" rx="4"
        @pointermove="showTip($event, bar.tipTitle, bar.tipItems)" @pointerleave="hideTip" />
      <template v-for="bar in chart.bars" :key="bar.b">
        <path v-for="(p, j) in bar.paths" :key="j" :d="p.d" :fill="p.fill" pointer-events="none" />
      </template>
      <g class="axis">
        <text v-for="t in chart.ticks" :key="t.label" :x="L - 8" :y="t.y + 4" text-anchor="end">{{ t.label }}</text>
        <template v-for="bar in chart.bars" :key="bar.b"><text v-if="bar.label" :x="bar.cx" :y="H - 6" text-anchor="middle">{{ bar.label }}</text></template>
      </g>
    </svg>
  </div>
  <Teleport to="body">
    <div v-if="tip" ref="tipEl" class="tip" :style="{ display: 'block', ...tipPos }">
      <div class="th">{{ tip.title }}</div>
      <template v-if="tip.items.length">
        <div v-for="[se, v] in tip.items" :key="se.id" class="tr">
          <span class="k"><span class="dot" :style="{ background: se.color }"></span>{{ se.name }}</span><span>{{ fmtHM(v) }}</span>
        </div>
      </template>
      <div v-else class="muted">No time</div>
      <div v-if="tip.items.length > 1" class="tr tt"><span>Total</span><span>{{ fmtHM(tip.total) }}</span></div>
    </div>
  </Teleport>
</template>
