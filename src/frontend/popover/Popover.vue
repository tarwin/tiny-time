<script setup lang="ts">
// The day view that drops from the tray. A thin renderer: every action is a
// backend call, then the snapshot reloads. The backend pushes 'tick' each
// second while a timer runs, and 'changed' after any change (from here, the
// app window, the tray or a hotkey).
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import type { Entry, PopAnchor, PopSnapshot } from '@shared/types.ts';
import type { Events } from '@shared/api.ts';
import { addDays, dayLabel, DOW, fmtHM, fmtHMS, parseDuration, parseYmd } from '@shared/dates.ts';
import { call, errMsg, on } from '../lib/api';
import { applyTheme } from '../lib/theme';
import { keyLabel, mod } from '../lib/platform';
import Icon from '../components/Icon.vue';
import ProjectSelect from '../components/ProjectSelect.vue';
import TaskSelect from '../components/TaskSelect.vue';

const data = ref<PopSnapshot | null>(null);
const sel = ref('');
let runBase = 0;                     // running seconds when the snapshot loaded (for live deltas)

async function load(date?: string) {
  const d = await call('popState', { date: date || sel.value || null });
  data.value = d;
  sel.value = d.selDate;
  runBase = d.running ? d.running.seconds : 0;
}
const runDelta = () => (data.value?.running ? data.value.running.seconds - runBase : 0);
const isRunning = (e: Entry) => data.value?.running?.id === e.id;
/** an entry's seconds, live while it runs */
const secondsOf = (e: Entry) => (isRunning(e) ? data.value!.running!.seconds : e.seconds);

const week = computed(() => {
  const d = data.value;
  if (!d) return [];
  return d.week.map((w) => {
    const total = w.total + (d.running && d.running.date === w.date ? runDelta() : 0);
    return { ...w, total, dow: DOW[parseYmd(w.date).getDay()].slice(0, 2) };
  });
});
const dayTotal = computed(() => {
  const d = data.value;
  if (!d) return 0;
  return d.entries.reduce((a, e) => a + secondsOf(e), 0);
});

// ── the entry sheet ──────────────────────────────────────────────────────────
const sheet = reactive({ open: false, editing: null as Entry | null, project: null as number | null, task: null as number | null, notes: '', dur: '', err: '' });
// notes or duration first: Settings › General. Set by function refs, as a plain
// ref inside the v-for would collect an array
const order = computed(() => (data.value?.entryFirst === 'duration' ? ['duration', 'notes'] : ['notes', 'duration']));
let notesEl: HTMLTextAreaElement | null = null;
let durEl: HTMLInputElement | null = null;
const setNotesEl = (el: unknown) => { notesEl = el as HTMLTextAreaElement | null; };
const setDurEl = (el: unknown) => { durEl = el as HTMLInputElement | null; };
const projectEl = ref<InstanceType<typeof ProjectSelect>>();
const sheetRunning = computed(() => !!sheet.editing && isRunning(sheet.editing));
const saveLabel = computed(() => (!sheet.editing && !sheet.dur.trim() ? 'Start Timer' : 'Save Entry'));

function openSheet(e?: Entry) {
  closePops();
  const d = data.value!;
  // new entries default to the last-used project and task
  const last = d.entries[0];
  sheet.editing = e || null;
  sheet.project = e ? e.project_id : last ? last.project_id : null;
  sheet.task = e ? e.task_id : last ? last.task_id : null;
  sheet.notes = e ? e.notes : '';
  sheet.dur = e ? (isRunning(e) ? fmtHMS(e.seconds) : fmtHM(e.seconds)) : '';
  sheet.err = '';
  sheet.open = true;
  setTimeout(() => {
    // a running entry's duration is disabled, so start in its notes
    if (sheet.project) (order.value[0] === 'duration' && !sheetRunning.value ? durEl : notesEl)?.focus();
    else (projectEl.value?.$el as HTMLSelectElement | undefined)?.focus();
  }, 60);
}
function closeSheet() { sheet.open = false; sheet.editing = null; }

async function save() {
  const d = data.value!;
  if (!sheet.project) { sheet.err = 'Choose a project.'; return; }
  if (!sheet.task) { sheet.err = 'This project has no tasks — add some in the dashboard.'; return; }
  const running = sheetRunning.value;
  let seconds = 0;
  const raw = sheet.dur.trim();
  if (raw && !running) {
    const s = parseDuration(raw);
    if (s == null) { sheet.err = 'Try a duration like 1:30, 1.5 or 90m.'; return; }
    seconds = s;
  } else if (running) seconds = d.running!.seconds;
  const payload = { project_id: sheet.project, task_id: sheet.task, notes: sheet.notes, date: sheet.editing ? sheet.editing.date : sel.value, seconds };
  try {
    if (sheet.editing) await call('saveEntry', { ...payload, id: sheet.editing.id });
    else await call('saveEntry', { ...payload, start: !raw });
    closeSheet();
  } catch (err) { sheet.err = errMsg(err); }
}
async function del() {
  if (!sheet.editing) return;
  await call('deleteEntry', { id: sheet.editing.id });
  closeSheet();
}

const newEntry = () => { if (data.value?.empty) call('openApp', { view: 'clients' }); else openSheet(); };
const toggle = (e: Entry) => (isRunning(e) ? call('stopTimer') : call('startEntry', { id: e.id }));

// ── in-card pops: the menu, an entry's context menu, the summary ────────────
type Pop = { kind: 'gear' } | { kind: 'ctx'; entry: Entry } | { kind: 'summary' };
const pop = ref<Pop | null>(null);
const popStyle = ref<Record<string, string>>({});
const popEl = ref<HTMLElement>();
const cardEl = ref<HTMLElement>();
function closePops() { pop.value = null; }
async function openPop(p: Pop, place: (r: DOMRect) => { x: number; y: number }) {
  pop.value = p;
  popStyle.value = { visibility: 'hidden' };
  await nextTick();
  const r = popEl.value!.getBoundingClientRect(), card = cardEl.value!.getBoundingClientRect();
  const { x, y } = place(r);
  popStyle.value = {
    left: Math.max(8, Math.min(x - card.left, card.width - r.width - 8)) + 'px',
    top: Math.max(8, Math.min(y - card.top, card.height - r.height - 8)) + 'px',
  };
}
const rectOf = (ev: MouseEvent) => (ev.currentTarget as HTMLElement).getBoundingClientRect();
function openGear(ev: MouseEvent) { const a = rectOf(ev); openPop({ kind: 'gear' }, (r) => ({ x: a.right - r.width, y: a.top - r.height - 6 })); }
function openSummary(ev: MouseEvent) { const a = rectOf(ev); openPop({ kind: 'summary' }, (r) => ({ x: a.right - r.width + 4, y: a.bottom + 6 })); }
function openContext(ev: MouseEvent, entry: Entry) { openPop({ kind: 'ctx', entry }, () => ({ x: ev.clientX, y: ev.clientY })); }
const ctxEntry = computed(() => (pop.value?.kind === 'ctx' ? pop.value.entry : null));
const act = (fn: () => unknown) => { closePops(); fn(); };
const duplicate = (e: Entry) => call('saveEntry', { project_id: e.project_id, task_id: e.task_id, notes: e.notes, date: e.date, seconds: e.seconds });
const summary = computed(() => {
  const d = data.value!;
  const delta = runDelta();
  const todayAdd = d.running && d.running.date === d.today ? delta : 0;
  return [['Today', d.summary.today + todayAdd], ['This Week', d.summary.week + delta], ['This Month', d.summary.month + delta]] as const;
});

// ── tear-off ─────────────────────────────────────────────────────────────────
// Drag the header past a few px and the popover "tears": traffic lights
// appear and, on release, it becomes a plain window. Drag it back near its
// spot under the tray (the pointer pokes out to say so) and release to snap
// home. We move the window ourselves (pointer capture + setPosition) so we
// know exactly where it was let go.
const detached = ref(false);
let anchor: PopAnchor | null = null;
let drag: { sx: number; sy: number; ox: number; oy: number; x: number; y: number; w: number; h: number; moved: boolean } | null = null;
const NEAR_Y = 44, NEAR_X = 140;
const nearAnchor = (x: number, y: number) => !!anchor && Math.abs(y - anchor.y) < NEAR_Y && Math.abs(x - anchor.x) < NEAR_X;
const body = document.body.classList;

// side 'down' = the popover opened ABOVE a bottom tray (Windows taskbar)
function setAnchor(a: PopAnchor) {
  anchor = a;
  document.documentElement.style.setProperty('--ptr', String(a.pointer));
  body.toggle('ptr-down', a.side === 'down');
}
function setMode(on: boolean) {
  detached.value = !!on;
  body.toggle('detached', detached.value);
  body.remove('torn', 'will-attach');
}

const onButton = (e: Event) => !!(e.target as Element).closest('button');
async function dragStart(e: PointerEvent) {
  if (e.button !== 0 || onButton(e)) return;
  const sx = e.screenX, sy = e.screenY;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  try {
    const st = await tiny.win.getState();
    drag = st ? { sx, sy, ox: st.x, oy: st.y, x: st.x, y: st.y, w: st.width, h: st.height, moved: false } : null;
  } catch { drag = null; }
}
function dragMove(e: PointerEvent) {
  if (!drag) return;
  drag.x = drag.ox + (e.screenX - drag.sx);
  drag.y = drag.oy + (e.screenY - drag.sy);
  if (!drag.moved && Math.hypot(drag.x - drag.ox, drag.y - drag.oy) < 6) return;
  if (!drag.moved) { drag.moved = true; closePops(); }
  tiny.win.setPosition(drag.x, drag.y);
  const near = nearAnchor(drag.x, drag.y);
  body.toggle('will-attach', near);   // pointer pokes out: "I'll attach"
  body.toggle('torn', !near);         // lights preview: "I'll detach"
}
function dragEnd() {
  if (!drag) return;
  const d = drag; drag = null;
  body.remove('torn', 'will-attach');
  if (!d.moved) return;               // a click, not a drag
  if (nearAnchor(d.x, d.y)) call('setDetached', { detached: false });
  else call('setDetached', { detached: true, x: d.x, y: d.y, w: d.w, h: d.h });
}
function dragUp() { dragEnd(); setTimeout(rememberRect, 50); }
const zoom = (e: MouseEvent) => { if (detached.value && !onButton(e)) tiny.win.zoom(); };

// torn off it resizes natively — keep it popover-ish in width, and remember
// the rect (moves too) so reopening and relaunching put it back
let rectTimer: ReturnType<typeof setTimeout> | null = null;
function rememberRect() {
  if (!detached.value || drag) return;
  if (rectTimer) clearTimeout(rectTimer);
  rectTimer = setTimeout(async () => {
    try {
      const st = await tiny.win.getState();
      if (!st) return;
      const w = Math.max(380, Math.min(560, st.width)), hh = Math.max(430, st.height);
      if (w !== st.width || hh !== st.height) tiny.win.setSize(w, hh);
      call('saveWinRect', { x: st.x, y: st.y, w, h: hh });
    } catch { /* gone */ }
  }, 200);
}

function onShown(s: Events['shown']) {
  if (s.anchor) setAnchor(s.anchor);
  if (typeof s.detached === 'boolean') setMode(s.detached);
  closePops();
  load().then(() => { if (s.view === 'new' && !data.value?.empty) openSheet(); });
}

onMounted(async () => {
  on('tick', (t) => { const r = data.value?.running; if (r && t.id === r.id) r.seconds = t.seconds; });
  on('changed', () => load());
  on('shown', onShown);
  on('mode', (m) => { if (m.anchor) setAnchor(m.anchor); setMode(m.detached); });
  // screenshot tour (scripts/screenshots.sh) sets scenes from the backend
  on('tour', (t) => { if ('sheet' in t) (t.sheet ? openSheet() : closeSheet()); });

  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    if (!t.closest('.pop') && !t.closest('.hbtn,.fbtn')) closePops();
  }, true);
  document.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') {
      if (pop.value) closePops();
      else if (sheet.open) closeSheet();
      else call('hidePopover');
    } else if (mod(e) && k === 'n') { e.preventDefault(); newEntry(); }
    else if (mod(e) && k === 'q') { e.preventDefault(); tiny.quit(); }
    else if (e.key === 'Enter' && sheet.open && (mod(e) || (e.target as Element).tagName === 'INPUT')) { e.preventDefault(); save(); }
  });
  // dismiss like a real menu-bar popover (attached only — the backend
  // ignores blur while torn off)
  window.addEventListener('blur', () => { if (!detached.value) call('blurPopover'); });
  window.addEventListener('resize', rememberRect);

  const s = await call('popHello');
  applyTheme(s);
  onShown(s);
});

const quit = () => tiny.quit();
const minimize = () => tiny.win.minimize();
const zoomWin = () => tiny.win.zoom();
</script>

<template>
  <div class="wrap">
    <div class="pointer"></div>
    <div ref="cardEl" class="card">
      <header class="hdr" title="Drag to tear off into its own window"
        @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragUp" @pointercancel="dragEnd" @dblclick="zoom">
        <!-- shown only while torn off. CSS lights: the card is inset from the
             window edge for its shadow, so native ones can't line up -->
        <div class="lights">
          <button class="tl red" title="Close" @click="call('hidePopover')"><span>×</span></button>
          <button class="tl yel" title="Minimize" @click="minimize"><span>−</span></button>
          <button class="tl grn" title="Zoom" @click="zoomWin"><span>+</span></button>
        </div>
        <div class="hdr-date">{{ data ? dayLabel(sel, data.today) : 'Today' }}</div>
        <div class="hdr-tools">
          <button class="hbtn" title="Jump to today" @click="data && load(data.today)"><Icon name="cal" /></button>
          <button class="hbtn" title="Time summary" @click="openSummary"><Icon name="info" /></button>
          <button class="hbtn" title="Open dashboard &amp; reports" @click="call('openApp', { view: 'time' })"><Icon name="chart" /></button>
        </div>
      </header>

      <div class="week">
        <button class="wnav" title="Previous week" @click="load(addDays(sel, -7))"><Icon name="left" /></button>
        <div class="days">
          <div v-for="w in week" :key="w.date" :class="['day', { sel: w.date === sel, today: w.date === data?.today, has: w.total > 0 }]"
            :title="dayLabel(w.date, data!.today)" @click="w.date !== sel && load(w.date)">
            <div class="dl">{{ w.dow }}</div><div class="dt">{{ fmtHM(w.total) }}</div>
          </div>
        </div>
        <button class="wnav" title="Next week" @click="load(addDays(sel, 7))"><Icon name="right" /></button>
      </div>

      <div class="body">
        <template v-if="data">
          <div v-if="data.empty" class="empty">
            <h3>Welcome to Tiny Time</h3>
            <div>Add a client and a project, then track time against tasks right from the menu bar.</div>
            <div class="row">
              <button class="btn primary" @click="call('openApp', { view: 'clients' })">Set Up Clients</button>
              <button class="btn" @click="call('seedSample')">Try Sample Data</button>
            </div>
          </div>
          <div v-else-if="!data.entries.length" class="empty">
            <div>{{ sel === data.today ? 'Nothing tracked yet today.' : 'Nothing tracked on this day.' }}</div>
            <button class="btn primary" @click="openSheet()">{{ sel === data.today ? 'Start a Timer' : 'Add Time' }}</button>
          </div>
          <div v-for="e in data.empty ? [] : data.entries" :key="e.id" :class="['entry', { run: isRunning(e) }]"
            @click="openSheet(e)" @contextmenu.prevent="openContext($event, e)">
            <div class="bar" :style="{ background: e.color }"></div>
            <div class="meta">
              <div class="pj">{{ e.project }} <span class="cl">({{ e.client }})</span></div>
              <div class="tk">{{ e.task }}</div>
              <div v-if="e.notes" class="nt">{{ e.notes }}</div>
            </div>
            <div class="time">{{ isRunning(e) ? fmtHMS(secondsOf(e)) : fmtHM(e.seconds) }}</div>
            <button class="tog" :title="isRunning(e) ? 'Stop timer' : 'Start timer'" @click.stop="toggle(e)"><Icon :name="isRunning(e) ? 'stop' : 'play'" /></button>
          </div>
        </template>
      </div>

      <footer class="foot">
        <button class="fbtn new" :title="'New time entry (' + keyLabel('N') + ')'" @click="newEntry"><Icon name="plus" /><span>New Entry</span></button>
        <span class="spacer"></span>
        <span class="daytotal num" :style="{ visibility: data?.entries.length ? undefined : 'hidden' }">Total <b>{{ fmtHM(dayTotal) }}</b></span>
        <button class="fbtn" title="Menu" @click="openGear"><Icon name="gear" /></button>
      </footer>

      <!-- entry form sheet -->
      <div :class="['sheet', { open: sheet.open }]">
        <div class="sheet-hdr">
          <span>{{ sheet.editing ? 'Edit Time Entry' : 'New Time Entry' }}</span>
          <span class="sheet-date">{{ data ? dayLabel(sheet.editing ? sheet.editing.date : sel, data.today) : '' }}</span>
        </div>
        <div v-if="data" class="sheet-body">
          <label class="f">Project</label>
          <div><ProjectSelect ref="projectEl" v-model="sheet.project" :cat="data.catalog" /></div>
          <label class="f">Task</label>
          <TaskSelect v-model="sheet.task" :cat="data.catalog" :project-id="sheet.project" />
          <template v-for="f in order" :key="f">
            <template v-if="f === 'notes'">
              <label class="f">Notes</label>
              <textarea :ref="setNotesEl" v-model="sheet.notes" class="in" rows="3" placeholder="What are you working on? (optional)"></textarea>
            </template>
            <template v-else>
              <label class="f">Duration</label>
              <input :ref="setDurEl" v-model="sheet.dur" class="in num" placeholder="Leave empty to start a timer — or 1:30, 1.5, 90m" autocomplete="off" :disabled="sheetRunning">
            </template>
          </template>
          <div class="err">{{ sheet.err }}</div>
        </div>
        <div class="sheet-foot">
          <button class="btn danger ghost" :style="{ display: sheet.editing ? '' : 'none' }" @click="del">Delete</button>
          <span class="spacer"></span>
          <button class="btn" @click="closeSheet">Cancel</button>
          <button class="btn primary" @click="save">{{ saveLabel }}</button>
        </div>
      </div>

      <div class="pop-layer">
        <div v-if="pop" ref="popEl" :class="['pop', { summary: pop.kind === 'summary' }]" :style="popStyle">
          <template v-if="pop.kind === 'gear'">
            <div class="pi" @click="act(newEntry)"><span>New Time Entry</span><span class="k">{{ keyLabel('N') }}</span></div>
            <div class="pi" @click="act(() => call('openApp', { view: 'reports' }))"><span>Dashboard &amp; Reports</span></div>
            <div class="pi" @click="act(() => call('openApp', { view: 'projects' }))"><span>Clients, Projects &amp; Tasks</span></div>
            <div class="sep"></div>
            <div class="pi" @click="act(() => call('openApp', { view: 'settings' }))"><span>Settings…</span></div>
            <div class="pi" @click="act(() => call('openHelp', {}))"><span>Tiny Time Help</span></div>
            <div class="pi" @click="act(quit)"><span>Quit Tiny Time</span><span class="k">{{ keyLabel('Q') }}</span></div>
          </template>
          <template v-else-if="ctxEntry">
            <div class="pi" @click="act(() => openSheet(ctxEntry!))"><span>Edit Entry</span></div>
            <div class="pi" @click="act(() => toggle(ctxEntry!))"><span>{{ isRunning(ctxEntry) ? 'Stop Timer' : 'Start Timer' }}</span></div>
            <div class="pi" @click="act(() => duplicate(ctxEntry!))"><span>Duplicate Entry</span></div>
            <div class="sep"></div>
            <div class="pi danger" @click="act(() => call('deleteEntry', { id: ctxEntry!.id }))"><span>Delete Entry</span></div>
          </template>
          <template v-else-if="pop.kind === 'summary' && data">
            <div class="stitle">Time Summary</div>
            <div class="sgrid">
              <div v-for="[l, v] in summary" :key="l" class="cell"><div class="l">{{ l }}</div><div class="v">{{ fmtHM(v) }}</div></div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
