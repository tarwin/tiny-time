# Harvest import and export

Moving from Harvest, or keeping a copy of your time somewhere else? **Import & Export** in the sidebar, or <kbd>⌘6</kbd>, has both directions.

![The Import & Export page](/shots/import-export.webp)

## Importing from Harvest

1. In Harvest, go to **Reports › Detailed time**, pick the range, and choose **Export › CSV**.
2. In Tiny Time, click **Import from Harvest…** and pick that file.
3. You see what will be added before anything changes: how many entries and hours, new clients, projects and tasks, and any rates that won't carry over exactly. Click **Import**.

How it matches things up:

- **Clients, projects and tasks** are matched by name, ignoring capitals, or created.
- **Entries already here are skipped.** An entry counts as the same when its day, project, task, length and notes all match. So importing the same file twice, or an overlapping range, is safe.
- **Rates.** Harvest sets rates per project. A new task takes the rate it was billed at most often. Where a project billed it at a different rate, that project gets its own rate for the task. Tiny Time never changes a rate that already has time logged against it, so your existing amounts don't move. The preview lists every rate it couldn't carry over.
- **Rows without** a date, hours, client, project or task are skipped, and counted in the preview.

Your name from the file fills in **Name on Harvest exports**, if it's empty.

## Which invoice was it on?

Harvest's export says which entries were invoiced, but not on which invoice. If your file has invoiced time, Tiny Time asks next.

For each client, add a row per invoice: its **number**, the date it was **issued on**, and, if you know it, the last day it billed for in **Time up to**. All of these are on the invoice PDFs. Each invoice takes the invoiced entries after the previous invoice, up to its date. Every row shows how many entries, hours and what they're worth, so you can see the split is right.

You can skip this step. Your time is already imported, and importing the same file again brings you back here.

### Let a chat bot read the PDFs

Harvest only exports invoices as PDFs. With a lot of them, let a chat bot type them up:

1. Click **Copy Instructions for a Chat Bot**.
2. Paste them into a chat bot such as Claude or ChatGPT, and attach your invoice PDFs or their ZIP.
3. Save the CSV it gives back, and click **Fill from CSV…**.

The rows fill in from the CSV. Each is matched to a client by name, so the name must be the same in both. Where an invoice's hours don't match the entries it would take, the row says so. Check them, then **Save Invoices**.

## Exporting

**Import & Export** exports all your time, ever:

- **Harvest CSV…** has the same columns as Harvest's export, so it sits alongside your Harvest files and Tiny Time can import it again. **Name on Harvest exports** fills its name columns.
- **Tiny Time CSV…** is a simpler list: date, client, project, task, notes, hours, rate, amount, currency, and the invoice.

To export one range, client or project, use the export buttons in [Reports](./reports#exporting).
