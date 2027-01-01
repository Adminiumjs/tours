# Changelog

What changed in each release of Tours, for the company that runs it.

## 0.1.6 (January 2027)

**Needs Adminium 0.4.33 or newer, and Invoices & Receipts 1.0.70 or newer if you use that add-on.** Update Adminium first,
then the add-on, then Tours. It updates a 0.1.5 install in place and keeps every row.

**Adminium asks you to allow more for guests.** On their own booking's page they can then also see and change the street,
postcode, town, country and reference their invoice goes to. Say yes to that, or the update does not run.

With Invoices & Receipts installed:

- An invoice is now written for a booking, by the office, the money or the owner, and has its own number without gaps. You
  choose the letters before the number and the first number under Settings, Company. Before, the paper was drawn from the
  booking and carried only the booking's own number.
- It says whom it is for: a private person or a business, with the address in its parts, the VAT number, and their order
  number and reference. What the guest typed on their page is filled in already.
- It is sent to the guest by mail with the paper, unless you switch that message off.
- An invoice that is out is never changed. The money or the owner takes something off with a credit note, or takes the whole
  invoice back with a reason; then a new one can be written.
- If a booking is cancelled, moved or changed after its invoice was written, its page says that the two no longer agree and
  what to do.
- From the day you choose in the add-on's settings, an invoice to a business in Germany goes out as an e-invoice when German
  law asks for one. What is still missing is said before anything is written.
- Invoices you printed before stay as they are and can be opened on the booking's page. None is drawn that way any more.
  Before you write an invoice for a booking that has such a paper, the app says so: do not send a guest two.

Good to know:

- Your company's street, postcode, town and country are handed to the add-on, where its settings are still empty.
- **VAT on money you keep after a cancellation:** the invoice shows it at the tour's rate. In many countries such a charge is
  damages and carries no VAT. The app offers no choice there.
- A tour with a VAT rate of 0, outside the margin scheme, by a company that does charge VAT: the app has no field for the
  reason. An invoice that has to go out as an e-invoice is held back then.
- Nobody is mailed when an invoice is taken back: give the guest the cancellation yourself.
- A party that gets smaller after its invoice was written keeps the line of that price with nobody on it, as the invoice
  names it.
- A tour under the margin scheme is invoiced with the words the scheme asks for and no VAT shown.
- Where a reseller took the money, the app writes no invoice to the guest.

## 0.1.5 (December 2026)

**Needs the same Adminium as 0.1.4.** It updates a 0.1.4 install in place, changes no table and keeps every row.

- On the guests' page, guests are now asked to pay in the currency the page shows. Before, a company whose Adminium is set
  to another currency than the app's own settings could show a price in pounds and have the card charged the same number in
  euros.
- A new company starts in the currency your Adminium is set to.
- If the two differ in your company, the staff screens now say so on top, and guests cannot pay on the guests' page until
  the owner has chosen one of the two. Prices, bookings, payments and invoices you already have stay as they are. Choose
  when nobody is paying: a payment begun before the choice and finished after it is taken, but not written to its booking.
  Adminium then says so under Payments, Activity, and you can give it back there.
- Until one is chosen, send no payment link from Adminium's own Payments pages: it asks in the currency of the settings.
- **Does Bookings use the same database, with memberships that run?** Then choose only the currency Adminium already has.
  The other choice changes Adminium's too, and Bookings' next membership payments would be taken but not written down. If
  your prices are not in Adminium's, choose neither for now.
- **Were you affected?** Only if you take online payments and your Adminium is set to another currency than the app's own
  settings, which start with the euro. Open Payments, then Activity, and look at the currency column: what it says there
  was really charged. Settle the difference with the guest, or refund the payment and ask again. Do not print an invoice
  for such a booking, a first one or another, before that is settled.

## 0.1.4 (December 2026)

**Needs the same Adminium as 0.1.3.** It updates a 0.1.3 install in place, changes no table and keeps every row.

- When a tour is called off, a guest who quickly asks for a voucher keeps that choice. Before, a rule that ran a few
  seconds late could take the booking back to "to choose": the voucher was not made and the guest had to choose again.
- Two more rules now look at the tour again before they act: calling a tour off by itself when nobody decided in time, and
  asking a supplier.
- A rule you changed yourself stays as you left it, so it does not get this fix.

## 0.1.3 (December 2026)

**Needs the same Adminium as 0.1.2.** It updates a 0.1.2 install in place, changes no table and keeps every row.

- The app no longer draws a wine glass. A skin that uses the icon name "wine" shows a plain cup.

## 0.1.2 (December 2026)

**Needs the same Adminium as 0.1.1.** It updates a 0.1.1 install in place, changes no table and keeps every row.

- The sample company no longer offers alcohol: its evening is one of cheese and apple juice, for every age, in all eight
  languages. The first set-up shows a tasting with a knife and fork. The age limit of a tour works as before, and sample
  data already added stays as it is.
