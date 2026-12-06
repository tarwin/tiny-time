<script setup lang="ts">
// Tasks: the categories time is tracked against, each with an hourly rate.
import { computed } from 'vue';
import type { CatalogTask } from '@shared/types.ts';
import PageTop from '../components/PageTop.vue';
import ArchivedToggle from '../components/ArchivedToggle.vue';
import TaskModal from '../modals/TaskModal.vue';
import { openModal, store } from '../store';

const list = computed(() => store.cat!.tasks.filter((t) => store.showArchived || !t.archived));
const used = (id: number) => store.cat!.projects.filter((p) => p.task_ids.includes(id)).length;
const edit = (t?: CatalogTask) => openModal(TaskModal, { task: t || null });
</script>

<template>
  <PageTop title="Tasks">
    <span class="sub">Categories you track time against, each with an hourly rate</span>
    <span class="grow"></span>
    <ArchivedToggle />
    <button class="btn primary" @click="edit()">+ New Task</button>
  </PageTop>
  <div v-if="!list.length" class="card empty-note">
    <div>No tasks yet. Mark everyday ones (Design, Meetings…) as common and every new project gets them.</div>
    <button class="btn primary" @click="edit()">Add a Task</button>
  </div>
  <div v-else class="card">
    <table class="grid">
      <thead>
        <tr><th>Task</th><th class="r">Rate / hour</th><th class="r">Projects</th><th class="r">Entries</th></tr>
      </thead>
      <tbody>
        <tr v-for="t in list" :key="t.id" class="click" @click="edit(t)">
          <td><b>{{ t.name }}</b><span v-if="t.common" class="badge">Common</span><span v-if="t.archived" class="badge grey">Archived</span></td>
          <td class="r"><template v-if="t.rate">{{ t.rate.toFixed(2) }}</template><span v-else class="muted">Non-billable</span></td>
          <td class="r">{{ used(t.id) }}</td>
          <td class="r">{{ t.entry_count }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
