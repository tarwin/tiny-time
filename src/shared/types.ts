// What the backend and the pages pass each other. Rows are as db.ts selects
// them: sqlite gives booleans as 0/1 and missing joins as null.

export type Ymd = string;                 // 'YYYY-MM-DD', local time
export type Flag = 0 | 1;

// ── catalog ──────────────────────────────────────────────────────────────────
export interface Client {
  id: number;
  name: string;
  address: string;
  currency: string;
  terms_days: number;
  tax_pct: number;
  discount_pct: number;
  archived: Flag;
  created_at: number;
  // India's GST needs these; tax_id is the client's ABN, VAT number… elsewhere
  tax_id: string;
  state: string;
  country: string;
  sac: string;
}
export interface CatalogClient extends Client { project_count: number }

export interface Project {
  id: number;
  client_id: number;
  name: string;
  color: string;
  archived: Flag;
  created_at: number;
}
export interface CatalogProject extends Project {
  entry_count: number;
  task_ids: number[];
  /** task id → this project's rate for it, where it differs from the task's own */
  task_rates: Record<number, number>;
}

export interface Task {
  id: number;
  name: string;
  rate: number;
  common: Flag;
  archived: Flag;
  created_at: number;
}
export interface CatalogTask extends Task { entry_count: number }

export interface Catalog {
  clients: CatalogClient[];
  projects: CatalogProject[];
  tasks: CatalogTask[];
  palette: string[];
}

// ── time ─────────────────────────────────────────────────────────────────────
/** An entry with its project, client, task and invoice joined in. seconds
 *  includes the live stretch of a running timer. */
export interface Entry {
  id: number;
  date: Ymd;
  project_id: number;
  task_id: number;
  notes: string;
  started_at: number;
  created_at: number;
  seconds: number;
  project: string;
  color: string;
  client_id: number;
  client: string;
  currency: string;
  task: string;
  rate: number;
  invoice_id: number | null;
  invoice_number: string | null;
  invoice_date: Ymd | null;
}

/** one row per date · project · task */
export interface ReportRow {
  date: Ymd;
  project_id: number;
  task_id: number;
  client_id: number;
  rate: number;
  seconds: number;
  n: number;
}

export interface ReportFilter {
  client_id?: number | string | null;
  project_id?: number | string | null;
  invoiced?: 'yes' | 'no' | '' | null;
}

// ── invoices ─────────────────────────────────────────────────────────────────
export type InvoiceStatus = 'draft' | 'sent' | 'paid';

export interface Invoice {
  id: number;
  client_id: number;
  project_id: number | null;
  number: string;
  date: Ymd;
  notes: string;
  seconds: number;
  /** billed before tax */
  amount: number;
  /** 1: the amount was typed, not worked out from the time */
  amount_set: Flag;
  currency: string;
  created_at: number;
  tax_pct: number;
  due_date: Ymd | '';
  status: InvoiceStatus;
  paid_on: Ymd | '';
}

/** the Invoices page's list */
export interface InvoiceListRow extends Invoice {
  client: string;
  project: string | null;
  color: string | null;
  n: number;
  first: Ymd | null;
  last: Ymd | null;
  /** what its entries add up to now (they can be edited after) */
  seconds_now: number;
  /** amount plus its tax */
  total: number;
}

/** time not invoiced yet, per project */
export interface Unbilled {
  client_id: number;
  client: string;
  currency: string;
  project_id: number;
  project: string;
  color: string;
  n: number;
  seconds: number;
  amount: number;
  first: Ymd;
  last: Ymd;
  last_invoice: { id: number; number: string; date: Ymd } | null;
}

export interface PreviewLine {
  project: string;
  task: string;
  rate: number;
  seconds: number;
  amount: number;
  from: Ymd;
  to: Ymd;
}
export interface InvoicePreview {
  entry_ids: number[];
  n: number;
  seconds: number;
  amount: number;
  /** after the client's discount, before tax */
  net: number;
  from: Ymd | null;
  to: Ymd | null;
  lines: PreviewLine[];
  client: Pick<Client, 'id' | 'name' | 'currency' | 'tax_pct' | 'discount_pct' | 'terms_days'> | null;
  project_id?: number | null;
  suggested: string;
}

/** which entries an invoice takes: chosen ones, or a client's (and project's) up to a day */
export type InvoiceSelection =
  | { entry_ids: number[] }
  | { client_id: number; project_id?: number | null; to?: Ymd };

export type NewInvoice = InvoiceSelection & {
  number: string;
  date: Ymd;
  /** '' = what the time is worth */
  amount?: string;
  notes?: string;
  due_date?: Ymd;
  status?: InvoiceStatus;
  tally?: boolean;
};

export interface InvoiceUpdate {
  id: number;
  number: string;
  date: Ymd;
  amount: string;
  notes: string;
  due_date: Ymd | '';
  tax_pct: string | number;
  status?: InvoiceStatus;
  paid_on?: Ymd | '';
}

// ── the printable invoice ────────────────────────────────────────────────────
export interface DocLine {
  description: string;
  period?: string;
  hours?: number;
  rate?: number;
  amount: number;
}
export interface InvoiceDoc {
  invoice: {
    id: number; number: string; date: Ymd; due_date: Ymd | ''; notes: string; currency: string;
    status: InvoiceStatus; paid_on: Ymd | ''; tax_pct: number;
    /** the project when there's only one, for the heading */
    project: string;
    period: string;
    hours: number;
  };
  client: Pick<Client, 'name' | 'address' | 'tax_id' | 'state' | 'country' | 'sac' | 'terms_days'>;
  lines: DocLine[];
  net: number;
  tax: number;
  total: number;
}
/** what the invoice window draws: the document, you, and your own CSS */
export interface InvoiceView extends InvoiceDoc {
  business: Business & { paper: Paper };
  /** invoice-style.css when it's turned on, else '' */
  css: string;
  /** a made-up invoice, before you've made one */
  sample?: boolean;
  today: Ymd;
}

// ── settings ─────────────────────────────────────────────────────────────────
export type Paper = 'a4' | 'letter';
export type InvoiceStyle = '' | 'minimal' | 'bold' | 'elegant' | 'compact';
export type CountryCode = '' | 'AU' | 'CA' | 'GB' | 'IN' | 'NZ' | 'US';

/** you, as your invoices show you */
export interface Business {
  country: CountryCode;
  name: string;
  tax_id: string;
  registered: boolean;
  from: string;
  payment: string;
  footer: string;
  /** '' = the usual for the country */
  paper: Paper | '';
  /** a data: URL */
  logo: string;
  style: InvoiceStyle;
  custom_css: boolean;
}

export type Appearance = 'system' | 'light' | 'dark';
export type ShortcutId = 'sc_pop' | 'sc_timer' | 'sc_new' | 'sc_app';

/** which the entry form asks for first, after the project and task */
export type EntryFirst = 'notes' | 'duration';

export interface Prefs {
  idleEnabled: boolean;
  idleMinutes: number;
  weekStart: 0 | 1;
  entryFirst: EntryFirst;
  /** follows business.country === 'IN' */
  india: boolean;
  accent: string;
  appearance: Appearance;
  shortcuts: Partial<Record<ShortcutId, string>>;
  harvestName: { first: string; last: string };
  business: Business;
}

export interface Theme { accent?: string; appearance?: Appearance }

export interface UpdateState {
  current: string;
  latest: string | null;
  notes: string | null;
  checkedAt: number;
  checking: boolean;
  installing: boolean;
  error: string;
}

// ── the popover ──────────────────────────────────────────────────────────────
export interface PopAnchor { x: number; y: number; pointer: number; side: 'up' | 'down' }

export interface PopSnapshot {
  today: Ymd;
  selDate: Ymd;
  weekStart: 0 | 1;
  entryFirst: EntryFirst;
  week: { date: Ymd; total: number }[];
  entries: Entry[];
  running: Entry | null;
  summary: { today: number; week: number; month: number };
  /** no clients yet: show the welcome */
  empty: boolean;
  catalog: Catalog;
}

// ── import ───────────────────────────────────────────────────────────────────
export interface HarvestImportResult {
  entries: number;
  duplicates: number;
  seconds: number;
  clients?: string[];
  projects?: string[];
  tasks?: string[];
  rateNotes?: string[];
  /** ids of entries Harvest says were invoiced, not on an invoice here yet */
  invoiced: number[];
  skipped?: number;
}

/** one invoice from the CSV a chat bot writes from Harvest's invoice PDFs */
export interface CsvInvoice {
  number: string;
  date: Ymd;
  client: string;
  from: Ymd | null;
  to: Ymd | null;
  hours: number | null;
  amount: number | null;
  currency: string;
}
