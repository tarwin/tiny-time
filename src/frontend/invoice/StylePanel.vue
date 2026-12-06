<script setup lang="ts">
// The style panel: which built-in style, and your own CSS on top of it.
// Typing restyles the invoice at once and saves invoice-style.css a moment
// later; the file is in the data folder, so any editor works on it too.
import { defineAsyncComponent, onMounted, ref } from 'vue';
import { STYLES, STYLE_NAMES } from '@shared/invoice.ts';
import type { Business, InvoiceStyle } from '@shared/types.ts';
import { call, errMsg } from '../lib/api';
import { FILE_MANAGER, keyLabel } from '../lib/platform';
// CodeMirror is most of the page's weight: load it only when the panel opens
const CssEditor = defineAsyncComponent(() => import('./CssEditor.vue'));

const props = defineProps<{ business: Business }>();
const emit = defineEmits<{
  close: [];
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
});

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
  <div class="ph"><h2>Style</h2><button class="btn ghost x" title="Close" @click="emit('close')">×</button></div>
  <select class="in" :value="current()" @change="emit('business', { style: style(($event.target as HTMLSelectElement).value) })">
    <option v-for="s in STYLES" :key="s" :value="s">{{ STYLE_NAMES[s] }}</option>
  </select>
  <div class="hint">For every invoice, old ones included.</div>
  <div class="ph"><h2>Your CSS</h2><span class="grow"></span><span :class="state.err ? 'err' : 'muted'">{{ state.msg }}</span></div>
  <label class="check"><input type="checkbox" :checked="business.custom_css" @change="useCss(($event.target as HTMLInputElement).checked)">Add it on top of the style</label>
  <CssEditor :model-value="text" @update:model-value="edited" @save="save" />
  <div class="tools">
    <button class="btn" title="Open invoice-style.css in your text editor" @click="save().then(() => call('editInvoiceCSS'))">Open in Editor…</button>
    <button class="btn ghost" @click="call('revealInvoiceCSS')">Show in {{ FILE_MANAGER }}</button>
    <span class="grow"></span>
    <button class="lnk" @click="call('openHelp', { page: 'invoices#your-own-css' })">Help</button>
  </div>
  <div class="hint">The comment at the top lists what you can style. 1px is 1pt on paper; var(--ink-accent) is your accent. {{ keyLabel('F') }} searches, {{ keyLabel('S') }} saves.</div>
</template>
