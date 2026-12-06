<script setup lang="ts">
// Import & Export: Harvest in, and all your time out as Harvest or Tiny Time CSV.
import { computed, ref, watch } from 'vue';
import type { Prefs } from '@shared/types.ts';
import { call } from '../../lib/api';
import Icon from '../../components/Icon.vue';
import PageTop from '../components/PageTop.vue';
import { harvestExport, harvestImport } from '../harvest';
import { store } from '../store';

const pr = ref<Prefs | null>(null);
async function load() { pr.value = (await call('getPrefs')).prefs; }
watch(() => store.rev, load, { immediate: true });

const empty = computed(() => !store.cat!.clients.length);
const name = (k: 'first' | 'last') => (pr.value!.harvestName || {})[k] || '';
function setName(k: 'first' | 'last', e: Event) {
  const p = pr.value!;
  p.harvestName = { ...(p.harvestName || {}), [k]: (e.target as HTMLInputElement).value };
  call('setPrefs', { harvestName: p.harvestName });
}
async function exportCSV() {
  const p = await call('exportCSV', { from: '0000-01-01', to: '9999-12-31' });
  if (p) tiny.notify('Exported', p);
}
</script>

<template>
  <template v-if="pr">
    <PageTop title="Import & Export" />
    <div class="set">
      <section class="card">
        <h2>Import from Harvest</h2>
        <div class="hint">Use the CSV from Harvest’s Reports → Detailed time → Export. You’ll see what will be added before anything changes. Clients, projects and tasks are matched by name or created, and entries already here are skipped, so importing the same file again is safe. If some of the time was invoiced, you’re asked next which invoices it was on. A chat bot can read those from your invoice PDFs for you.</div>
        <div class="line"><button class="btn" @click="harvestImport"><Icon name="upload" />Import from Harvest…</button></div>
      </section>
      <section class="card">
        <h2>Export</h2>
        <div class="hint">All your time, ever. To export one range or client, use the export buttons in Reports.</div>
        <div class="line">
          <button class="btn" :disabled="empty" @click="harvestExport()"><Icon name="download" />Harvest CSV…</button>
          <button class="btn" :disabled="empty" @click="exportCSV"><Icon name="download" />Tiny Time CSV…</button>
        </div>
        <div class="hint">Harvest CSV has the same columns as Harvest’s own export. Tiny Time CSV is a simpler list: date, client, project, task, notes, hours, rate, amount.</div>
        <div class="line">
          <span class="lab">Name on Harvest exports</span>
          <input class="in sm" placeholder="First name" :value="name('first')" style="width: 130px" @change="setName('first', $event)">
          <input class="in sm" placeholder="Last name" :value="name('last')" style="width: 130px" @change="setName('last', $event)">
        </div>
      </section>
    </div>
  </template>
</template>
