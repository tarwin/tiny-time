// What every page does first: the icon sprite, the theme, and no browser
// context menu outside text fields.
import sprite from './icons.svg?raw';
import { watchTheme } from './theme';

export function setupPage() {
  document.body.insertAdjacentHTML('afterbegin', sprite);
  addEventListener('contextmenu', (e) => {
    if (!(e.target as Element).closest?.('input, textarea, [contenteditable], .cm-editor')) e.preventDefault();
  });
  watchTheme();
}
