# Tracking time

Every piece of time in Tiny Time is an **entry**: a day, a project, a task, how long, and optional notes. You can make one by running a timer, or by typing a duration.

## Timers

Start a timer in any of these ways:

- click ▶ in the menu bar, which starts your last entry again,
- click ▶ next to an entry in the popover or the timesheet,
- make a new entry and leave its duration empty,
- press a [global shortcut](./settings#global-shortcuts) you've set up.

Only one timer runs at a time. Starting one stops whichever was running.

The timer keeps counting with every window closed, and even if you quit Tiny Time or restart your computer. It stores when you started, not a running count.

### Starting an older entry again

Start an entry from today and it carries on counting. Start one from an earlier day and Tiny Time makes a fresh copy for today, with the same project, task and notes, so the old day stays as you logged it. Harvest does the same.

An entry that's already on an invoice works the same way: starting it makes a fresh copy, so time you've billed never grows.

## Typing a duration

These all work in the **Duration** field:

| You type | It means |
| --- | --- |
| `1:30` | 1 hour 30 minutes |
| `1:30:15` | 1 hour 30 minutes 15 seconds |
| `1.5` | 1.5 hours. A plain number is always hours |
| `90m` | 90 minutes |
| `1h 30m` or `1h` | hours and minutes |

## Editing and deleting

Click an entry in the popover, or click **Edit** or double-click it in the [timesheet](./timesheet). You can change its project, task, notes, day and duration. While its timer is running, the duration can't be typed over: stop it first.

In the popover, right-click an entry for **Duplicate Entry**, which makes a copy on the same day with the same length.

Deleting an entry that's on an invoice is allowed. The invoice keeps the amount it was billed for.

## When you walk away

If a timer is running and you leave the computer, Tiny Time notices. After 10 minutes with no keyboard or mouse use, it stops the timer, takes the idle time back off the entry, and tells you with a notification. A sleep longer than that counts too.

Change the number of minutes, or turn this off, in [Settings](./settings#general).
