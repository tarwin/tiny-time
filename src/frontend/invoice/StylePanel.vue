<script setup lang="ts">
// The style panel: which built-in style, and your own CSS on top of it.
// Typing restyles the invoice at once and saves invoice-style.css a moment
// later; the file is in the data folder. Export… writes the sheet as a web
// page linked to that file, to style it anywhere else. On a Mac with Apple
// Intelligence, a line above the editor asks the on-device model for CSS.
import { defineAsyncComponent, onMounted, ref } from 'vue';
import { STYLES, STYLE_NAMES } from '@shared/invoice.ts';
import type { Business, InvoiceStyle } from '@shared/types.ts';
import { call, errMsg } from '../lib/api';
import { FILE_MANAGER, IS_MAC, keyLabel } from '../lib/platform';
import { aiAvailable, askForCss } from './aiCss';
import { exportHtml } from './exportHtml';
// CodeMirror is most of the page's weight: load it only when the panel opens
const CssEditor = defineAsyncComponent(() => import('./CssEditor.vue'));

const props = defineProps<{
  business: Business & { paper: string };
  title: string;
  /** 'sample', 'long', or an invoice id */
  show: string;
  recent: { id: number; label: string }[];
}>();
const emit = defineEmits<{
  close: [];
  show: [string];
  business: [Partial<Business>];
  /** the CSS to show on the invoice now, saved or not */
  live: [string];
}>();

const text = ref('');
const state = ref<{ msg: string; err?: boolean }>({ msg: '' });
let timer: ReturnType<typeof setTimeout> | null = null, saving = false;

onMounted(async () => {
  const got = await call('getInvoiceCSS');
  text.value = got.css;
  state.value = { msg: got.starter ? 'Not saved yet' : 'Saved' };
  emit('live', props.business.custom_css ? text.value : '');
  if (IS_MAC) ai.value.on = await aiAvailable();
});

// ── export ───────────────────────────────────────────────────────────────────
async function exportPage() {
  await save();
  try {
    const r = await exportHtml(props.title, props.business.paper);
    if (r) state.value = { msg: 'Exported' };
  } catch (x) { state.value = { msg: errMsg(x), err: true }; }
}

// ── ask the on-device model ──────────────────────────────────────────────────
const ai = ref({ on: false, ask: '', busy: false, err: '', undo: null as string | null });
async function askAi() {
  const req = ai.value.ask.trim(), sheet = document.querySelector('.sheet');
  if (!req || !sheet || ai.value.busy) return;
  ai.value.busy = true; ai.value.err = '';
  try {
    const rules = await askForCss(req, sheet, text.value);
    const before = text.value;
    edited(before.replace(/\s*$/, '') + `\n\n/* ${req.replace(/\*\//g, '* /')} */\n${rules}\n`);
    ai.value.undo = before;
    ai.value.ask = '';
  } catch (x) { ai.value.err = errMsg(x); }
  ai.value.busy = false;
}
function undoAi() {
  if (ai.value.undo === null) return;
  edited(ai.value.undo);
  ai.value.undo = null;
}

async function save() {
  if (timer) clearTimeout(timer);
  timer = null; saving = true;
  try { await call('saveInvoiceCSS', { css: text.value }); state.value = { msg: 'Saved' }; }
  catch (x) { state.value = { msg: errMsg(x), err: true }; }
  saving = false;
}

function edited(v: string) {
  text.value = v;
  // writing CSS means you want it used
  if (!props.business.custom_css) emit('business', { custom_css: true });
  emit('live', v);
  state.value = { msg: 'Editing…' };
  if (timer) clearTimeout(timer);
  timer = setTimeout(save, 600);
}

function useCss(on: boolean) {
  emit('business', { custom_css: on });
  emit('live', on ? text.value : '');
}

const style = (s: string) => (s === 'classic' ? '' : s) as InvoiceStyle;
const current = () => ((STYLES as readonly string[]).includes(props.business.style) ? props.business.style : 'classic');

defineExpose({
  // back from another app: take up any change made to the file there
  async refresh() {
    if (timer || saving) return;
    const g = await call('getInvoiceCSS');
    if (!g.starter && g.css !== text.value) {
      text.value = g.css;
      state.value = { msg: 'Saved' };
      if (props.business.custom_css) emit('live', g.css);
    }
  },
});
</script>

<template>
  <div class="ph"><h2>Show</h2><button class="btn ghost x" title="Close" @click="emit('close')">×</button></div>
  <select class="in" :value="show" @change="emit('show', ($event.target as HTMLSelectElement).value)">
    <option value="sample">Sample invoice</option>
    <option value="long">Long sample (25 lines)</option>
    <optgroup v-if="recent.length" label="Your invoices">
      <option v-for="r in recent" :key="r.id" :value="String(r.id)">{{ r.label }}</option>
    </optgroup>
  </select>
  <div v-if="show === 'sample' || show === 'long'" class="hint">The sample has one of everything an invoice can have. Where you haven’t filled in your details, made-up ones stand in.</div>
  <div class="ph"><h2>Style</h2></div>
  <select class="in" :value="current()" @change="emit('business', { style: style(($event.target as HTMLSelectElement).value) })">
    <option v-for="s in STYLES" :key="s" :value="s">{{ STYLE_NAMES[s] }}</option>
  </select>
  <div class="hint">For every invoice, old ones included.</div>
  <div class="ph"><h2>Your CSS</h2><span class="grow"></span><span :class="state.err ? 'err' : 'muted'">{{ state.msg }}</span></div>
  <label class="check"><input type="checkbox" :checked="business.custom_css" @change="useCss(($event.target as HTMLInputElement).checked)">Add it on top of the style</label>
  <form v-if="ai.on" class="ai" @submit.prevent="askAi">
    <input v-model="ai.ask" class="in" :disabled="ai.busy" placeholder="Ask for a change: “make the title smaller”" title="Apple Intelligence writes CSS for it, on this Mac">
    <button class="btn" :disabled="ai.busy || !ai.ask.trim()">{{ ai.busy ? 'Writing…' : 'Ask' }}</button>
  </form>
  <div v-if="ai.err" class="hint err">{{ ai.err }}</div>
  <div v-else-if="ai.undo !== null" class="hint">Added at the end of your CSS. <button class="lnk" @click="undoAi">Undo</button></div>
  <CssEditor :model-value="text" @update:model-value="edited" @save="save" />
  <div class="tools">
    <button class="btn" title="Save this invoice as a web page that uses your invoice-style.css, to style it in a browser or another editor" @click="exportPage">Export HTML…</button>
    <button class="btn ghost" @click="call('revealInvoiceCSS')">Show in {{ FILE_MANAGER }}</button>
    <span class="grow"></span>
    <button class="lnk" @click="call('openHelp', { page: 'invoices#your-own-css' })">Help</button>
  </div>
  <div class="hint">The comment at the top lists what you can style. 1px is 1pt on paper; var(--ink-accent) is your accent. {{ keyLabel('F') }} searches, {{ keyLabel('S') }} saves.</div>
</template>
