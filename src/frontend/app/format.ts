import { MON, parseYmd } from '@shared/dates.ts';
import { money } from '../lib/format';

export const fmtDay = (s: string | null | undefined) => { if (!s) return ''; const d = parseYmd(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
export const fmtPeriod = (a: string | null, b: string | null) => (!a ? '' : a === b || !b ? fmtDay(a) : fmtDay(a) + ' – ' + fmtDay(b));
/** amounts in several currencies: "$1,200.00 + €300.00" */
export const sumMoney = (byCur: Record<string, number>) => Object.entries(byCur).filter(([, v]) => v).map(([c, v]) => money(v, c)).join(' + ') || money(0, 'USD');
