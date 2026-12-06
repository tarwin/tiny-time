// Appearance (system/light/dark) and the accent. Any accent works: we derive
// a darker gradient stop, a soft tint, the color for text ON the accent
// (white or ink, whichever reads), and an "ink" version of the accent for
// use AS text that keeps ≥3.5:1 on the surface — so a pale yellow accent
// still gives readable labels.
import type { Theme } from '@shared/types.ts';
import { on } from './api';

export const DEFAULT_ACCENT = '#22a676';
export const ACCENTS: [string, string][] = [['#22a676', 'Green'], ['#2a78d6', 'Blue'], ['#6250d6', 'Violet'], ['#d6457e', 'Pink'],
  ['#d9464f', 'Red'], ['#e8833a', 'Orange'], ['#e0b100', 'Yellow'], ['#1a9bb0', 'Teal'], ['#5f6670', 'Graphite']];

type RGB = number[];
const hexRGB = (hx: string): RGB => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
const rgbHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t);
function lum(c: RGB) {
  const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: RGB, b: RGB) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const theme: Required<Theme> = { accent: DEFAULT_ACCENT, appearance: 'system' };
const darkMQ = matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(t: Theme = {}) {
  if (t.accent) theme.accent = /^#[0-9a-f]{6}$/i.test(t.accent) ? t.accent : DEFAULT_ACCENT;
  if (t.appearance) theme.appearance = t.appearance === 'light' || t.appearance === 'dark' ? t.appearance : 'system';
  const root = document.documentElement;
  if (theme.appearance === 'system') root.removeAttribute('data-theme'); else root.dataset.theme = theme.appearance;
  const dark = theme.appearance === 'dark' || (theme.appearance === 'system' && darkMQ.matches);
  const a = hexRGB(theme.accent);
  const surface = dark ? [31, 32, 35] : [255, 255, 255];
  let ink = a;
  for (let i = 0; i < 20 && contrast(ink, surface) < 3.5; i++) ink = mix(ink, dark ? [255, 255, 255] : [0, 0, 0], 0.08);
  const st = root.style;
  st.setProperty('--accent', theme.accent);
  st.setProperty('--accent2', rgbHex(mix(a, [0, 0, 0], 0.18)));
  st.setProperty('--accent-soft', `rgba(${a.join(',')}, ${dark ? 0.22 : 0.14})`);
  st.setProperty('--accent-ink', rgbHex(ink));
  st.setProperty('--on-accent', contrast(a, [255, 255, 255]) >= 2.6 ? '#ffffff' : '#1d1f22');
}
export const currentAccent = () => theme.accent;

export function watchTheme() {
  darkMQ.addEventListener('change', () => applyTheme());
  on('theme', (t) => applyTheme(t));
}
