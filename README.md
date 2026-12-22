# BigCommerce to QuickBooks coupon sync

Writes the coupon codes of each BigCommerce order on the matching QuickBooks Online invoice or sales receipt. Built with Next.js 16 (App Router), React 19, TypeScript and PostgreSQL. It covers the whole path: order webhook, coupon lookup, invoice update, automatic retries and a dashboard. It is a portfolio project, fed by a trial store and a QuickBooks sandbox. All products, customers and orders are fictional.

![Dashboard with the status of each order](docs/images/dashboard.png)

**Demo:** https://bigcommerce-quickbooks-coupon-sync.vercel.app/

**Status:** working from end to end, with test orders placed on the trial store. The connector that creates the invoices is simulated (see Limits).

## The problem

The customer uses a coupon at the store:

![Checkout with the coupon SAVE10](docs/images/checkout.png)

Then a connector, the app that copies store orders to QuickBooks, creates the invoice. The invoice arrives with the discount total, but without the coupon code behind it:

![QuickBooks invoice with a discount and no coupon code](docs/images/invoice.png)

The accounting side cannot tell which campaign the discount came from.

This service does not replace the connector. It waits for the document the connector creates and adds the missing piece:

```
Leave at the dock
[BC-COUPON: SAVE10, FREESHIP]
```

The line goes to the document's memo. Text already there is kept. Items, discount, total and balance are not touched. This is the same invoice after the sync:

![QuickBooks invoice memo with the coupon code SAVE10](docs/images/invoiceSynced.png)

## How it works

```mermaid
flowchart LR
  Store[BigCommerce] -- order webhook --> Webhook
  Webhook --> DB[(Postgres)]
  Webhook --> Reconcile
  Sweep[Sweep, about every 15 min] --> Reconcile
  Retry[Try now, admin] --> Reconcile
  Reconcile -- order and coupons --> Store
  Reconcile -- find document, update note --> QBO[QuickBooks Online]
  Reconcile --> DB
```

1. The webhook checks the request, records the order and answers right away.
2. The order and its coupons are read from the BigCommerce API. The webhook only says which order changed.
3. The document is looked up by number, `BC-<order id>` by default.
4. If it is not there yet, the order waits and the sweep tries again. After 72 hours of waiting it is marked as expired and needs a person.

| Status | Meaning |
| --- | --- |
| Received | Recorded. Also used, with a reason, for orders that are incomplete, cancelled or declined |
| Waiting for document | Has a coupon, but QuickBooks has no document for it yet |
| Synced | The document has the coupon codes |
| No coupon | Nothing to write |
| Expired | No document appeared within 72 hours |
| Failed | Needs a person, and the reason is on the dashboard |

## Stack

- Next.js 16 (App Router, Server Actions), React 19, TypeScript
- Tailwind CSS 4, small ui components with class-variance-authority
- PostgreSQL on Neon, with the `pg` driver and plain SQL
- Zod for the environment, the webhook payload and the API responses
- BigCommerce REST API and webhooks, QuickBooks Online API with OAuth 2.0
- Vitest, with Postgres in memory (PGlite)
- Deployed on Vercel, with a scheduled job

## What works

- Order webhook with a secret header, recorded once even when BigCommerce sends it again
- Coupon codes read from the order, including orders with more than one coupon
- Invoice or sales receipt found by number, and updated without touching items, discount, total or balance
- Orders that wait for their document, with a new check about every 15 minutes and a limit of 72 hours
- Orders without a coupon, incomplete, cancelled or declined, which leave QuickBooks alone
- Public dashboard with totals, status and the reason of each problem, as cards on small screens
- Admin page with the QuickBooks connection and a "Try now" button for each order that is open, expired or failed
- Light and dark theme, following the system

## Project structure

```
app/          routes, pages and the components of a single page
components/   ui (generic pieces) and shared (header, orders)
db/           database client and schema
lib/
  actions/    what the pages call
  constants/  texts, labels and limits
  helpers/    admin access
  services/   order rules, BigCommerce and QuickBooks
  types/      shared types
  utils/      small shared functions
  validators/ environment and webhook payload
scripts/      migration, webhook registration and the simulated connector
tests/        same folders as the project
```

## Technical notes

- **One use case.** The webhook, the sweep and the manual retry all run [`ReconcileOrder`](lib/services/order/reconcileOrder.ts). There is one set of rules to test.
- **Safe to repeat.** BigCommerce can send the same event more than once. The order id is the key in the database, the note is written only if it does not already have the right codes, and QuickBooks rejects an update based on an old version of the document.
- **Partial update.** Only the note is sent to QuickBooks, never the whole invoice.
- **Doubt goes to a person.** Two documents with the same number, or a closed accounting period, become a failure with a reason instead of a guess.
- **Tokens.** QuickBooks tokens are encrypted in the database. The refresh runs under a row lock, because each refresh replaces the token before it.

## What was tested

On the trial store and the QuickBooks sandbox:

- An order with quantity pricing and a coupon, from checkout to the note on the invoice, with equal totals on both sides
- An order without a coupon, an abandoned checkout and a declined order
- The same webhook delivered again, and two runs at the same time
- An invoice with a note and a partial payment, and a sales receipt

The automated suite also covers the retries, the failures and the closed accounting period, which was not reproduced in the sandbox.

## Limits

- **The connector is simulated.** [`scripts/simulate-connector.ts`](scripts/simulate-connector.ts) creates the invoice in its place, with one generic item and no tax lines. The number format of the real connector has to be checked and set in `QBO_DOC_NUMBER_PREFIX`, which can be empty.
- **The field matters.** The code goes to `PrivateNote`, which QuickBooks shows as "Memo on statement" on invoices. If customers receive statements, a custom field may be a better place.
- **Webhook signature.** Every request must carry a secret header. The BigCommerce signature is verified when it is present, but not required.
- **Finished orders stay finished.** An order marked as synced or without a coupon is not checked again, even if someone edits the order or replaces the invoice later.
- **The dashboard is public in this demo.** It shows order numbers and coupon codes, so a real store should put it behind a login.
- **One store and one QuickBooks company.**
- The dashboard lists up to 100 orders, and its totals count only those.

## Running locally

Needs Node 24, or 22 from 22.13, Postgres, a BigCommerce store-level API account with read-only access to orders, and an Intuit developer app.

```bash
git clone https://github.com/wandskk/bigcommerce-quickbooks-coupon-sync.git
cd bigcommerce-quickbooks-coupon-sync
npm install
cp .env.example .env.local   # each variable is explained there
npm run db:migrate
npm run dev
```

Open `/admin`, with any user name and the `ADMIN_PASSWORD`, and connect QuickBooks. Webhooks need a public URL, from a deployment or a tunnel:

```bash
npx tsx --env-file=.env.local scripts/register-webhooks.ts https://your-app.example.com
```

To try it without a connector, turn on "Custom transaction numbers" in the QuickBooks sandbox and create the invoice of an order:

```bash
npx tsx --env-file=.env.local scripts/simulate-connector.ts <order id>
```

The sweep is scheduled in [`vercel.json`](vercel.json). Anywhere else, call it from a scheduler, or by hand:

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/sweep
```

`npm test` needs no account and no database: Postgres runs in memory.

Other scripts: `npm run build`, `npm run start`, `npm run lint`.

## Roadmap

Not implemented yet:

- Write the code to a custom field instead of the memo
- Check the document number format against a real connector
- Require the BigCommerce signature on every webhook
- Login for the dashboard
- More than one store and one QuickBooks company

## Contact

Wanderson Soares, full stack developer
GitHub: https://github.com/wandskk

## License

[MIT](LICENSE)
