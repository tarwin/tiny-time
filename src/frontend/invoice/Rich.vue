<script setup lang="ts">
// your text on the invoice: {placeholders}, **bold** and links, never HTML
import { computed } from 'vue';
import { richParts } from '@shared/invoice.ts';

const props = defineProps<{ text: string; vars: Record<string, string>; cls?: string }>();
const parts = computed(() => richParts(props.text, props.vars));
</script>

<template>
  <div :class="cls ? 'pre ' + cls : 'pre'"><template v-for="(p, i) in parts" :key="i"><b v-if="p.t === 'bold'">{{ p.s }}</b><a v-else-if="p.t === 'link'" :href="p.href">{{ p.s }}</a><template v-else>{{ p.s }}</template></template></div>
</template>
