const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

const orders = [
  {
    id: 1001,
    coupon: '',
    items: [
      { id: 'rice', name: 'Rice', price: 100, qty: 2, hsn: '1006', gstRate: 5 },
      { id: 'ghee', name: 'Ghee', price: 250, qty: 1, hsn: '0405', gstRate: 12 }
    ],
    invoice: { subtotal: 450, discount: 0, tax: 40, cgst: 20, sgst: 20, total: 490 },
    checkout: { subtotal: 450, discount: 0, tax: 40, total: 490 }
  },
  {
    id: 1002,
    coupon: 'SAVE10',
    items: [
      { id: 'rice', name: 'Rice', price: 300, qty: 2, hsn: '1006', gstRate: 5 },
      { id: 'tea', name: 'Tea', price: 400, qty: 1, hsn: '0902', gstRate: 18 }
    ],
    invoice: { subtotal: 1000, discount: 100, tax: 91.8, cgst: 45.9, sgst: 45.9, total: 991.8 },
    checkout: { subtotal: 1000, discount: 100, tax: 91.8, total: 991.8 }
  },
  {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { id: 'rice', name: 'Rice', price: 1000, qty: 1, hsn: '1006', gstRate: 5 },
      { id: 'ghee', name: 'Ghee', price: 1240, qty: 1, hsn: '0405', gstRate: 12 }
    ],
    invoice: { subtotal: 2240, discount: 150, tax: 185.49, cgst: 92.75, sgst: 92.74, total: 2275.49 },
    checkout: { subtotal: 2240, discount: 150, tax: 185.49, total: 2275.49 }
  },
  {
    id: 1008,
    coupon: '',
    items: [
      { id: 'tea', name: 'Tea', price: 500, qty: 1, hsn: '0902', gstRate: 18 },
      { id: 'coffee', name: 'Coffee', price: 300, qty: 1, hsn: '0901', gstRate: 18 }
    ],
    invoice: { subtotal: 800, discount: 0, tax: 144, cgst: 72, sgst: 72, total: 944 },
    checkout: { subtotal: 800, discount: 0, tax: 144, total: 944 }
  }
];

for (const order of orders) {
  test(`${order.id === 1002 || order.id === 1004 ? 'Invoice matches checkout for' : 'CURRENT BEHAVIOUR: invoice for'} #${order.id} computes its present figures`, () => {
    const actual = invoice.computeInvoiceFigures(order);
    const checkout = pricing.computeTotals(order.items, order.coupon);

    assert.deepEqual(
      { subtotal: actual.subtotal, discount: actual.discount, tax: actual.tax, cgst: actual.cgst, sgst: actual.sgst, total: actual.total },
      order.invoice
    );
    assert.deepEqual(
      { subtotal: checkout.subtotal, discount: checkout.discount, tax: checkout.tax, total: checkout.total },
      order.checkout
    );
  });
}

test('Invoice figures match checkout pricing for modeled orders', () => {
  for (const order of orders) {
    const actual = invoice.computeInvoiceFigures(order);
    const checkout = pricing.computeTotals(order.items, order.coupon);

    assert.equal(actual.subtotal, checkout.subtotal, `subtotal for #${order.id}`);
    assert.equal(actual.discount, checkout.discount, `discount for #${order.id}`);
    assert.equal(actual.tax, checkout.tax, `GST for #${order.id}`);
    assert.equal(actual.total, checkout.total, `total for #${order.id}`);
    assert.deepEqual(
      actual.rows.map(row => row.lineTax),
      checkout.lines.map(line => line.tax),
      `per-line GST for #${order.id}`
    );
  }
});

