# The contract tests

They install this app on a built Adminium and act as each person at each door. `ADMINIUM_REPO` names a built checkout of the release in `.github/workflows/contract.yml`, `ADD_ONS_REPO` one of the add-ons; `TEST_POSTGRES_URL` and `TEST_MYSQL_URL` add the other two databases. Without them the files are skipped; `ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure.

Each file opens a company of its own with `companyOn(engine, file)` from `src/testing/company.ts`, and takes twelve ports, four a database, from its place in `src/testing/files.ts`. A new file goes last in that list.

| File | What it holds |
|---|---|
| `base` | The app installs, its public doors are there, a first booking is paid |
| `install` | The sample is added with every sum as the sample in memory says it, and taken away again |
| `first-day` | An empty install set up by each role, through the calls their pages make |
| `proofs` | The last places, moves, holds, call-offs and vouchers, many at once |
| `money` | The worked cases of what is kept, given back and shared, as real saves |
| `doors`, `roles` | Who reads and writes what: at every public door, and in every role |
| `on-file` | Whoever books by mail or phone is a guest on file, at the desk and by hand: messages, "my data" and "forget me" reach them |
| `currency` | What guests are asked to pay stands in the currency their page shows; where Adminium and the company name two, nothing is paid until one is chosen; the last release updated in place |
| `erased` | A person who is erased is gone from every column of every table but the books, and who signed in a while ago proves the address again |
| `crowd` | Hundreds of bookings on one tour among thousands of other rows |
| `guest`, `office`, `guide`, `calloff`, `desk-money`, `figures` | One a part of the app, with its screens |

| Variable | |
|---|---|
| `CONTRACT_ENGINES=sqlite` | Runs one database only |
| `CONTRACT_LAST_TARBALL` | The last release as published (`downloads.adminium.dev/apps/tours/tours-<version>.tgz`): `currency` updates it in place |
| `CONTRACT_DB_SUFFIX` | Keeps two runs on one machine apart |
| `CONTRACT_PORT_BASE` | The first port (6241) |
