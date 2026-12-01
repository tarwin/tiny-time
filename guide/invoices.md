# Invoices

Tiny Time makes simple invoices from your time: one line for each project and task, your details, the client's, tax, and how to pay you. Save one as a PDF to send, or print it. You can mark each one as sent and paid, so you can see who still owes you.

Making an invoice marks its time as invoiced. That's how Tiny Time knows what's left to bill.

If you need books, tax returns or reconciling too, [Tiny Tally](https://apps.tarwin.art/tiny-tally/) can take each invoice from here. See [Making the invoice in Tiny Tally](#making-the-invoice-in-tiny-tally).

![The Invoices page](/shots/invoices.webp)

## The Invoices page

**Invoices** in the sidebar, or <kbd>⌘7</kbd>. At the top:

- **Not invoiced:** hours not on any invoice yet, and how many entries.
- **Worth:** what that time comes to at your task rates.
- **Invoiced this year**, and how many invoices.
- **Unpaid:** what your invoices that aren't paid add up to, tax included, and how many are overdue.

**Not invoiced yet** lists each project with uninvoiced time: when it was last invoiced, the dates of the time since, the hours and the amount. **Invoice…** starts an invoice for that project.

**Invoices** lists every invoice, newest first, with its status:

- **Draft:** not sent yet.
- **Sent:** sent, and not due yet.
- **Overdue:** sent, and past its due date.
- **Paid.**

Double-click one, or click **View**, to see the invoice. **Edit** changes it.

## Before your first invoice

Add your details in **Settings › You, on your invoices**, or click **Your Details…** on any invoice. See [Settings](./settings#you-on-your-invoices). They show on every invoice, old ones included.

## Making an invoice

Click **+ New Invoice**, or **Invoice…** on a project.

![Recording a new invoice](/shots/invoice.webp)

1. Pick the **client**, and a **project** or **All projects**. An invoice is always for one client.
2. **Time up to and including** sets the last day to bill for. Everything uninvoiced up to then is included.
3. Check the preview. It has one line for each project and task, with hours times rate, the client's discount, and the total before tax.
4. Fill in the **invoice number** and **issued on** date. The number is suggested from the client's last invoice: after `CW-2` comes `CW-3`, after `0041` comes `0042`. A client with no invoices yet carries on from your last invoice for anyone.
5. Leave **Amount billed** blank to use what the time is worth after the discount. If you billed a different amount, type it.
6. Click **Save & View Invoice**. **Save** records it without opening it.

A timer that's still running isn't included. Stop it first.

Notes print on the invoice.

## Saving, printing and sending

**View** opens the invoice in its own window.

![An invoice, ready to save as a PDF](/shots/invoice-view.webp)

- **Save PDF…** saves it where you choose and shows it in Finder, ready to attach to an email. Saving a PDF marks a draft as sent.
- **Print…** prints it, or saves a PDF from the print panel.
- **Draft**, **Sent** and **Paid** set its status. Marking it paid records today as the day it was paid. To use another day, click **Edit**.

A paid invoice says PAID, shows the day it was paid, and leaves out how to pay you, so it works as a receipt.

### What's on it

- Your logo, name, address and tax ID.
- The title: "Tax Invoice" when you're registered for GST in Australia, New Zealand or India, otherwise "Invoice".
- The number, issue date and due date. The due date is the issue date plus the client's payment terms.
- The client's name, address and tax ID, and the project and dates it covers.
- One line for each project and task: hours, rate and amount, with the dates the work was done.
- The client's discount, and an **Adjustment** line if you typed a different amount or a rate has changed since.
- The subtotal, the tax line (GST, VAT, GST/HST or sales tax, at the client's rate), and the total.
- Your notes, how to pay you, and your footer.

The look is fixed so the details the law asks for are always there. Your text, accent color and logo make it yours. The accent color is the one in **Settings › Look**.

### Tax in Australia

- Put your ABN on every invoice. A business that pays someone without an ABN may have to withhold 47% of the payment.
- If you're registered for GST, turn on **Registered for GST**. Invoices are titled "Tax Invoice" and show the GST. Give Australian clients a tax rate of 10%.
- If you're not registered, leave the tax at 0% and don't charge GST.
- For a client overseas, a tax rate of 0% shows the line as **GST-free**.

### Tax in the United States

There's no federal rule for what an invoice shows, and freelance services usually don't attract sales tax. If your state taxes them, set the client's tax rate. Invoices use US Letter paper and US dates. Don't put your Social Security number on an invoice: give clients a W-9 instead.

## Changing or deleting an invoice

You can change the number, issue date, due date, amount, tax, status and notes. Leave the amount blank to set it back to what its time is worth at today's rates.

**Delete** removes the record and puts its time back to not invoiced. The time itself stays.

Once time is on an invoice:

- Editing an entry doesn't change what the invoice billed. If its entries no longer add up to the invoice's hours, the hours get a `*`: hover over them to see what they add up to now.
- Starting an invoiced entry's timer makes a fresh copy for today, so billed time never grows.
- Reports can show only invoiced time, or only time that isn't. See [Reports](./reports).

## Making the invoice in Tiny Tally

If you keep your books in Tiny Tally, **Save & Open in Tiny Tally**, or **Tiny Tally** next to any recorded invoice, opens it in [Tiny Tally](https://apps.tarwin.art/tiny-tally/) as a new invoice, filled in:

- one line for each project and task, with the hours, the rate and the dates covered,
- the client's discount,
- an adjustment line if the amount you typed differs from what the time is worth.

You check it and save it in Tiny Tally. Neither app reads the other's data: Tiny Time hands over a small `.tallyinvoice` file. Without Tiny Tally installed, you're offered to save that file instead.
