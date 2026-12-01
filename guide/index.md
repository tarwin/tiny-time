# Getting started

Tiny Time is a time tracker that lives in your menu bar on a Mac, or in the system tray on Windows and Linux. You start and stop timers with one click, log time against clients, projects and tasks, and see what it's worth. Everything stays in one file on your own computer. There's no account and nothing is uploaded.

![The popover, with a timer running](/shots/popover.webp)

## Install

::: download [Download Tiny Time](https://apps.tarwin.art/tiny-time/)
macOS (Apple Silicon and Intel), Windows and Linux. Free, and it updates itself.
:::

On a Mac, open the disk image and drag Tiny Time to Applications. On Windows, unzip it and run `tiny-time.exe`. On Linux, unpack the tarball and run `tiny-time`.

Tiny Time has no window of its own when you start it. Look for it in the menu bar, near the clock, or in the system tray. The first time it opens, the popover drops down by itself so you can find it.

## Try it with sample data

The first popover offers **Try Sample Data**. That adds two clients, three projects, five tasks and six weeks of time, so you can look around before you set anything up. When you're done, **Settings › Your data › Erase all data** clears it out.

## Set up your own

Time is always logged against a project and a task, and a project belongs to a client. So the order is:

1. **A client.** Who you bill, with their currency, payment terms, tax and discount. Open the popover and click **Set Up Clients**, or open the dashboard and go to **Clients**.
2. **Tasks.** The kinds of work you do, such as Design or Meetings, each with an hourly rate. Mark the everyday ones as *common* and every new project gets them.
3. **A project.** It belongs to a client and picks which tasks it uses.

[Clients, projects and tasks](./clients-projects-tasks) has every field.

## Track your first hour

Open the popover, click **New Entry**, pick the project and task, and click **Start Timer**. The time counts up in the menu bar. Click the **‖** at the left of the timer to stop it, and click **▶** to start the same thing again later.

To log time you've already worked, type a duration such as `1:30` before you save. [Tracking time](./tracking) explains the rest.

## Where things are

- **The menu bar or tray.** The running time, and one click to start or stop. See [The menu bar and popover](./popover).
- **The popover.** Today's time, the week, and a quick form for new entries.
- **The dashboard.** The [timesheet](./timesheet), [reports](./reports), [invoices](./invoices), your clients, projects and tasks, [import and export](./harvest), and [settings](./settings). Open it with the chart button at the top of the popover.

While the dashboard is open on a Mac, Tiny Time shows in the Dock and in ⌘-Tab. Close it and Tiny Time goes back to the menu bar only.

::: tip Small when you're not looking
With no window open, Tiny Time runs no web view at all, just the timer. On a Mac that's about 26 MB. A popover you've closed lets go of its memory 45 seconds later.
:::
