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
- **I bill from India.** See [Billing from India](./india).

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
