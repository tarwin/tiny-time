<script setup lang="ts">
// The app window: the sidebar, the current view, a modal on top when one's
// open, and the update banner. Opened on demand (the app has no main
// window); closing it drops the WebView and the Dock icon again.
import { computed, onMounted, ref, type Component } from 'vue';
import type { View } from '@shared/api.ts';
import { addDays, fmtHMS } from '@shared/dates.ts';
import { call, errMsg, on } from '../lib/api';
import { applyTheme } from '../lib/theme';
import { mod } from '../lib/platform';
import Icon from '../components/Icon.vue';
import { closeModal, modal, openModal, refresh, setGo, store, VIEWS } from './store';
import TimeView from './views/TimeView.vue';
import ReportsView from './views/ReportsView.vue';
import InvoicesView from './views/InvoicesView.vue';
import ClientsView from './views/ClientsView.vue';
import ProjectsView from './views/ProjectsView.vue';
import TasksView from './views/TasksView.vue';
import DataView from './views/DataView.vue';
import SettingsView from './views/SettingsView.vue';
import EntryModal from './modals/EntryModal.vue';
import ClientModal from './modals/ClientModal.vue';
import ProjectModal from './modals/ProjectModal.vue';
import InvoiceModal from './modals/InvoiceModal.vue';

const COMPONENTS: Record<View, Component> = { time: TimeView, reports: ReportsView, invoices: InvoicesView, clients: ClientsView,
  projects: ProjectsView, tasks: TasksView, data: DataView, settings: SettingsView };
const NAV: { view: View; icon: string; label: string; sep?: string; grow?: boolean }[] = [
  { view: 'time', icon: 'clock', label: 'Timesheet' },
  { view: 'reports', icon: 'chart', label: 'Reports' },
  { view: 'invoices', icon: 'invoice', label: 'Invoices' },
  { view: 'clients', icon: 'users', label: 'Clients', sep: 'Manage' },
  { view: 'projects', icon: 'folder', label: 'Projects' },
  { view: 'tasks', icon: 'tag', label: 'Tasks' },
  { view: 'data', icon: 'transfer', label: 'Import & Export', grow: true },
  { view: 'settings', icon: 'gear', label: 'Settings' },
];

const ready = ref(false);
function go(v: View | 'new') {
  if (v === 'new') { go('time'); newEntry(); return; }
  store.view = VIEWS.includes(v) ? v : 'time';
  refresh();
}
setGo(go);
const newEntry = () => { if (store.cat && store.cat.projects.length) openModal(EntryModal, {}); };

// ── updates: the backend finds them (main.ts); here a banner offers the restart
const dismissed = ref<string | null>(null);     // the version "Later" was clicked for
const banner = computed(() => !!store.upd.latest && dismissed.value !== store.upd.latest);
async function installUpdate() {
  try { await call('installUpdate'); } catch (x) { tiny.dialog.alert('Couldn’t install the update', { detail: errMsg(x) }); }
}

onMounted(async () => {
  on('tick', (t) => { if (store.running && t.id === store.running.id) store.running.seconds = t.seconds; });
  on('changed', () => refresh());
  on('view', ({ view }) => go(view));
  on('update', (u) => { store.upd = u; });
  // screenshot tour (scripts/screenshots.sh) sets scenes from the backend
  on('tour', async (t) => {
    if (t.timeMode) { store.time.mode = t.timeMode; if (t.weeksBack != null) store.time.sel = addDays(store.today, -7 * t.weeksBack); await refresh(); }
    if (t.preset) { store.rep.preset = t.preset as typeof store.rep.preset; await refresh(); }
    if ('modal' in t) {
      if (!t.modal) { closeModal(); return; }
      if (!store.cat) await refresh();
      const cat = store.cat!;
      if (t.modal === 'client') openModal(ClientModal, { client: cat.clients[0] });
      if (t.modal === 'project') openModal(ProjectModal, { project: cat.projects[0] });
      if (t.modal === 'invoice') { const c = cat.clients.find((x) => x.name === 'Northwind GmbH') || cat.clients[0]; openModal(InvoiceModal, { init: { client_id: c.id } }); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.value) closeModal();
    else if (mod(e) && e.key.toLowerCase() === 'n' && !modal.value) { e.preventDefault(); newEntry(); }
  });

  const s = await call('appHello');
  applyTheme(s);
  store.weekStart = s.weekStart;
  store.entryFirst = s.entryFirst;
  store.india = !!s.india;
  call('updateState').then((u) => { store.upd = u; }).catch(() => {});
  await refresh();
  ready.value = true;
  if (s.view) go(s.view);
});
</script>

<template>
  <div class="shell">
    <nav class="side">
      <div class="brand"><span class="logo"></span>Tiny Time</div>
      <div class="running">
        <div v-if="store.running" class="rc">
          <span class="dot" :style="{ background: store.running.color }"></span>
          <div class="m"><div class="p">{{ store.running.project }}</div><div class="t">{{ store.running.task }}</div></div>
          <span class="v">{{ fmtHMS(store.running.seconds) }}</span>
          <button class="tog" style="width: 28px; height: 28px; background: var(--accent); color: var(--on-accent); border-color: var(--accent)" title="Stop" @click="call('stopTimer')"><Icon name="stop" /></button>
        </div>
      </div>
      <template v-for="n in NAV" :key="n.view">
        <div v-if="n.sep" class="navsep">{{ n.sep }}</div>
        <span v-if="n.grow" class="grow"></span>
        <a :class="['nav', { on: store.view === n.view }]" @click="go(n.view)"><Icon :name="n.icon" />{{ n.label }}</a>
      </template>
    </nav>
    <main class="main">
      <component :is="COMPONENTS[store.view]" v-if="ready && store.cat" />
    </main>
  </div>
  <div :class="['modal-layer', { open: !!modal }]" @pointerdown.self="closeModal">
    <component :is="modal.comp" v-if="modal" v-bind="modal.props" />
  </div>
  <div v-if="banner" class="updbanner">
    <div class="ut">Tiny Time {{ store.upd.latest }} is ready</div>
    <div class="un">{{ store.upd.notes || 'Restart to start using the new version. Your time is saved as you go.' }}</div>
    <div class="line">
      <button class="btn primary" :disabled="store.upd.installing" @click="installUpdate">{{ store.upd.installing ? 'Updating…' : 'Restart and Update' }}</button>
      <button class="btn ghost" :disabled="store.upd.installing" @click="dismissed = store.upd.latest">Later</button>
    </div>
  </div>
</template>
