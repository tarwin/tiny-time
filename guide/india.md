# Billing from India

GST has its own rules for invoice numbers and its own year. Turn on **Settings › General › I bill from India** and Tiny Time follows them.

## Invoice numbers

- A number can be up to 16 characters: letters, digits, hyphens and slashes.
- It must be unique within the financial year. Tiny Time won't save a number already used that year, and never suggests one.
- A number with the year in it, such as `INV/2026-27/001`, starts again at 1 each April. The next suggestion after `INV/2025-26/014`, made in May 2026, is `INV/2026-27/001`.

## The financial year

The Invoices page counts **Invoiced in** from April to March, and shows the year as `2026-27`.

GST invoices for services are due within 30 days. When a project has uninvoiced time older than that, the Invoices page says how many.

## Clients

Clients get four more fields:

| Field | Example |
| --- | --- |
| GSTIN | `27AAPFU0939F1ZV` |
| GST state code | `27` |
| Country code | Leave blank for a client in India, or `US`, `GB`… |
| SAC code | `998314` |

They travel with the invoice when you open it in [Tiny Tally](./invoices#making-the-invoice-in-tiny-tally). Tiny Time doesn't work out GST itself. Tiny Tally does that from these details.
