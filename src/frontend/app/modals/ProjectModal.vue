<script setup lang="ts">
// a project: its client, colour, and the tasks it offers, each at the task's
// own rate or one set for this project
import { reactive, ref } from 'vue';
import type { CatalogProject } from '@shared/types.ts';
import { call, errMsg } from '../../lib/api';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, confirmDanger, store } from '../store';

const props = defineProps<{ project?: CatalogProject | null }>();
const cat = store.cat!;
const p0 = props.project || null;
const isNew = !p0;
const clients = cat.clients.filter((c) => !c.archived || (p0 && c.id === p0.client_id));
const p = p0 || { name: '', client_id: clients[0]?.id, color: cat.palette[cat.projects.length % cat.palette.length],
  task_ids: cat.tasks.filter((t) => t.common && !t.archived).map((t) => t.id), task_rates: {} as Record<number, number>, archived: 0 };
const name = ref(p.name);
const client = ref(p.client_id);
const color = ref(p.color);
const tasks = cat.tasks.filter((t) => !t.archived || p.task_ids.includes(t.id));
const checks = reactive(Object.fromEntries(tasks.map((t) => [t.id, p.task_ids.includes(t.id)])) as Record<number, boolean>);
// blank = the task's own rate; a number = this project's rate for it
const own = p.task_rates || {};
const rates = reactive(Object.fromEntries(tasks.map((t) => [t.id, own[t.id] != null ? own[t.id] : ''])) as Record<number, number | string>);
const arch = ref(!!p.archived);
const err = ref('');
const hint = (isNew ? 'Common tasks are ticked for you.' : 'Tasks with time logged stay attached.') + ' Leave a rate blank to use the task’s own.';

async function save() {
  try {
    await call('saveProject', { id: p0?.id, name: name.value, client_id: Number(client.value), color: color.value, archived: arch.value,
      task_ids: tasks.filter((t) => checks[t.id]).map((t) => t.id),
      task_rates: Object.fromEntries(tasks.map((t) => [t.id, String(rates[t.id]).trim()])) });
    closeModal();
  } catch (x) { err.value = errMsg(x); }
}
async function del() {
  if (!(await confirmDanger(`Delete “${p.name}”?`, 'This can’t be undone.'))) return;
  try { await call('deleteProject', { id: p0!.id }); closeModal(); } catch (x) { err.value = errMsg(x); }
}
</script>

<template>
  <Modal :title="isNew ? 'New Project' : 'Edit Project'">
    <Field label="Name"><input v-model="name" class="in" placeholder="e.g. Website Redesign"></Field>
    <Field label="Client">
      <select v-model="client" class="in"><option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option></select>
    </Field>
    <Field label="Color">
      <div class="swatches"><button v-for="col in cat.palette" :key="col" :class="'sw' + (col === color ? ' on' : '')" :style="{ background: col }" @click="color = col"></button></div>
    </Field>
    <Field label="Tasks" :hint="hint">
      <div v-if="cat.tasks.length" class="tasklist">
        <div v-for="t in tasks" :key="t.id" class="check">
          <label class="check" style="margin: 0; flex: 1"><input v-model="checks[t.id]" type="checkbox">{{ t.name }}<span v-if="t.common" class="badge">Common</span></label>
          <input v-model="rates[t.id]" class="in sm num rate" type="number" min="0" step="0.01" :placeholder="t.rate ? String(t.rate) : '0'" :title="`Rate on this project. Blank = the task’s rate (${t.rate || 0}/h).`">
          <span class="muted" style="font-size: 12px">/h</span>
        </div>
      </div>
      <div v-else class="muted">No tasks yet — create some under Tasks.</div>
    </Field>
    <label v-if="!isNew" class="check" style="margin-top: 14px"><input v-model="arch" type="checkbox">Archived — hide from timers and pickers</label>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button v-if="!isNew" class="btn danger ghost" @click="del">Delete</button>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn primary" @click="save">Save Project</button>
    </template>
  </Modal>
</template>
