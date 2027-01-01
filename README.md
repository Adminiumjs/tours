# Tours

An app for [Adminium](https://adminium.dev) for companies that lead people on day tours: walks, boat trips, bus trips, tastings and workshops. It runs on your own database.

- **On the page for guests:** the tours, the days with places free, a party with its prices, payment, and a page of the booking to move it, cancel it or choose after a call-off.
- **In the office:** programs with their prices and parts, weekly and single departures, too few guests, the suppliers and who leads.
- **On the way:** a guide sees their own tours, who comes and what they need to know, and counts them in. No price, no address.
- **Afterwards:** what each tour left over, resellers' statements and reports.

Payments, vouchers, invoices, earnings and holiday calendars are add-ons it works with and does not need.

With the add-on Invoices & Receipts (1.0.70 or newer) the office writes an invoice for a booking, and the money or the owner mends it with a credit note. Money kept after a cancellation is invoiced at the tour's VAT rate; in many countries such a charge is damages and carries no VAT, and the app offers no choice there.

## Try it

```sh
npm install
npm run dev
```

The address it prints opens the guests' page. `/today?side=staff` is the office of a made-up company, and `&as=jule` signs in somebody else who works there (`ina`, `ole`, `frauke`, `mats`, `jule`, `tarek`, `birte`, `sven`). `/?parts` shows every shared part on one page. Nothing is kept: a reload is the company as it was.

## Where things are

| | |
|---|---|
| `src/manifest/` | The tables with their rules, the states, roles, messages and public doors. `npm run manifest` writes `manifest.json` from it |
| `src/manifest/pending.ts` | What the app does not do yet, and the exact place where each goes in |
| `src/app/`, `src/components/` | The frame, the addresses, and the parts every screen is drawn from |
| `src/screens/<part>/` | The screens: `guest`, `supplier`, `office`, `guide`, `calloff`, `desk`, `money`, `reseller`, `figures`, `setup` |
| `src/staff/ports/<part>.ts` | What a part reads and writes, over the one port in `src/staff/port.ts` |
| `src/data/public/` | The one port of the guests' page, live and on the sample |
| `src/data/sample/` | The made-up company. `npm run sample` writes the file an owner can add from Adminium |
| `src/data/world.ts` | The app's own rules in memory, so a screen on the sample is refused what a real company would be refused |
| `translations/<part>/` | The words, in eight languages. One that is not written yet shows English |
| `src/contract/` | The app on a real Adminium, on SQLite, PostgreSQL and MySQL, as each person at each door |

## Checks

```sh
npm run build        # the manifest, the types and the pages
npm test             # without a server; the contract tests skip themselves
npm run visual       # the pages in a real browser: nothing wider than the screen, nothing axe finds
npm run contract     # with an Adminium: see src/contract/README.md
```

MIT, see `LICENSE`.
