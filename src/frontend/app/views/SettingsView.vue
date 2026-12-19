<script setup lang="ts">
// Settings: the look, general behaviour, you on your invoices, global
// shortcuts, updates and your data. Prefs reload on every refresh; inputs
// save on change and bind :value, so a reload only touches a field whose
// saved value changed, never one being typed in, and the shortcut being
// recorded is local state that survives it.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { Api } from '@shared/api.ts';
import type { Appearance, EntryFirst, Prefs, ShortcutId } from '@shared/types.ts';
import { ymd } from '@shared/dates.ts';
import { call, errMsg } from '../../lib/api';
import { ACCENTS, applyTheme, DEFAULT_ACCENT } from '../../lib/theme';
import { FILE_MANAGER, IS_MAC } from '../../lib/platform';
import Seg from '../../components/Seg.vue';
import PageTop from '../components/PageTop.vue';
import BusinessBox from '../components/BusinessBox.vue';
import { confirmDanger, go, store } from '../store';

const SLOTS: [ShortcutId, string][] = [['sc_pop', 'Show / hide the popover'], ['sc_timer', 'Start / stop the timer'], ['sc_new', 'New time entry'], ['sc_app', 'Open this dashboard']];
const SYM: Record<string, string> = { ctrl: '⌃', alt: '⌥', shift: '⇧', cmd: '⌘' };
const WORD: Record<string, string> = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', cmd: 'Win' };
const pretty = (combo: string) => IS_MAC ? combo.split('+').map((p) => SYM[p] || p.toUpperCase()).join('')
  : combo.split('+').map((p) => WORD[p] || p.toUpperCase()).join('+');

const P = ref<ReturnType<Api['getPrefs']> | null>(null);
async function load() { P.value = await call('getPrefs'); }
watch(() => store.rev, load, { immediate: true });
const pr = computed(() => P.value!.prefs);
const val = (e: Event) => (e.target as HTMLInputElement).value;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

// general
const autostartOn = computed(() => P.value!.autostart === true || P.value!.autostart === 'enabled');
async function setLogin(e: Event) { P.value!.autostart = await call('setAutostart', { enabled: checked(e) }); }
const setIdle = (e: Event) => call('setPrefs', { idleEnabled: checked(e) });
const setMins = (e: Event) => call('setPrefs', { idleMinutes: Number(val(e)) });
const setWeek = (e: Event) => call('setPrefs', { weekStart: Number(val(e)) as 0 | 1 }).then((x) => { store.weekStart = x.weekStart; });
const entryFirst = computed({ get: () => pr.value.entryFirst, set: (v: EntryFirst) => { call('setPrefs', { entryFirst: v }).then((x) => { pr.value.entryFirst = store.entryFirst = x.entryFirst; }); } });

// appearance: applies live in every open window (the backend pushes 'theme')
const setTheme = (patch: Partial<Prefs>) => call('setPrefs', patch).then((x) => { Object.assign(pr.value, x); });
const cur = computed(() => (pr.value.accent || DEFAULT_ACCENT).toLowerCase());
const custom = computed(() => !ACCENTS.some(([c]) => c === cur.value));
const appearance = computed({ get: () => pr.value.appearance || 'system', set: (v: Appearance) => { setTheme({ appearance: v }); } });

// global shortcuts: click one, then type the keys
const recording = ref<ShortcutId | null>(null);
const toggleRec = (id: ShortcutId) => { recording.value = recording.value === id ? null : id; };
async function onKey(e: KeyboardEvent) {
  const id = recording.value;
  if (!id) return;
  e.preventDefault(); e.stopPropagation();
  if (e.key === 'Escape') { recording.value = null; return; }
  if (e.key === 'Backspace' || e.key === 'Delete') { const r = await call('setShortcut', { id, combo: null }); pr.value.shortcuts = r.shortcuts; recording.value = null; return; }
  if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('ctrl'); if (e.altKey) mods.push('alt'); if (e.shiftKey) mods.push('shift'); if (e.metaKey) mods.push('cmd');
  if (!mods.some((x) => x !== 'shift')) return;
  let key = e.key.toLowerCase();
  if (e.code && e.code.startsWith('Key')) key = e.code.slice(3).toLowerCase();
  else if (e.code && e.code.startsWith('Digit')) key = e.code.slice(5);
  if (!/^([a-z0-9]|f[0-9]{1,2})$/.test(key)) return;
  const r = await call('setShortcut', { id, combo: mods.concat(key).join('+') });
  if (r.ok) { pr.value.shortcuts = r.shortcuts; recording.value = null; }
}
// capture on window, so the app's own keys (Esc, ⌘N) don't fire while recording
onMounted(() => addEventListener('keydown', onKey, true));
onUnmounted(() => removeEventListener('keydown', onKey, true));

// updates
const ago = (t: number) => {
  if (!t) return 'not yet this session';
  const d = new Date(t);
  return (ymd(d) === ymd(new Date()) ? 'today' : ymd(d)) + ' at ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
};
const updStatus = computed(() => {
  const u = store.upd;
  return u.checking ? 'Checking…'
    : u.latest ? `${u.latest} is ready to install.`
    : u.error ? `Couldn’t check: ${u.error}`
    : u.checkedAt ? 'Up to date.' : '';
});
const checkUpdate = () => call('checkUpdate').catch(() => {});
async function installUpdate() {
  try { await call('installUpdate'); } catch (x) { tiny.dialog.alert('Couldn’t install the update', { detail: errMsg(x) }); }
}

// your data
const reveal = () => call('revealData');
async function sample() { await call('seedSample'); go('reports'); }
async function wipe() {
  if (await confirmDanger('Erase all Tiny Time data?', 'Every client, project, task and time entry will be deleted. This can’t be undone.', 'Erase Everything')) call('wipeAll');
}
</script>

<template>
  <template v-if="P">
    <PageTop title="Settings" />
    <div class="set">
      <section class="card">
        <h2>Look</h2>
        <div>
          <div class="line"><span class="lab">Appearance</span><Seg v-model="appearance" :options="[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]" /></div>
          <div class="line">
            <span class="lab">Accent color</span>
            <div class="swatches">
              <button v-for="[c, name] in ACCENTS" :key="c" :class="'sw' + (c === cur ? ' on' : '')" :title="name" :style="{ background: c }" @click="setTheme({ accent: c })"></button>
              <label :class="'sw custom' + (custom ? ' on' : '')" title="Custom color" :style="custom ? { background: cur } : undefined">
                <input type="color" :value="cur" class="colorpick" title="Pick any color" @input="applyTheme({ accent: val($event) })" @change="setTheme({ accent: val($event) })">
              </label>
            </div>
          </div>
          <div class="hint" style="text-align: right">Used for the header, buttons, highlights and the menu-bar timer while it runs.</div>
        </div>
      </section>

      <section class="card">
        <h2>General</h2>
        <label class="check">
          <input type="checkbox" :checked="autostartOn" :disabled="P.autostart === 'unsupported'" @change="setLogin">Start Tiny Time when I log in<span v-if="P.autostart === 'unsupported'" class="muted"> (only in the built app)</span>
        </label>
        <div class="line">
          <label class="check" style="margin: 0"><input type="checkbox" :checked="pr.idleEnabled" @change="setIdle">Stop the timer when I’ve been idle for</label>
          <input class="in sm num" type="number" min="1" max="240" :value="pr.idleMinutes" style="width: 70px" @change="setMins">
          <span class="muted">minutes</span>
        </div>
        <div class="hint" style="margin-left: 23px">The idle stretch is taken back off the entry, and you get a notification.</div>
        <div class="line">
          <span class="lab">Weeks start on</span>
          <select class="in sm" @change="setWeek">
            <option value="1" :selected="pr.weekStart === 1">Monday</option>
            <option value="0" :selected="pr.weekStart === 0">Sunday</option>
          </select>
        </div>
        <div class="line"><span class="lab">In the time entry form, show first</span><Seg v-model="entryFirst" :options="[['notes', 'Notes'], ['duration', 'Duration']]" /></div>
      </section>

      <section class="card"><h2>You, on your invoices</h2><BusinessBox :b="pr.business" /></section>

      <section class="card">
        <h2>Global shortcuts</h2>
        <div class="hint" style="margin-bottom: 6px">{{ IS_MAC ? 'Work from any app. Use ⌘, ⌃ or ⌥ plus a key.' : 'Work from any app. Use Ctrl or Alt plus a key.' }}</div>
        <div>
          <div v-for="[id, label] in SLOTS" :key="id" class="line">
            <span class="lab">{{ label }}</span>
            <button :class="'screc' + (recording === id ? ' rec' : pr.shortcuts[id] ? ' set2' : '')" @click="toggleRec(id)">{{ recording === id ? 'Type shortcut… (⌫ clears)' : pr.shortcuts[id] ? pretty(pr.shortcuts[id]!) : 'Record Shortcut' }}</button>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>Updates</h2>
        <div>
          <div class="line">
            <span class="lab"><b>Version {{ store.upd.current || '—' }}</b><span v-if="updStatus" class="muted"> · {{ updStatus }}</span></span>
            <button v-if="store.upd.latest" class="btn primary" :disabled="store.upd.installing" @click="installUpdate">{{ store.upd.installing ? 'Updating…' : 'Restart and Update' }}</button>
            <button v-else class="btn" :disabled="store.upd.checking" @click="checkUpdate">Check Now</button>
          </div>
          <div v-if="store.upd.latest && store.upd.notes" class="hint" style="white-space: pre-line">{{ store.upd.notes }}</div>
          <div class="hint">Tiny Time looks for updates once a day and tells you when one is ready. Last checked {{ ago(store.upd.checkedAt) }}.</div>
        </div>
      </section>

      <section class="card">
        <h2>Your data</h2>
        <div class="hint">Everything stays on this computer, in one SQLite file:</div>
        <div class="line">
          <code class="muted" style="font-family: var(--mono); font-size: 11.5px; flex: 1; overflow-wrap: anywhere">{{ (P.dataDir || '') + '/tinytime.db' }}</code>
          <button class="btn" @click="reveal">Show in {{ FILE_MANAGER }}</button>
        </div>
        <div class="line" style="margin-top: 12px">
          <button v-if="!store.cat!.clients.length" class="btn" @click="sample">Load sample data</button>
          <button class="btn danger" @click="wipe">Erase all data</button>
        </div>
      </section>
    </div>
  </template>
</template>
