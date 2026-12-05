# ShopLedger

ShopLedger is a browser-based point-of-sale app for retail and wholesale shops. It runs on Node.js and Express and stores shop records in a local JSON file.

## Features

- Build carts, apply coupons, and calculate GST at checkout.
- Track physical stock and wholesale holds. Cancelling an order restores its stock.
- Record credit sales and settlements in customer Khata accounts.
- Filter order history by date and print GST invoices from the browser.
- View inventory summaries and reconcile recalculated GST against saved order totals.

## Run locally

Install Node.js and npm, then run these commands from the directory containing `package.json`.

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Set the `PORT` environment variable to use a different port. Shop details, GST rates, and coupon rules are configured in `config.js`.

## Data and repository import

The app reads and writes `data/db.json`. Before importing this project into a shared repository, review that file for customer and sales records and check `config.js` for private shop details or credentials. If the database contains private records, keep it local and use a sanitized copy for the repository. Create `data/db.json` containing `{}` to start with an empty store. Checkout needs product records, and Khata sales need customer records.

## Tests

```sh
node --test
```

## Project layout

| Path | Purpose |
| --- | --- |
| `server.js` | Express entry point, static frontend, and printable invoice route |
| `routes/` | API routes for products, orders, customers, and reports |
| `lib/` | Pricing, tax, inventory, Khata, invoicing, and persistence |
| `public/` | Browser UI |
| `test/` | Node.js tests |

See the [architecture diagram](docs/architecture.svg) for the checkout flow and module relationships.
