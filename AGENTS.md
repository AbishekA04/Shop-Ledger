# ShopLedger repository guidelines

ShopLedger is a CommonJS Node.js and Express app for point-of-sale checkout, Khata credit accounts, and GST invoices. Work in the repository root. The nested `ShopLedger-main/` is a separate copy and should be edited only when explicitly requested.

## Where to make changes

- `server.js` serves `public/`, mounts the routers at `/api`, and serves printable HTML at `/orders/:id/invoice`. It exports the app and listens only when run directly.
- `routes/` contains the products, orders, customers, and reports routers. Keep HTTP handling here and put reusable business rules in `lib/`.
- `lib/pricing.js`, `lib/coupons.js`, and `lib/tax.js` calculate checkout totals. `lib/invoice.js` uses the same pricing code, and GST reconciliation compares recomputed figures with saved order totals.
- `lib/orders.js` handles order history and cancellation. Dates are stored as `DD/MM/YYYY` strings, and the date picker sends `YYYY-MM-DD`. For date changes, check ranges across months and years and orders with the same date.
- `lib/ledger.js` handles Khata charges, reversals, and settlements. For settlement changes, check the customer aggregates and the settlement record together. The browser submits the amount as a string, and existing customer aggregates may contain strings.
- `public/index.html`, `public/js/app.js`, and `public/css/style.css` make up the browser UI. `docs/architecture.svg` maps the app and checkout flow.
- `config.js` holds shop and runtime settings. Keep real shop details, admin keys, and environment-specific values out of commits.

## Development and verification

- Run `npm install` to install dependencies and `npm start` to start the app. The default URL is `http://localhost:3000`. Set `PORT` to override it.
- Run `node --test` for the built-in Node tests, or `node --test test/invoice.test.js` for the invoice and checkout pricing parity test. `npm test` is a failing placeholder. There are no build or lint scripts.
- Smoke-test changed API or browser flows, including relevant error cases. Use a disposable application copy for any check that writes data. `lib/store.js` resolves `data/db.json` relative to its own location and rewrites the entire file.
- Preserve existing records in `data/db.json`. When changing pricing or invoicing, check both new sales and existing orders.
- For invoice and checkout pricing discrepancies, add characterization tests with `node:test` and `node:assert` before changing implementation. Use in-memory order fixtures and compare `invoice.computeInvoiceFigures` with `pricing.computeTotals`; do not read or write `data/db.json` for unit tests. Keep current-behavior tests explicit, then add a regression test for the correct checkout-parity behavior. Limit implementation changes to the relevant invoice or tax module unless the task authorizes more files.

## Code and review

Follow the surrounding CommonJS style with two-space indentation, single quotes, semicolons, and camelCase identifiers. Use short, imperative commit subjects. In pull requests, summarize the behavior changes and verification, link related work when available, and include screenshots for visible UI changes.

## Application walkthrough

Shop staff use the browser to build carts, apply coupons, record sales, and print GST invoices. Khata lets customers buy on credit and settle their balances later. The dashboard shows inventory and compares recalculated GST figures with saved order totals.

### Module map

| Path | Responsibility |
| --- | --- |
| server.js | Parses JSON, serves the browser UI, mounts routers at `/api`, and renders printable invoices through `invoice.render()`. |
| config.js | Defines shop and port settings, GST rates, coupon rules, inventory defaults, and the admin export key. |
| routes/ | `products.js` lists products and coupons, `orders.js` handles orders and cancellation, `customers.js` lists accounts and records settlements, and `reports.js` serves dashboard, GST reconciliation, pricing preview, and export. |
| lib/ | `inventory.js`, `orders.js`, and `ledger.js` manage stock, orders, and Khata. `pricing.js`, `coupons.js`, and `tax.js` compute totals. `invoice.js`, `reports.js`, `dates.js`, and `store.js` handle invoices, summaries, dates, and persistence. |
| public/ | Browser HTML, CSS, and JavaScript for checkout, order history, Khata, and audit screens. |
| data/db.json | Products, orders, customers, settlements, audit entries, and ID counters. |

See [the architecture diagram](docs/architecture.svg) for the module layout and numbered checkout flow.

### Checkout and stock

1. The Place Order handler in `public/js/app.js` calls `getSelectedCartItems()` and posts `items`, `customerId`, `customer`, `paymentMode`, `status`, and `coupon` to `POST /api/orders`. Cart lines use `id` and `qty`.
2. The handler in `routes/orders.js` calls `store.read()` and resolves products with `inventory.find()`. It rejects empty carts and unknown product IDs with HTTP 400. It parses quantity with `parseInt()` and defaults invalid or less-than-one values to one. New saved lines have `id`, `sku`, `name`, `hsn`, `price`, and `qty`.
3. `inventory.check()` sums quantities for duplicate product IDs and returns a stock failure if the sum exceeds `inventory.getSellableStock()`. The route returns HTTP 409 for insufficient stock. Sellable stock is physical `stock` minus `reserved`, clamped to zero. The product record also has `id`, `sku`, `name`, `category`, `unit`, `hsn`, `price`, and `reorderLevel`. The catalog endpoint derives `sellable` and `gstPercent`.
4. The route calls `pricing.subtotal()`, `coupons.normalizeCode()`, and `coupons.validate()` for a supplied code. Invalid coupons return HTTP 400. `pricing.computeTotals()` allocates the discount across lines and uses `tax.getRateForItem()` to compute GST on discounted line values.
5. For Khata sales, `ledger.chargeOrderToKhata()` checks the account and credit limit and updates `totalBilled` and `balance`. `inventory.reserve()` then subtracts line quantities from physical `stock` for successful orders, including pending orders. Wholesale holds in `reserved` stay unchanged.
6. `orders.add()` increments `nextOrderId`, calls `dates.today()`, and saves customer and payment details, status, line snapshots, coupon, subtotal, discount, tax, and total. `store.appendAudit()` records `ORDER_CREATED`, and `store.write()` saves the order, stock, and any Khata changes together. The API returns HTTP 201 with the saved order.

### Cancellation

`POST /api/orders/:id/cancel` calls `orders.cancel()`, which rejects missing or already-cancelled orders and sets `status`, `cancelledAt`, and `cancelReason`. `inventory.release()` adds each line's `qty` to physical `stock`. It uses the saved line's `id`, falls back to `productId` for a missing or null ID, and skips products that are absent. The `reserved` field stays unchanged. Khata cancellation calls `ledger.reverseOrderDebit()`. The route appends `ORDER_CANCELLED` to the audit log and writes the updated JSON.

### Known risks and open questions

- Checkout coerces quantities and accepts caller-provided payment modes and statuses without allowlists. Creating an order with status `cancelled` can deduct stock and make the cancellation endpoint reject a later attempt to restore it.
- `store.write()` overwrites the whole file synchronously and has no locking or atomic replacement. Multiple app processes could lose updates, and an interrupted write could leave invalid JSON. Audit history is capped at 100 entries.
- The root app has no visible authentication middleware for checkout, cancellation, customers, or invoices. Export takes a query-string key from configuration, and the order register inserts customer names into HTML. Deployment access controls are unverified.
- Pricing preview and checkout resolve cart lines separately. Preview skips unknown products, accepts positive fractional quantities, and skips the stock check. Historical invoices recalculate with current coupon and GST rules, which can lead to differences from the saved order.
- Khata charges may add string-valued aggregates before converting them to numbers. Older data could produce incorrect balances or credit checks.
- The manifest declares Express `^4.17.1` and body-parser `^1.19.0`. The root has no lockfile, so the manifest does not identify deployed versions. The reset-route comment and `allowBackorder` setting have no corresponding active route or reader in the root app.

1. Who can reach the deployed app, and where are staff permissions enforced?
2. Who updates wholesale holds in `reserved`, and should pending orders deduct physical stock immediately?
3. Should historical invoices reproduce saved figures when GST or coupon rules change?
