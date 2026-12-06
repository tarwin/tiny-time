<script setup lang="ts">
// a page's title row: the title, its "?" help button, then whatever's in the slot
import { call } from '../../lib/api';
import { HELP_PAGES, store } from '../store';
import Icon from '../../components/Icon.vue';

defineProps<{ title: string }>();
</script>

<template>
  <div class="top">
    <slot name="before" />
    <h1 :style="$slots.before ? { marginLeft: '4px' } : undefined">{{ title }}</h1>
    <button class="helpbtn" title="Help with this page" @click="call('openHelp', { page: HELP_PAGES[store.view] })"><Icon name="help" /></button>
    <slot />
  </div>
</template>
