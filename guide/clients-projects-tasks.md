# Clients, projects and tasks

Time is logged against a **project** and a **task**. Projects belong to a **client**. You'll find all three under **Manage** in the dashboard's sidebar.

## Clients

A client holds the billing details. Click **+ New Client**, or click a client to edit it.

![Editing a client](/shots/client.webp)

| Field | What it's for |
| --- | --- |
| Name and address | Who you bill. |
| Currency | Every amount for this client's projects is in this currency. Pick one of 17, or **Other…** and type any three-letter code such as `THB`. |
| Payment terms | Due on receipt, Net 7, 14, 15, 30, 45, 60 or 90, or **Custom…** for any number of days. Shown in the reports' billing summary. |
| Tax | A percentage added after any discount. |
| Discount | A percentage taken off. |

With [Billing from India](./india) turned on, clients also get a GSTIN, a GST state code, a country code and a SAC code.

## Tasks

Tasks are the kinds of work you track: Design, Development, Meetings. Each has an **hourly rate**. A rate of 0 makes it non-billable: the time still counts, but it's worth nothing.

The rate is charged in each client's own currency, so a task at 120 is $120 an hour for a client in US dollars and €120 for one in euros.

![The tasks list](/shots/tasks.webp)

Tick **Common task** and every new project gets it. When you tick it, you can also add it to all your existing projects.

## Projects

A project has a name, a client, a color, and the tasks it uses. The color marks its time everywhere: the timesheet, the popover and the charts.

![Editing a project](/shots/project.webp)

New projects start with your common tasks ticked. Next to each task is a rate box. Leave it blank to use the task's own rate, or type a rate that applies to this project only.

## Archiving and deleting

Anything with time logged against it can be archived but not deleted, so your history stays whole:

- A **project** or **task** with time logged can't be deleted.
- A **client** can't be deleted while it has projects or invoices.

Archiving hides it from timers and pickers, and keeps its time in reports. To archive, edit it and tick **Archived**. **Show archived** at the top of each list brings them back into view.

Deleting a task that has no time removes it from every project.
