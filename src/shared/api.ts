// The backend's api, as the pages call it: tiny.api.call(name, params).
// main.ts implements every method with these types (ApiImpl), and the pages'
// call() takes its types from here, so a renamed field or a changed result is
// a type error on both sides instead of a blank on screen.

import type {
  Appearance, Business, Catalog, CatalogClient, CsvInvoice, Entry, HarvestImportResult, InvoiceListRow, InvoicePreview,
  InvoiceSelection, InvoiceStatus, InvoiceUpdate, InvoiceView, NewInvoice, PopAnchor, PopSnapshot, Prefs, ReportFilter,
  ReportRow, ShortcutId, Unbilled, UpdateState, Ymd,
} from './types.ts';

export type View = 'time' | 'reports' | 'invoices' | 'clients' | 'projects' | 'tasks' | 'data' | 'settings';

type Range = { from: Ymd; to: Ymd };
type IdArg = { id: number };

export interface Api {
  // the popover
  popHello(): { anchor: PopAnchor | null; detached: boolean; view: 'new' | null; accent: string; appearance: Appearance };
  popState(p: { date?: Ymd | null }): PopSnapshot;
  hidePopover(): true;
  blurPopover(): true;
  setDetached(p: { detached: boolean; x?: number; y?: number; w?: number; h?: number }): { detached: boolean };
  saveWinRect(p: { x: number; y: number; w: number; h: number }): boolean;
  setModal(p: { on: boolean }): true;

  // the app window
  openApp(p: { view?: View | 'new' }): true;
  appHello(): { view: View | 'new' | null; weekStart: 0 | 1; entryFirst: Prefs['entryFirst']; india: boolean; accent: string; appearance: Appearance };

  // clients, projects, tasks
  catalog(): Catalog;
  saveClient(p: Omit<Partial<CatalogClient>, 'archived'> & { name: string; archived?: boolean | 0 | 1 }): number;
  deleteClient(p: IdArg): true;
  saveProject(p: { id?: number; name: string; client_id: number; color: string; archived?: boolean;
    task_ids?: number[]; task_rates?: Record<number, string | number | null> }): number;
  deleteProject(p: IdArg): true;
  saveTask(p: { id?: number; name: string; rate: number; common: boolean; archived: boolean; add_to_all?: boolean }): number;
  deleteTask(p: IdArg): true;

  // time
  today(): Ymd;
  entries(p: Range): { entries: Entry[]; running: Entry | null; today: Ymd };
  /** start: begin a timer on the new entry (stopping any other) */
  saveEntry(p: { id?: number; project_id: number; task_id: number; notes: string; date: Ymd; seconds: number; start?: boolean }): number;
  deleteEntry(p: IdArg): true;
  startEntry(p: IdArg): number;
  stopTimer(): true;

  // reports and exports
  report(p: Range & ReportFilter): { rows: ReportRow[]; catalog: Catalog; today: Ymd };
  exportCSV(p: Range & ReportFilter): string | null;
  /** no range: everything */
  exportHarvest(p: Partial<Range> & ReportFilter): { path: string; entries: number } | null;
  importHarvest(): HarvestImportResult | null;

  // invoices
  invoices(): { invoices: InvoiceListRow[]; unbilled: Unbilled[]; today: Ymd };
  invoicePreview(p: InvoiceSelection): InvoicePreview;
  createInvoice(p: NewInvoice): { id: number; tally: TallyResult | null };
  updateInvoice(p: InvoiceUpdate): true;
  deleteInvoice(p: IdArg): true;
  sendToTally(p: IdArg): TallyResult;
  entriesByIds(p: { ids: number[] }): Entry[];
  copyInvoicePrompt(): boolean;
  readInvoiceCSV(): { invoices: CsvInvoice[]; skipped: number } | null;

  // the printable invoice
  /** id 0 opens the sample invoice; style opens the style panel beside it */
  openInvoice(p: IdArg & { style?: boolean }): true;
  openInvoiceStyle(): true;
  invHello(): { id: number | null; style: boolean; accent: string; appearance: Appearance };
  /** id 0 (or none): the sample invoice, as draft, sent or paid, and long: 25 lines */
  invoiceDoc(p: { id: number | null; sample?: { status?: InvoiceStatus; long?: boolean } }): InvoiceView;
  setInvoiceStatus(p: IdArg & { status: InvoiceStatus; paid_on?: Ymd | '' }): true;
  saveInvoicePDF(p: IdArg): { path: string } | null;
  pdfHello(): { id: number; path: string; accent: string } | null;
  pdfDone(p: { error?: string }): true;
  chooseLogo(): string | null;
  getInvoiceCSS(): { css: string; path: string; starter?: boolean };
  saveInvoiceCSS(p: { css: string }): true;
  /** sheet: the sheet's HTML; base: Tiny Time's own CSS for it. The page
   *  links to invoice-style.css itself, so editing that file changes both */
  exportInvoiceHTML(p: { sheet: string; base: string; title: string; paper: string }): { path: string } | null;
  revealInvoiceCSS(): true;

  // settings
  getPrefs(): { prefs: Prefs; autostart: boolean | 'enabled' | 'disabled' | 'unsupported' | string; dataDir: string };
  setPrefs(p: Partial<Omit<Prefs, 'business'>> & { business?: Partial<Business> }): Prefs;
  setAutostart(p: { enabled: boolean }): boolean | string;
  setShortcut(p: { id: ShortcutId; combo: string | null }): { ok: boolean; shortcuts: Prefs['shortcuts'] };
  updateState(): UpdateState;
  checkUpdate(): UpdateState;
  installUpdate(): true;
  revealData(): true;
  seedSample(): true;
  wipeAll(): true;
  openHelp(p: { page?: string }): true;
}

export interface TallyResult { opened: boolean; saved?: string | null }

export type ApiName = keyof Api;
export type ApiParams<K extends ApiName> = Parameters<Api[K]> extends [] ? Record<string, never> | undefined : Parameters<Api[K]>[0];
export type ApiResult<K extends ApiName> = ReturnType<Api[K]>;

// What the backend pushes: app.push(name, data) → tiny.api.on(name, fn)
export interface Events {
  /** each second while a timer runs */
  tick: { id: number; seconds: number };
  /** something changed: reload */
  changed: Record<string, never>;
  /** the app window should show a view */
  view: { view: View | 'new' };
  update: UpdateState;
  theme: { accent?: string; appearance?: Appearance };
  /** the popover was shown */
  shown: { anchor: PopAnchor | null; detached: boolean; view: 'new' | null };
  /** the popover was torn off or put back */
  mode: { detached: boolean; anchor?: PopAnchor };
  /** the invoice window should show another invoice */
  invoice: { id: number; style?: boolean };
  /** the screenshot tour sets a scene */
  tour: TourStep;
}

export interface TourStep {
  sheet?: 'new' | null;
  timeMode?: 'day' | 'week';
  weeksBack?: number;
  preset?: string;
  modal?: 'client' | 'project' | 'invoice' | null;
}
