// invoice-style.css: your own CSS for the printable invoice, in the data
// folder, added after the built-in style you picked. Edit… writes this starter
// the first time. The class names it lists are the ones invoice.js sheet()
// promises to keep.

export const CSS_FILE = 'invoice-style.css';
export const CSS_MAX = 256 * 1024;

export const STARTER = `/* Your own CSS for Tiny Time invoices.

   This file goes on top of the style chosen in Settings › You, on your
   invoices. Save it and the open invoice updates when you switch back to it.

   The sheet is drawn in points: 1px here is 1pt on paper. It's always
   white with near-black ink; var(--ink-accent) is your accent color,
   darkened until it reads on white.

   What you can style:

   .sheet                          the page. Also .style-classic, .style-minimal,
                                   .style-bold, .style-elegant or .style-compact,
                                   and [data-country="AU"] (US, GB, IN, other…)
                                   and [data-status="draft"] (sent, paid)
     .hd                           the top: you on the left, the invoice on the right
       .from                       your side
         .logo .bname .address .taxid
       .meta                       the invoice's side
         .title                    "Invoice" or "Tax Invoice"
         .kv .k .v                 the labels and values
           .v.number .v.date .v.due .v.place
         .stamp                    PAID
     .to                           who it's for
       .billto .cname .address .taxid .state
       .job .period                the project and the dates covered
     table.lines                   the line items
       th / td .desc .sac .hours .rate .amount
       tr.time                     a line of hours
       tr.other                    a discount or adjustment line
       .sub                        the dates under a line
     .totals .row                  .subtotal .tax .grand .paid
     .endorse                      India: the export endorsement
     .blocks .notes .payment       your notes, and how to pay you
     .lab                          the small headings ("Bill to", "Notes"…)
     .sign                         India: the signatory line
     .foot                         your footer

   The law in some countries asks for parts of an invoice: the title, your tax
   ID, the tax lines. Hiding them is up to you, and so is the invoice that
   results.

   Some ideas to start from. To try one, delete the comment marks around it. */

/* A different font:
.sheet { font-family: "Avenir Next", "Helvetica Neue", sans-serif; }
*/

/* No hours or rate columns:
.lines .hours, .lines .rate { display: none; }
*/

/* A bigger logo:
.hd .logo { max-width: 220px; max-height: 80px; }
*/

/* Your accent on the client's name:
.to .cname { color: var(--ink-accent); }
*/

/* A thin border around the page:
.sheet { outline: 1px solid var(--ink-accent); outline-offset: -18px; }
*/
`;
