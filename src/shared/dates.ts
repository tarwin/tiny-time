// Dates as 'YYYY-MM-DD' strings in local time. Never toISOString: that's UTC
// and can be a day off. Used by the backend and the pages alike (no Intl: the
// backend has none).

import type { Ymd } from './types.ts';

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date): Ymd => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
export const todayYmd = (): Ymd => ymd(new Date());
export const parseYmd = (s: Ymd) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const isYmd = (s: unknown): s is Ymd => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const addDays = (s: Ymd, n: number): Ymd => { const d = parseYmd(s); d.setDate(d.getDate() + (Number(n) || 0)); return ymd(d); };

/** the 7 days of s's week; weekStart 1 = Monday, 0 = Sunday */
export function weekOf(s: Ymd, weekStart = 1): Ymd[] {
  const d = parseYmd(s);
  const back = (d.getDay() - weekStart + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + i)));
}

/** "Today, 5 Dec", "Yesterday, 4 Dec", "Mon, 30 Nov", with the year when it isn't this one */
export function dayLabel(s: Ymd, today: Ymd) {
  const d = parseYmd(s);
  const diff = Math.round((d.getTime() - parseYmd(today).getTime()) / 864e5);
  const tail = d.getDate() + ' ' + MON[d.getMonth()];
  if (diff === 0) return 'Today, ' + tail;
  if (diff === -1) return 'Yesterday, ' + tail;
  if (diff === 1) return 'Tomorrow, ' + tail;
  return DOW[d.getDay()] + ', ' + tail + (d.getFullYear() !== parseYmd(today).getFullYear() ? ' ' + d.getFullYear() : '');
}

/** "30 Nov 2026", or in the US "Nov 30, 2026" */
export function fmtDate(s: Ymd | '' | null | undefined, us = false) {
  if (!s) return '';
  const d = parseYmd(s);
  return us ? `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
}

/** "18 Jun – 9 Sep 2026", "3 – 17 Jun 2026", "17 Jun 2026" */
export function period(from: Ymd, to: Ymd) {
  const a = parseYmd(from), b = parseYmd(to);
  const end = `${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
  if (from === to) return end;
  if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()} ${MON[a.getMonth()]} ${a.getFullYear()} – ${end}`;
  if (a.getMonth() !== b.getMonth()) return `${a.getDate()} ${MON[a.getMonth()]} – ${end}`;
  return `${a.getDate()} – ${end}`;
}

/** India's financial year runs April to March: "2026-07-01" → "2026-27" */
export function financialYear(date: Ymd) {
  const y = Number(date.slice(0, 4)), start = Number(date.slice(5, 7)) >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}

// ── durations ────────────────────────────────────────────────────────────────
/** 5400 → "1:30" */
export const fmtHM = (s: number) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 3600) + ':' + pad2(Math.floor((s % 3600) / 60)); };
/** 5400 → "1:30:00" */
export const fmtHMS = (s: number) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 3600) + ':' + pad2(Math.floor((s % 3600) / 60)) + ':' + pad2(s % 60); };
/** 5400 → "1.50" */
export const fmtHours = (s: number) => (s / 3600).toFixed(2);

/** "1:30", "1.5", "90m", "1h 30m" → seconds; '' → 0; nonsense → null */
export function parseDuration(input: string): number | null {
  const str = String(input || '').trim().toLowerCase();
  if (!str) return 0;
  let m: RegExpMatchArray | null;
  if ((m = str.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/))) return (+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] || 0));
  if ((m = str.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/)) && (m[1] || m[2])) return Math.round((+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60);
  if (/^\d+(?:\.\d+)?$/.test(str)) return Math.round(parseFloat(str) * 3600);
  return null;
}
