# Invoices

Tiny Time keeps a record of what you've billed: which time went on which invoice, its number, the date, and the amount. It doesn't make the invoice itself, send it, or track whether it's paid. [Tiny Tally](https://apps.tarwin.art/tiny-tally/) can make the invoice from it, or use whatever you already use.

Recording an invoice marks its time as invoiced. That's how Tiny Time knows what's left to bill.

![The Invoices page](/shots/invoices.webp)

## The Invoices page

**Invoices** in the sidebar, or <kbd>⌘7</kbd>. At the top:

- **Not invoiced:** hours not on any invoice yet, and how many entries.
- **Worth:** what that time comes to at your task rates.
- **Invoiced this year**, and how many invoices.
- **Last invoice:** its number, date and client.

**Not invoiced yet** lists each project with uninvoiced time: when it was last invoiced, the dates of the time since, the hours and the amount. **Invoice…** starts an invoice for that project.

**Invoices** lists what you've recorded, newest first. Double-click one, or click **Edit**, to change it.

## Recording an invoice

Click **+ New Invoice**, or **Invoice…** on a project.

![Recording a new invoice](/shots/invoice.webp)

1. Pick the **client**, and a **project** or **All projects**. An invoice is always for one client.
2. **Time up to and including** sets the last day to bill for. Everything uninvoiced up to then is included.
3. Check the preview. It has one line for each project and task, with hours times rate, the client's discount, and the total before tax.
4. Fill in the **invoice number** and **issued on** date. The number is suggested from the client's last invoice: after `CW-2` comes `CW-3`, after `0041` comes `0042`. A client with no invoices yet carries on from your last invoice for anyone.
5. Leave **Amount billed** blank to use what the time is worth after the discount. If you billed a different amount, type it.
6. Click **Save**, or **Save & Open in Tiny Tally**.

A timer that's still running isn't included. Stop it first.

## Changing or deleting an invoice

You can change the number, date, amount and notes. Leave the amount blank to set it back to what its time is worth at today's rates.

**Delete** removes the record and puts its time back to not invoiced. The time itself stays.

Once time is on an invoice:

- Editing an entry doesn't change what the invoice billed. If its entries no longer add up to the invoice's hours, the hours get a `*`: hover over them to see what they add up to now.
- Starting an invoiced entry's timer makes a fresh copy for today, so billed time never grows.
- Reports can show only invoiced time, or only time that isn't. See [Reports](./reports).

## Making the invoice in Tiny Tally

**Save & Open in Tiny Tally**, or **Tiny Tally** next to any recorded invoice, opens it in [Tiny Tally](https://apps.tarwin.art/tiny-tally/) as a new invoice, filled in:

- one line for each project and task, with the hours, the rate and the dates covered,
- the client's discount,
- an adjustment line if the amount you typed differs from what the time is worth.

You check it and save it in Tiny Tally. Neither app reads the other's data: Tiny Time hands over a small `.tallyinvoice` file. Without Tiny Tally installed, you're offered to save that file instead.
