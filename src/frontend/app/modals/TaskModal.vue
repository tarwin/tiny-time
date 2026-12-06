<script setup lang="ts">
// a task: its name, hourly rate, and whether new projects get it
import { ref } from 'vue';
import type { CatalogTask } from '@shared/types.ts';
import { call, errMsg } from '../../lib/api';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, confirmDanger } from '../store';

const props = defineProps<{ task?: CatalogTask | null }>();
const t = props.task || { name: '', rate: 0, common: 0, archived: 0 };
const id = props.task ? props.task.id : undefined;
const name = ref(t.name);
const rate = ref<number | ''>(t.rate || '');
const common = ref(!!t.common);
const addAll = ref(false);
const arch = ref(!!t.archived);
const err = ref('');

async function save() {
  try {
    await call('saveTask', { id, name: name.value, rate: Number(rate.value) || 0, common: common.value, archived: arch.value, add_to_all: common.value && addAll.value });
    closeModal();
  } catch (x) { err.value = errMsg(x); }
}
async function del() {
  if (!(await confirmDanger(`Delete “${t.name}”?`, 'It will be removed from every project.'))) return;
  try { await call('deleteTask', { id: id! }); closeModal(); } catch (x) { err.value = errMsg(x); }
}
</script>

<template>
  <Modal :title="id ? 'Edit Task' : 'New Task'">
    <Field label="Name"><input v-model="name" class="in" placeholder="e.g. Design"></Field>
    <Field label="Hourly rate" hint="Charged in each client’s own currency."><input v-model="rate" class="in num" type="number" min="0" step="0.01" placeholder="0 = non-billable"></Field>
    <label class="check" style="margin-top: 14px"><input v-model="common" type="checkbox">Common task — add automatically to every new project</label>
    <label v-show="common" class="check" style="margin-left: 23px"><input v-model="addAll" type="checkbox">Also add it to all existing projects</label>
    <label v-if="id" class="check"><input v-model="arch" type="checkbox">Archived — hide from timers and pickers</label>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button v-if="id" class="btn danger ghost" @click="del">Delete</button>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn primary" @click="save">Save Task</button>
    </template>
  </Modal>
</template>
