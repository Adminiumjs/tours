# Changelog

What changed in each release of Tours, for the company that runs it.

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
