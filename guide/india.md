# Billing from India

GST has its own rules for invoices, their numbers, and the year. Set **Settings › You, on your invoices › Country** to **India** and Tiny Time follows them. Put your GSTIN in the GSTIN box, and turn on **Registered for GST** if you are.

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

The client's tax rate is the GST rate, usually 18% for services, or 0% for exports under a Letter of Undertaking (LUT).

## The invoice

When you're registered for GST, invoices are titled "Tax Invoice" and show:

- your GSTIN, and the client's,
- the place of supply: the client's state, or "Outside India" for a client abroad,
- the SAC on each line,
- CGST and SGST, half each, when the client is in your state (the first two digits of your GSTIN), or IGST when they're in another state or abroad,
- for a client abroad, the export endorsement: without payment of integrated tax under LUT when the rate is 0%, or on payment of integrated tax when it isn't,
- a line for the authorised signatory to sign.

The details also travel with the invoice when you open it in [Tiny Tally](./invoices#making-the-invoice-in-tiny-tally).
