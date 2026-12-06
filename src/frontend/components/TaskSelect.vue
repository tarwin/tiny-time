<script setup lang="ts">
// the chosen project's tasks; when the task chosen isn't one of them, the first
import { computed, watch } from 'vue';
import type { Catalog } from '@shared/types.ts';
import { tasksFor } from '../lib/catalog';

const props = defineProps<{ cat: Catalog; projectId: number | null }>();
const model = defineModel<number | null>({ required: true });
const tasks = computed(() => tasksFor(props.cat, props.projectId, model.value));
watch(tasks, (ts) => { if (!ts.some((t) => t.id === model.value)) model.value = ts[0]?.id ?? null; }, { immediate: true });
</script>

<template>
  <select class="in" :value="model ?? ''" @change="model = Number(($event.target as HTMLSelectElement).value) || null">
    <option v-if="!tasks.length" value="">{{ projectId ? 'No tasks on this project' : '—' }}</option>
    <option v-for="t in tasks" :key="t.id" :value="t.id">{{ t.name }}</option>
  </select>
</template>
