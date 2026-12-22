# BigCommerce to QuickBooks coupon sync

Writes the coupon codes of each BigCommerce order on the matching QuickBooks Online invoice or sales receipt.

**[Live dashboard](https://bigcommerce-quickbooks-coupon-sync.vercel.app)**, fed by a trial store and a QuickBooks sandbox. All products, customers and orders are fictional.

## The problem

A connector, the app that copies store orders to QuickBooks, creates the invoice. The invoice arrives with the discount total, but without the coupon code behind it, so the accounting side cannot tell which campaign a discount came from.

This service does not replace the connector. It waits for the document the connector creates and adds the missing piece:

```
Leave at the dock
[BC-COUPON: SAVE10, FREESHIP]
```

The line goes to the document's memo. Text already there is kept. Items, discount, total and balance are not touched.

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

## Decisions

- **One use case.** The webhook, the sweep and the manual retry all run [`ReconcileOrder`](src/application/reconcile-order.use-case.ts). There is one set of rules to test.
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

The automated suite covers the rest, including the closed accounting period, which was not reproduced in the sandbox.

## Limits

- **The connector is simulated.** [`scripts/simulate-connector.ts`](scripts/simulate-connector.ts) creates the invoice in its place, with one generic item and no tax lines. The number format of the real connector has to be checked and set in `QBO_DOC_NUMBER_PREFIX`, which can be empty.
- **The field matters.** The code goes to `PrivateNote`, which QuickBooks shows as "Memo on statement" on invoices. If customers receive statements, a custom field may be a better place.
- **Webhook signature.** Every request must carry a secret header. The BigCommerce signature is verified when it is present, but not required.
- **Finished orders stay finished.** An order marked as synced or without a coupon is not checked again, even if someone edits the order or replaces the invoice later.
- **The dashboard is public in this demo.** It shows order numbers and coupon codes, so a real store should put it behind a login.
- **One store and one QuickBooks company.**
- The dashboard lists up to 100 orders, and its totals count only those.

## Running it

Needs Node 24 (or 22.13 and later), Postgres, a BigCommerce store-level API account with read-only access to orders, and an Intuit developer app.

```bash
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
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/sweep
```

`npm test` needs no account and no database: Postgres runs in memory.

## Stack

Next.js, TypeScript, Postgres, Zod and Vitest, hosted on Vercel.

## License

[MIT](LICENSE)
