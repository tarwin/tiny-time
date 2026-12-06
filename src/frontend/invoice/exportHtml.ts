// Export…: the sheet as it's drawn now, with the part of invoice.css that
// styles it. The backend writes the page and links your invoice-style.css.
import invoiceCss from '../styles/invoice.css?raw';
import { call } from '../lib/api';

// invoice.css's sheet and built-in styles sit between these two comments
const FROM = '/* the sheet */', TO = '/* the PDF window';

export function sheetCss() {
  const a = invoiceCss.indexOf(FROM), b = invoiceCss.indexOf(TO);
  return a >= 0 && b > a ? invoiceCss.slice(a, b).trim() : invoiceCss;
}

export async function exportHtml(title: string, paper: string) {
  const el = document.querySelector('.sheet');
  if (!el) return null;
  // Vue leaves <!--v-if--> placeholders: nobody needs them in a file
  const sheet = el.outerHTML.replace(/<!--[\s\S]*?-->/g, '');
  return call('exportInvoiceHTML', { sheet, base: sheetCss(), title, paper });
}
