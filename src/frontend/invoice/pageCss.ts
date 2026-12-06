// Two <style>s the invoice page adds: the paper size for printing, and your
// own CSS (after invoice.css, so it wins).
import { PAPER } from '@shared/countries.ts';
import type { Paper } from '@shared/types.ts';

function styleEl(id: string) {
  let st = document.getElementById(id) as HTMLStyleElement | null;
  if (!st) { st = document.createElement('style'); st.id = id; document.head.append(st); }
  return st;
}
export const setCustomCSS = (css: string) => { styleEl('custom-css').textContent = css || ''; };
export const setPageSize = (paper: Paper) => { styleEl('pagesize').textContent = `@page { size: ${(PAPER[paper] || PAPER.a4).css}; margin: 0; }`; };
