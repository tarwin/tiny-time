// invoice.html (the preview window) and invoice-pdf.html (the hidden window
// that writes the PDF) share this; body[data-mode] says which.
import { createApp } from 'vue';
import '../styles/common.css';
import '../styles/invoice.css';
import { setupPage } from '../lib/page';
import InvoiceApp from './InvoiceApp.vue';
import PdfApp from './PdfApp.vue';

setupPage();
const pdf = document.body.dataset.mode === 'pdf';
createApp(pdf ? PdfApp : InvoiceApp).mount(pdf ? '#desk' : '#invoice');
