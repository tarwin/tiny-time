<script setup lang="ts">
// "Show archived" on the Clients, Projects and Tasks pages; one setting for all three
import { store } from '../store';
</script>

<template>
  <label class="check" style="margin: 0"><input v-model="store.showArchived" type="checkbox">Show archived</label>
</template>
