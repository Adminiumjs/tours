# Changelog

What changed in each release of Tours, for the company that runs it.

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
