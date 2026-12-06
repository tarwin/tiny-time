<script setup lang="ts">
// Projects, grouped under their client, with the tasks each one has.
import { computed } from 'vue';
import type { CatalogProject } from '@shared/types.ts';
import PageTop from '../components/PageTop.vue';
import ArchivedToggle from '../components/ArchivedToggle.vue';
import ClientModal from '../modals/ClientModal.vue';
import ProjectModal from '../modals/ProjectModal.vue';
import { go, openModal, store } from '../store';

const cat = computed(() => store.cat!);
const list = computed(() => cat.value.projects.filter((p) => store.showArchived || !p.archived));
const groups = computed(() => cat.value.clients.map((c) => ({ c, ps: list.value.filter((p) => p.client_id === c.id) })).filter((g) => g.ps.length));
const taskNames = (p: CatalogProject) => p.task_ids.map((id) => cat.value.byTask[id]?.name).filter(Boolean).join(', ') || 'No tasks';

function edit(p?: CatalogProject) {
  // a project needs a client
  if (!cat.value.clients.length) { go('clients'); return; }
  openModal(ProjectModal, { project: p || null });
}
function addClient() { go('clients'); openModal(ClientModal, {}); }
</script>

<template>
  <PageTop title="Projects">
    <span class="grow"></span>
    <ArchivedToggle />
    <button class="btn primary" @click="edit()">+ New Project</button>
  </PageTop>
  <div v-if="!cat.clients.length" class="card empty-note">
    <div>Projects belong to a client — add one first.</div>
    <button class="btn primary" @click="addClient">Add a Client</button>
  </div>
  <div v-else-if="!list.length" class="card empty-note">
    <div>No projects yet.</div>
    <button class="btn primary" @click="edit()">Add a Project</button>
  </div>
  <template v-else>
    <template v-for="g in groups" :key="g.c.id">
      <div class="groupname">{{ g.c.name }}</div>
      <div class="card">
        <table class="grid">
          <tbody>
            <tr v-for="p in g.ps" :key="p.id" class="click" @click="edit(p)">
              <td><div class="barcell"><span class="dot" :style="{ background: p.color }"></span><b>{{ p.name }}</b><span v-if="p.archived" class="badge grey">Archived</span></div></td>
              <td class="muted">{{ taskNames(p) }}</td>
              <td class="r muted" style="width: 110px">{{ p.entry_count + ' entr' + (p.entry_count === 1 ? 'y' : 'ies') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>
