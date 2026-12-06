<script setup lang="ts" generic="T extends string">
// a segmented control: one of a few options
defineProps<{ options: [T, string][] }>();
const model = defineModel<T>({ required: true });
</script>

<template>
  <div class="seg"><button v-for="[v, l] in options" :key="v" :class="v === model ? 'on' : ''" @click="model = v">{{ l }}</button></div>
</template>
