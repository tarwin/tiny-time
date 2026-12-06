// Bits the Invoices page and its dialogs share.
import type { Invoice } from '@shared/types.ts';
import { call, errMsg } from '../lib/api';

export const isOverdue = (i: Pick<Invoice, 'status' | 'due_date'>, t: string) => i.status !== 'paid' && !!i.due_date && i.due_date < t;

export async function tallySend(id: number) {
  try { await call('sendToTally', { id }); } catch (x) { tiny.dialog.alert('Couldn’t send it to Tiny Tally', { detail: errMsg(x) }); }
}
