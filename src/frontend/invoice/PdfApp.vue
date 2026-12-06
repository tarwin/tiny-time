<script setup lang="ts">
// The hidden PDF window, exactly one sheet in size: draw the invoice, wait
// for the logo and fonts, write the PDF, tell the backend (main.ts renderPDF).
import { nextTick, onMounted, ref } from 'vue';
import type { InvoiceView } from '@shared/types.ts';
import { call, errMsg } from '../lib/api';
import { DEFAULT_ACCENT } from '../lib/theme';
import InvoiceSheet from './InvoiceSheet.vue';
import { setCustomCSS, setPageSize } from './pageCss';

const doc = ref<InvoiceView | null>(null);
const accent = ref(DEFAULT_ACCENT);

onMounted(async () => {
  const job = await call('pdfHello');
  if (!job) return;
  try {
    const d = await call('invoiceDoc', { id: job.id });
    setPageSize(d.business.paper);
    setCustomCSS(d.css);
    accent.value = job.accent || DEFAULT_ACCENT;
    doc.value = d;
    await nextTick();
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    await document.fonts.ready;
    // a hidden window gets no animation frames: give layout a moment instead
    await new Promise((r) => setTimeout(r, 300));
    await tiny.win.printToPDF(job.path);
    await call('pdfDone', {});
  } catch (x) {
    await call('pdfDone', { error: errMsg(x) });
  }
});
</script>

<template>
  <InvoiceSheet v-if="doc" :doc="doc" :accent="accent" />
</template>
