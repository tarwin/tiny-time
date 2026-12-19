// The app window's state: the catalog, the running timer, and per-view
// settings that survive switching views. refresh() reloads the shared parts
// and bumps rev; each view watches rev to reload its own data.
import { computed, markRaw, reactive, shallowRef, type Component } from 'vue';
import type { View } from '@shared/api.ts';
import type { Entry, EntryFirst, UpdateState, Ymd } from '@shared/types.ts';
import { todayYmd } from '@shared/dates.ts';
import { call } from '../lib/api';
import { indexCatalog, type Indexed } from '../lib/catalog';

export type ReportPreset = 'week' | 'lastweek' | 'last30' | 'month' | 'lastmonth' | 'quarter' | 'year' | 'last12' | 'all' | 'custom';

export const store = reactive({
  view: 'time' as View,
  cat: null as Indexed | null,
  weekStart: 1 as 0 | 1,
  entryFirst: 'notes' as EntryFirst,
  india: false,
  today: todayYmd() as Ymd,
  running: null as Entry | null,
  /** the running entry's seconds when it was loaded; running.seconds ticks on */
  runBase: 0,
  /** bumped by every refresh: views reload their data when it changes */
  rev: 0,
  time: { sel: null as Ymd | null, mode: 'day' as 'day' | 'week' },
  rep: { preset: 'month' as ReportPreset, from: null as Ymd | null, to: null as Ymd | null, client: '', project: '', invoiced: '' as '' | 'yes' | 'no', by: 'project' as 'client' | 'project' | 'task' },
  showArchived: false,
  upd: { current: '', latest: null, notes: null, checkedAt: 0, checking: false, installing: false, error: '' } as UpdateState,
});

/** seconds the running timer has gained since the last load: add it to any
 *  total that includes the running entry, and the total ticks */
export const liveDelta = computed(() => (store.running ? store.running.seconds - store.runBase : 0));
export const isRunning = (e: { id: number }) => !!store.running && store.running.id === e.id;

let refreshing: { again: boolean } | null = null;
export async function refresh() {
  // coalesce bursts of 'changed'
  if (refreshing) { refreshing.again = true; return; }
  refreshing = { again: false };
  try {
    const cat = indexCatalog(await call('catalog'));
    const st = await call('entries', { from: store.today, to: store.today });
    store.cat = cat;
    store.today = st.today;
    store.running = st.running;
    store.runBase = st.running ? st.running.seconds : 0;
    store.rev++;
  } catch (e) { console.error(e); }
  const again = refreshing.again;
  refreshing = null;
  if (again) refresh();
}

// ── modals: one at a time, any component that renders a <Modal> ─────────────
export const modal = shallowRef<{ comp: Component; props: Record<string, unknown> } | null>(null);
export function openModal<P extends Record<string, unknown>>(comp: Component<P>, props?: P) {
  modal.value = { comp: markRaw(comp as Component), props: props || {} };
}
export const closeModal = () => { modal.value = null; };

export const confirmDanger = (msg: string, detail: string, ok = 'Delete') => tiny.dialog.confirm(msg, { detail, ok, cancel: 'Cancel' });
export const alertError = (msg: string, detail: string) => tiny.dialog.alert(msg, { detail });

// ── navigation ───────────────────────────────────────────────────────────────
export const VIEWS: View[] = ['time', 'reports', 'invoices', 'clients', 'projects', 'tasks', 'data', 'settings'];
type Nav = (v: View | 'new') => void;
let goImpl: Nav = () => {};
export const setGo = (fn: Nav) => { goImpl = fn; };
export const go: Nav = (v) => goImpl(v);

/** "?" beside each page's title: that page's section of the user guide */
export const HELP_PAGES: Record<View, string> = { time: 'timesheet', reports: 'reports', invoices: 'invoices', clients: 'clients-projects-tasks#clients',
  projects: 'clients-projects-tasks#projects', tasks: 'clients-projects-tasks#tasks', data: 'harvest', settings: 'settings' };

export const activeProjects = () => (store.cat ? store.cat.projects.filter((p) => !p.archived && !store.cat!.byClient[p.client_id]?.archived) : []);
export const amountOf = (e: { seconds: number; rate: number }) => (e.seconds / 3600) * (e.rate || 0);
