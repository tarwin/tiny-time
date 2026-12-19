<script setup lang="ts">
// a time entry: new (a timer when there's no duration and it's today), or edit
import { computed, ref } from 'vue';
import type { Entry } from '@shared/types.ts';
import { fmtHM, parseDuration } from '@shared/dates.ts';
import { call, errMsg } from '../../lib/api';
import ProjectSelect from '../../components/ProjectSelect.vue';
import TaskSelect from '../../components/TaskSelect.vue';
import Modal from '../components/Modal.vue';
import Field from '../components/Field.vue';
import { closeModal, isRunning, store } from '../store';
import { fmtDay } from '../format';

const props = defineProps<{ entry?: Entry | null; date?: string }>();
const e = props.entry || null;
const cat = store.cat!;
const isRun = !!e && isRunning(e);
const def = e || store.running;                    // new entries default to what you're tracking
const project = ref<number | null>(def ? def.project_id : null);
const task = ref<number | null>(def ? def.task_id : null);
const date = ref(e ? e.date : props.date || store.time.sel || store.today);
const notes = ref(e ? e.notes : '');
const dur = ref(e ? fmtHM(e.seconds) : '');
const err = ref('');
const order = store.entryFirst === 'duration' ? ['duration', 'notes'] : ['notes', 'duration'];   // Settings › General
const label = computed(() => (e ? 'Save' : dur.value.trim() || date.value !== store.today ? 'Save Entry' : 'Start Timer'));

async function save() {
  const raw = dur.value.trim();
  let seconds = isRun ? store.running!.seconds : 0;
  if (raw && !isRun) {
    const s = parseDuration(raw);
    if (s == null) { err.value = 'Try a duration like 1:30, 1.5 or 90m.'; return; }
    seconds = s;
  }
  if (!project.value) { err.value = 'Choose a project.'; return; }
  if (!task.value) { err.value = 'This project has no tasks yet — add some under Projects.'; return; }
  try {
    await call('saveEntry', { id: e ? e.id : undefined, project_id: project.value, task_id: task.value, notes: notes.value,
      date: date.value || store.today, seconds, start: !e && !raw && date.value === store.today });
    closeModal();
  } catch (x) { err.value = errMsg(x); }
}
async function del() { await call('deleteEntry', { id: e!.id }); closeModal(); }
</script>

<template>
  <Modal :title="e ? 'Edit Time Entry' : 'New Time Entry'">
    <div v-if="e && e.invoice_id" class="hint" style="margin-top: 0; margin-bottom: 6px">On invoice {{ e.invoice_number || '' }} ({{ fmtDay(e.invoice_date) }}). Changing it here doesn’t change what that invoice billed.</div>
    <Field label="Project"><ProjectSelect v-model="project" :cat="cat" /></Field>
    <Field label="Task"><TaskSelect v-model="task" :cat="cat" :project-id="project" /></Field>
    <template v-for="f in order" :key="f">
      <Field v-if="f === 'notes'" label="Notes"><textarea v-model="notes" class="in" rows="3" placeholder="Notes (optional)"></textarea></Field>
      <div v-else class="cols">
        <div><Field label="Date"><input v-model="date" class="in" type="date"></Field></div>
        <div><Field label="Duration"><input v-model="dur" class="in num" placeholder="Empty = start a timer · 1:30 · 1.5 · 90m" :disabled="isRun" @keydown.enter="save"></Field></div>
      </div>
    </template>
    <div class="err">{{ err }}</div>
    <template #actions>
      <button v-if="e" class="btn danger ghost" @click="del">Delete</button>
      <span class="grow"></span>
      <button class="btn" @click="closeModal">Cancel</button>
      <button class="btn primary" @click="save">{{ label }}</button>
    </template>
  </Modal>
</template>
