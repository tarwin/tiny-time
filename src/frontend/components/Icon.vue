<script setup lang="ts">
// a line icon from the sprite (lib/icons.svg), in currentColor
defineProps<{ name: string }>();
</script>

<template>
  <svg class="ic"><use :href="'#i-' + name" /></svg>
</template>
