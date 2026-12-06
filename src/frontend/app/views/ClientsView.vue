<script setup lang="ts">
// Clients: who you bill, with their currency, terms, tax and discount.
import { computed } from 'vue';
import type { CatalogClient } from '@shared/types.ts';
import { termsLabel } from '../../lib/format';
import PageTop from '../components/PageTop.vue';
import ArchivedToggle from '../components/ArchivedToggle.vue';
import ClientModal from '../modals/ClientModal.vue';
import { openModal, store } from '../store';

const list = computed(() => store.cat!.clients.filter((c) => store.showArchived || !c.archived));
const edit = (c?: CatalogClient) => openModal(ClientModal, { client: c || null });
</script>

<template>
  <PageTop title="Clients">
    <span class="grow"></span>
    <ArchivedToggle />
    <button class="btn primary" @click="edit()">+ New Client</button>
  </PageTop>
  <div v-if="!list.length" class="card empty-note">
    <div>No clients yet. A client holds your billing details — currency, payment terms, tax and discount.</div>
    <button class="btn primary" @click="edit()">Add Your First Client</button>
  </div>
  <div v-else class="card">
    <table class="grid">
      <thead>
        <tr><th>Name</th><th>Currency</th><th>Terms</th><th class="r">Tax</th><th class="r">Discount</th><th class="r">Projects</th></tr>
      </thead>
      <tbody>
        <tr v-for="c in list" :key="c.id" class="click" @click="edit(c)">
          <td>
            <b>{{ c.name }}</b><span v-if="c.archived" class="badge grey">Archived</span>
            <div v-if="c.address" class="muted" style="font-size: 12px">{{ c.address.split('\n')[0] }}</div>
          </td>
          <td>{{ c.currency }}</td>
          <td>{{ termsLabel(c.terms_days) }}</td>
          <td class="r">{{ c.tax_pct ? c.tax_pct + '%' : '—' }}</td>
          <td class="r">{{ c.discount_pct ? c.discount_pct + '%' : '—' }}</td>
          <td class="r">{{ c.project_count }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
