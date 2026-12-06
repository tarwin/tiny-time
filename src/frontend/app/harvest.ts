// Harvest in and out, from Import & Export, Reports and Invoices.
import type { ReportFilter, Ymd } from '@shared/types.ts';
import { call, errMsg } from '../lib/api';
import HarvestInvoicesModal from './modals/HarvestInvoicesModal.vue';
import { go, openModal } from './store';

export async function harvestImport() {
  try {
    const r = await call('importHarvest');
    if (!r) return;
    const inv = r.invoiced || [];
    if (r.entries) {
      await tiny.dialog.alert('Imported from Harvest', { detail: `${r.entries} time entries, ${(r.seconds / 3600).toFixed(1)} hours.`
        + (r.duplicates ? ` ${r.duplicates} were already here and were skipped.` : '') });
    }
    if (!inv.length) { if (r.entries) go('reports'); return; }
    go('invoices');
    // the import is done by now: what's left is saying which invoices the time was on
    try {
      const left = (await call('entriesByIds', { ids: inv })).filter((e) => !e.invoice_id);
      if (left.length) openModal(HarvestInvoicesModal, { ids: left.map((e) => e.id) });
    } catch (x) {
      tiny.dialog.alert('Couldn’t set up the Harvest invoices', { detail: errMsg(x) + '\n\nYour time was imported. Import the same file again to come back to this step.' });
    }
  } catch (x) { tiny.dialog.alert('Couldn’t import that file', { detail: errMsg(x) }); }
}

export async function harvestExport(range?: { from?: Ymd; to?: Ymd } & ReportFilter) {
  try {
    const r = await call('exportHarvest', range || {});
    if (r) tiny.notify('Exported for Harvest', `${r.entries} entries → ${r.path}`);
  } catch (x) { tiny.dialog.alert('Couldn’t export', { detail: errMsg(x) }); }
}
