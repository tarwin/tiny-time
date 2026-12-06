# Tiny Time

A local-only time tracker for the menu bar (macOS) or system tray (Windows, Linux), in the
spirit of Harvest. Built with
[tinyjs](https://tinyjs.app): TypeScript, Vue 3 for the pages, one SQLite file.

```sh
pnpm install    # once: Vite, Vue, CodeMirror, esbuild (build tools only)
tinyjs dev      # run with hot reload (starts the Vite dev server itself)
tinyjs build    # package dist/Tiny Time.app (runs pnpm run build first)
pnpm test       # the invoice and tax rules, and the date helpers
pnpm run typecheck
```

The pages are built by Vite into `dist-web/`; the backend is bundled by
esbuild. Nothing from Node ships: the app is still the tinyjs launcher, the
txiki.js backend and the web view.

## How it runs

`tinyjs.json` sets `"mainWindow": false` and `"activation": "accessory"`. At rest there is
**no WebView at all**: just the launcher, the JS backend and the tray item (about 26 MB
footprint, measured on the built app). Windows exist only while you use them:

- **Popover** (`popover.html`). Drops from the tray and shows the day, the week strip,
  start/stop, and a quick entry form. It hides when it loses focus and is **closed after
  45 s hidden**, so WebKit's memory is released too.
- **Dashboard** (`app.html`). Timesheet (day and week grid), reports with charts, and
  clients, projects, tasks and settings. While it's open, Tiny Time shows in the Dock and
  ⌘-Tab; closing it puts the app back in the menu bar only.

**Tear-off.** Drag the popover's green header away from the menu bar and it becomes its
own window: traffic lights appear, it's resizable (380–560 px wide), and it stays open
when you click elsewhere. Drag it back under the tray icon (the little pointer pokes out
to show it will snap) and let go to re-attach. The torn-off position and size survive
relaunch. Closing it hides it, and as with the popover the WebView is torn down 45 s later.

**Look.** Settings → Look picks the appearance (System, Light or Dark) and an accent color:
nine presets or any custom color. The accent recolors the popover header, buttons,
highlights and the menu-bar pill while a timer runs, live in every open window. Text
colors derived from the accent are adjusted automatically so they stay readable, even
for pale picks like yellow.

The tray item works the same way as in Till: we draw a fixed-width pill PNG ourselves.
Clicking **▶/‖** starts or stops the timer (restarting your last entry), and clicking the
**time** opens the popover. Right-click for the menu.

On Windows and Linux the tray icon is square: the accent color with ‖ while a timer runs,
gray with ▶ when idle, and the running time in its tooltip. A click opens the popover
(above the taskbar on Windows, top-right on Linux, which doesn't report the icon's
position) and right-click has the menu. In-window shortcuts use Ctrl instead of ⌘.
On Windows a hidden main window exists, so the at-rest memory saving is smaller there.

The backend keeps time, not the page. A running entry stores `started_at`, and its length
is always `seconds + (now − started_at)`, so the clock is right even with every window
closed. Restarting an entry from an earlier day starts a fresh copy today.

## Data model

| | fields |
|---|---|
| **Client** | name, address, currency, payment terms (Net 0/7/14/15/30/45/60/90 or custom days), tax %, discount %, their tax ID, and for India a state code, country and SAC |
| **Project** | name, client, color, its tasks, and optionally its own rate for any of them |
| **Task** | name, rate per hour, *common* (added automatically to every new project; optionally to all existing ones) |
| **Entry** | date, project, task, notes, seconds, started_at |
| **Invoice** | client, optional project, number, issue date, due date, notes, the hours, amount and tax % billed (copied in when it's made), status (draft, sent or paid) and the day it was paid, and the entries it covers |

Anything with time logged against it can be archived but not deleted. Amounts use the
task's rate (or the project's own rate for it) in the client's currency. The report's billing summary applies each client's
discount and then tax.

Data lives in one SQLite file, `tinytime.db`, in the app's data folder
(`~/Library/Application Support/art.tarwin.tinytime/` on macOS). Settings → Your data shows
the path.

**Invoices.** Invoices (in the sidebar) shows what isn't invoiced yet for each project, and
since which invoice, and every invoice with its status: draft, sent, overdue (sent and past
its due date) or paid. Making one marks its entries as invoiced. *View* opens the invoice
itself in its own window, to print or save as a PDF; saving a PDF marks a draft as sent. Reports can filter by invoiced or not, and the Harvest export
fills in `Invoiced?`. Restarting a timer on an invoiced entry starts a fresh copy, so billed
time never grows. Deleting an invoice puts its time back to not invoiced.

**The invoice.** Your details for it are in Settings → *You, on your invoices*: country, name,
tax ID, whether you're registered for GST or VAT, address, how to pay you, a footer, paper size
a logo, a style (Classic, Minimal, Bold, Elegant or Compact) and, if you like, your own CSS.
The content is fixed and the country sets the wording: a registered business in
Australia, New Zealand or India gets "Tax Invoice"; the tax line is GST, VAT, GST/HST or sales
tax; the US gets Letter paper and US dates. The text boxes take `{number}`, `{date}`,
`{due_date}`, `{total}`, `{client}`, `{project}` and `{period}`, `**bold**`, and clickable links.
Lines are one per project · task, and always add up to the invoice's amount.
`invoiceDoc()` in `src/shared/invoice.ts` builds the data and `invoiceModel()` takes every
country and status decision (both tested in `tests/invoice.test.ts`); `InvoiceSheet.vue` only lays
it out. Styles are CSS on `.sheet.style-<name>` in
`invoice.css`, and your own CSS is `invoice-style.css` in the data folder, edited live in the invoice window's
Style panel (starter and the list of class names it can rely on: `src/backend/invoicecss.ts`),
added last. The panel opens from Settings › *Preview / Edit…*: a style dropdown and a CodeMirror
CSS editor that saves as you type, beside the invoice, behind a splitter you can drag. So no style can drop a
detail the law asks for, and the class names in `InvoiceSheet.vue` are a contract: don't rename them. On macOS tinyjs's `printToPDF`
makes one page the size of the page's content, so the PDF is drawn in a hidden window exactly
one sheet in size (595 × 842 pt for A4); an invoice too long for one sheet comes out as one
taller page. *Print…* paginates normally.

**Tiny Tally.** *Save & Open in Tiny Tally* (or *Tiny Tally* on any invoice) writes a
`.tallyinvoice` file and opens it. Tiny Tally shows it as a new invoice, filled in with one
line per project · task (hours × rate, with the dates covered), the client's discount, and an
adjustment line if you typed a different amount. You check it and save it there. Neither app
reads the other's database. The file format is described in Tiny Tally's
`src/shared/invoiceHandoff.ts`.

**India.** Country *India* (Settings → *You, on your invoices*) follows GST's invoice rules:
numbers of up to 16 letters, digits, hyphens or slashes, unique in the financial year; a number
with the year in it (`INV/2026-27/001`) starts again each April; the Invoices page counts from
April and flags time older than 30 days. Clients get GST fields. The invoice shows both
GSTINs, the place of supply, the SAC, CGST and SGST within your state or IGST across states,
the export endorsement for clients abroad (under LUT when the tax is 0%), and a line for the
authorised signatory. Before 0.5 this was a switch, *I bill from India*, which now sets the
country.

**Harvest.** *Import & Export* (in the sidebar, above Settings) → *Import from Harvest…*
reads the CSV from Harvest's Reports → Detailed time → Export. It shows a preview first.
Clients, projects and tasks are matched by name or created, and entries already present are
skipped, so re-importing is safe. Harvest's rates are per project, so where a
project billed a task at a different rate, that project gets its own rate for the task. The preview lists
any rate that couldn't carry over (time already logged here at another rate, or several rates in one project). Harvest's export marks which entries were
invoiced but not on which invoice, so after importing you're asked for each invoice's number,
issue date and the last day it billed for (from the PDFs). Entries are split between invoices
by date. Harvest exports invoices only as PDFs, so rather than type them in, *Copy Instructions
for a Chat Bot* puts a prompt on the clipboard: paste it into any chat bot along with the PDFs
(or their ZIP), and *Fill from CSV…* reads the CSV it writes back (number, issue date, client,
period, hours, subtotal, tax, total, currency; the columns are in `harvest.ts`). Rows are
matched to clients by name, and where the invoice's hours don't match the entries it would
take, the row says so. The same page exports all your
time as a Harvest CSV (same columns) or a plain Tiny Time CSV. Reports exports either format
for the current range and filters.

## Files

```
src/shared/api.ts          the backend's api and events, typed: both sides are checked against it
src/shared/types.ts        rows, settings and the invoice document
src/shared/invoice.ts      an invoice's lines, tax and totals, and every rule per country
src/shared/dates.ts        local dates, durations, periods
src/shared/countries.ts    what each country calls things; paper sizes
src/backend/main.ts        tray, window lifecycle, api, idle detection, hotkeys
src/backend/db.ts          sqlite schema + queries
src/backend/harvest.ts     Harvest CSV parse + export
src/backend/tally.ts       invoice → .tallyinvoice hand-off for Tiny Tally
src/backend/invoicecss.ts  the starter invoice-style.css
src/backend/traypng.ts     hand-rolled tray PNGs: the macOS pill (from Till), the square icon
src/frontend/popover/      the tray popover
src/frontend/app/          the dashboard: App.vue, store.ts, views/, modals/
src/frontend/invoice/      the printable invoice: preview window, style panel, hidden PDF window
src/frontend/lib/          shared page helpers, theme, icon sprite
src/frontend/styles/       the CSS (class names unchanged from before the Vue port)
tests/                     node --test
```

Dev shortcut: `TINYTIME_OPEN=reports tinyjs dev` (or `pop`, `time`, `clients`, …) opens a
window at launch.

The user guide is at [apps.tarwin.art/tiny-time/docs](https://apps.tarwin.art/tiny-time/docs/),
built from `guide/` (VitePress, with its own `guide/package.json`). Help › Tiny Time Help opens it.

Releasing: see [RELEASING.md](RELEASING.md).
