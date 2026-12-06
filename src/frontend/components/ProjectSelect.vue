<script setup lang="ts">
// active projects grouped under their client (an archived one shows only
// when it's the one already chosen)
import { computed } from 'vue';
import type { Catalog } from '@shared/types.ts';
import { projectGroups } from '../lib/catalog';

const props = withDefaults(defineProps<{ cat: Catalog; placeholder?: string }>(), { placeholder: 'Choose a project…' });
const model = defineModel<number | null>({ required: true });
const groups = computed(() => projectGroups(props.cat, model.value));
</script>

<template>
  <select class="in" :value="model ?? ''" @change="model = Number(($event.target as HTMLSelectElement).value) || null">
    <option value="">{{ placeholder }}</option>
    <optgroup v-for="g in groups" :key="g.client.id" :label="g.client.name">
      <option v-for="p in g.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
    </optgroup>
  </select>
</template>
