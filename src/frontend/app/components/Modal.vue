<script setup lang="ts">
// A modal's frame: title, body, and the buttons along the bottom (#actions).
// Opened with openModal(Component, props); the backdrop and Esc close it.
import { onMounted, ref } from 'vue';

defineProps<{ title: string; cls?: string }>();
const el = ref<HTMLElement>();
onMounted(() => setTimeout(() => {
  const f = el.value?.querySelector<HTMLElement>('input:not([type=checkbox]):not([disabled]), select, textarea');
  f?.focus();
}, 30));
</script>

<template>
  <div ref="el" :class="['modal', cls]">
    <h3>{{ title }}</h3>
    <div class="mb"><slot /></div>
    <div class="mf"><slot name="actions" /></div>
  </div>
</template>
