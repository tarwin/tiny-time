<script setup lang="ts">
// a labelled field in a form: the label, the input (slot), and a hint under it
defineProps<{ label: string; hint?: string }>();
</script>

<template>
  <label class="f">{{ label }}</label>
  <slot />
  <div v-if="hint" class="hint">{{ hint }}</div>
</template>
