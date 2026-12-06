<script setup lang="ts">
// The invoice window: a toolbar over the sheet. Opened from Settings ›
// Preview / Edit…, it also has the style panel beside the sheet, behind a
// splitter you can drag.
import { computed, onMounted, ref, watchEffect } from 'vue';
import type { Business, InvoiceStatus, InvoiceView } from '@shared/types.ts';
import { call, errMsg, on } from '../lib/api';
import { applyTheme, DEFAULT_ACCENT } from '../lib/theme';
import { IS_MAC } from '../lib/platform';
import InvoiceSheet from './InvoiceSheet.vue';
import StylePanel from './StylePanel.vue';
import { setCustomCSS, setPageSize } from './pageCss';

const id = ref<number | null>(null);
const doc = ref<InvoiceView | null>(null);
const error = ref('');
const accent = ref(DEFAULT_ACCENT);
/** opened to edit styles: the Style button and panel only show then */
const styleMode = ref(false);
const panelOpen = ref(false);
/** the panel's CSS, shown while it's open (saved or not) */
const panelCss = ref<string | null>(null);
const panel = ref<InstanceType<typeof StylePanel>>();
const busy = ref(false);
/** the sample's status and length: the sample keeps them here, not in the database */
const sample = ref<{ status: InvoiceStatus; long: boolean }>({ status: 'draft', long: false });
/** your recent invoices, for the panel's Show menu */
const recent = ref<{ id: number; label: string }[]>([]);

async function load() {
  try { doc.value = await call('invoiceDoc', { id: id.value, sample: sample.value }); error.value = ''; }
  catch (x) { doc.value = null; error.value = errMsg(x); return; }
  const d = doc.value;
  document.title = d.sample ? 'Sample Invoice' : 'Invoice ' + (d.invoice.number || '') + ' · ' + d.client.name;
  try { tiny.win.setTitle(document.title); } catch { /* not in tinyjs */ }
  setPageSize(d.business.paper);
}

watchEffect(() => setCustomCSS(panelOpen.value && panelCss.value !== null ? panelCss.value : doc.value?.css || ''));

const overdue = computed(() => {
  const d = doc.value;
  return !!d && !d.sample && d.invoice.status !== 'paid' && !!d.invoice.due_date && d.invoice.due_date < d.today;
});

const STATUSES: [InvoiceStatus, string][] = [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']];
function setStatus(st: InvoiceStatus) {
  if (doc.value?.sample) { sample.value.status = st; return load(); }
  return call('setInvoiceStatus', { id: id.value!, status: st, paid_on: st === 'paid' ? doc.value!.today : '' });
}

// ── what the panel shows: the sample, the long sample, or one of yours ───────
const show = computed(() => (id.value ? String(id.value) : sample.value.long ? 'long' : 'sample'));
function setShow(v: string) {
  if (v === 'sample' || v === 'long') { id.value = 0; sample.value.long = v === 'long'; }
  else id.value = Number(v);
  load();
}
async function loadRecent() {
  try {
    const r = await call('invoices');
    recent.value = r.invoices.slice(0, 12).map((x) => ({ id: x.id, label: `${x.number || 'No number'} · ${x.client}` }));
  } catch { recent.value = []; }
}

const print = () => tiny.win.print();

async function savePDF() {
  busy.value = true;
  try { await call('saveInvoicePDF', { id: id.value! }); }
  catch (x) { tiny.dialog.alert('Something went wrong', { detail: errMsg(x) }); }
  busy.value = false;
}

function setBusiness(patch: Partial<Business>) {
  if (doc.value) Object.assign(doc.value.business, patch);
  call('setPrefs', { business: patch });
}

// ── the splitter ─────────────────────────────────────────────────────────────
const PANEL_KEY = 'tinytime.invoice.panelWidth';
const panelW = ref(Math.round(Number(localStorage.getItem(PANEL_KEY))) || 420);
const clampW = (w: number) => Math.round(Math.max(300, Math.min(w, window.innerWidth - 360)));
const dragging = ref(false);
function startDrag(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  dragging.value = true;
  document.body.classList.add('resizing');
  const move = (ev: PointerEvent) => { panelW.value = clampW(ev.clientX); };
  const up = () => {
    dragging.value = false;
    document.body.classList.remove('resizing');
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    localStorage.setItem(PANEL_KEY, String(panelW.value));
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
function nudge(e: KeyboardEvent) {
  const d = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0;
  if (!d) return;
  e.preventDefault();
  panelW.value = clampW(panelW.value + d);
  localStorage.setItem(PANEL_KEY, String(panelW.value));
}

async function setStyleMode(on: boolean) {
  styleMode.value = on;
  panelOpen.value = on;
  if (!on) panelCss.value = null;
  if (on) loadRecent();
  // room for the panel beside a full-size sheet
  if (on && window.innerWidth < panelW.value + 900) {
    try { await tiny.win.setSize(panelW.value + 980, Math.max(window.innerHeight, 900)); } catch { /* not in tinyjs */ }
  }
}
function togglePanel() {
  panelOpen.value = !panelOpen.value;
  if (!panelOpen.value) panelCss.value = null;
}

onMounted(async () => {
  const hello = await call('invHello');
  id.value = hello.id;
  accent.value = hello.accent || DEFAULT_ACCENT;
  applyTheme({ accent: hello.accent, appearance: hello.appearance });
  on('invoice', (x) => { id.value = x.id; setStyleMode(!!x.style); load(); });
  on('changed', () => load());
  on('theme', (t) => { if (t.accent) accent.value = t.accent; });
  // back from editing invoice-style.css in another app: show the change
  window.addEventListener('focus', async () => {
    if (panelOpen.value && panel.value) { await panel.value.refresh(); load(); }
    else if (doc.value?.business.custom_css) load();
  });
  window.addEventListener('keydown', (e) => {
    if ((IS_MAC ? e.metaKey : e.ctrlKey) && e.key === 'p' && doc.value && !doc.value.sample) { e.preventDefault(); print(); }
  });
  if (hello.style) await setStyleMode(true);
  await load();
});
</script>

<template>
  <div class="bar">
    <template v-if="doc">
      <h1>{{ doc.sample ? 'Sample Invoice' : 'Invoice ' + (doc.invoice.number || '') }}</h1>
      <span class="muted">{{ doc.sample ? 'your details, a made-up client' : doc.client.name }}</span>
      <span v-if="overdue" style="color: var(--danger); font-weight: 600">Overdue</span>
      <span class="grow"></span>
      <div class="seg" :title="doc.sample ? 'See the sample as a draft, sent or paid. Paid invoices leave out how to pay' : 'Saving a PDF marks a draft as sent'">
        <button v-for="[v, l] in STATUSES" :key="v" :class="doc.invoice.status === v ? 'on' : ''" @click="setStatus(v)">{{ l }}</button>
      </div>
      <button v-if="styleMode" :class="'btn' + (panelOpen ? ' on' : '')" title="Choose a style, and write your own CSS" @click="togglePanel">Style</button>
      <button v-if="!styleMode" class="btn" title="Your name, address, tax ID, logo and payment details" @click="call('openApp', { view: 'settings' })">Your Details…</button>
      <button v-if="!doc.sample" class="btn" @click="print">Print…</button>
      <button v-if="!doc.sample" class="btn primary" :disabled="busy" @click="savePDF">Save PDF…</button>
    </template>
  </div>
  <div class="work" :style="{ '--panel-w': panelW + 'px' }">
    <aside v-if="panelOpen && doc" class="panel">
      <StylePanel ref="panel" :business="doc.business" :show="show" :recent="recent" @show="setShow" :title="doc.sample ? 'Invoice styles' : 'Invoice ' + (doc.invoice.number || '') + ' - ' + doc.client.name" @close="togglePanel" @business="setBusiness" @live="panelCss = $event" />
    </aside>
    <div v-if="panelOpen && doc" :class="'split' + (dragging ? ' drag' : '')" role="separator" aria-orientation="vertical"
      tabindex="0" title="Drag to resize" @pointerdown.prevent="startDrag" @keydown="nudge" @dblclick="panelW = clampW(420)"></div>
    <div class="desk">
      <div v-if="error" class="note">{{ error }}</div>
      <template v-else-if="doc">
        <div v-if="!doc.business.name && !doc.sample" class="note">
          <span class="grow">Add your name, address and how to pay you, and they show on every invoice.</span>
          <button class="btn" @click="call('openApp', { view: 'settings' })">Open Settings</button>
        </div>
        <div :style="{ height: doc.business.name ? '0' : '16px' }"></div>
        <InvoiceSheet :doc="doc" :accent="accent" />
      </template>
    </div>
  </div>
</template>
