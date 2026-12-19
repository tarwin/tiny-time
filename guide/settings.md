# Settings

Open them from the popover's menu, the menu-bar menu, or <kbd>⌘,</kbd> while the dashboard is open.

![Settings, with a violet accent](/shots/settings.webp)

## Look

- **Appearance:** System, Light or Dark.
- **Accent color:** nine to pick from, or any color with the last swatch. It colors the popover's header, buttons, highlights, and the menu-bar timer while it runs. Pale picks such as yellow still give readable text: Tiny Time darkens the accent where it's used as text.

Both change every open window straight away.

## General

- **Start Tiny Time when I log in.** This only works in the installed app.
- **Stop the timer when I've been idle for** some minutes, 10 to start with, anywhere from 1 to 240. The idle stretch is taken back off the entry, and you get a notification. See [When you walk away](./tracking#when-you-walk-away).
- **Weeks start on** Monday or Sunday. This sets the week strip, the week view, and "this week" in reports.
- **In the time entry form, show first** Notes or Duration. Pick Duration if you mostly type in hours you've already worked: it moves above Notes, and the popover's form opens with the cursor in it.

## You, on your invoices

What your [invoices](./invoices) say about you. Each field saves as you leave it, and shows on every invoice, old ones included.

- **Country** sets the wording: what your tax ID is called (ABN, GSTIN, VAT number, EIN…), the tax line, the paper size and how dates are written. India also turns on GST's rules. See [Billing from India](./india).
- **Paper:** A4 or US Letter. To start with, US Letter in the US and Canada and A4 everywhere else.
- **Name** and your tax ID.
- **Registered for GST** (or VAT, or GST/HST) where your country has it. In Australia, New Zealand and India it titles your invoices "Tax Invoice".
- **Address and contact:** under your name.
- **How to pay you:** bank details or a payment link. Left off once an invoice is paid.
- **Footer:** a line at the bottom, such as a thank-you.
- **Logo:** a PNG, JPEG, SVG or WebP, up to 512 KB.
- **Style:** how your invoices look: Classic, Minimal, Bold, Elegant, or Compact for invoices with many lines. **Preview / Edit…** opens a sample invoice with a panel beside it to try each one, and is where you write [your own CSS](./invoices#your-own-css). See [Styles](./invoices#styles).

In the three text boxes, these fill in from each invoice:

| Type | Becomes |
| --- | --- |
| `{number}` | the invoice number |
| `{date}` | the issue date |
| `{due_date}` | the due date |
| `{total}` | the total, tax included |
| `{client}` | the client's name |
| `{project}` | the project, when the invoice is for one |
| `{period}` | the dates the work was done |

`**two asterisks**` make text bold, and web links and email addresses can be clicked in the PDF. For example:

```
Bank: Example Bank · BSB 062-000 · Account 1234 5678
Please pay {total} by {due_date}, with **{number}** as the reference.
```

## Global shortcuts

Shortcuts that work from any app, even when Tiny Time has no window open:

- Show or hide the popover
- Start or stop the timer
- New time entry
- Open the dashboard

None is set to start with. Click **Record Shortcut** and press the keys. A shortcut needs <kbd>⌘</kbd>, <kbd>⌃</kbd> or <kbd>⌥</kbd> plus a letter, a digit or a function key, or on Windows and Linux <kbd>Ctrl</kbd> or <kbd>Alt</kbd> plus a key. <kbd>⌫</kbd> clears it and <kbd>Esc</kbd> cancels.

## Updates

Tiny Time looks for a new version once a day. When there is one, you see a banner in the dashboard, a line in the menu-bar menu, and a notification at most once a day. Nothing installs until you click **Restart and Update**. A running timer keeps running through the update.

This section shows your version, when Tiny Time last looked, and **Check Now**.

## Your data

Everything is in one SQLite file, `tinytime.db`. Settings shows where it is, and **Show in Finder** shows the file. On Windows and Linux the button says Explorer or Files. On a Mac it's in `~/Library/Application Support/art.tarwin.tinytime/`. To back up your time, copy that file, ideally with Tiny Time quit.

- **Load sample data** appears when you have no clients yet.
- **Erase all data** deletes every client, project, task, entry and invoice, after asking. It can't be undone.
