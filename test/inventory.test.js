var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function pendingOrder() {
  var product = { id: 11, sku: 'SPC-001', name: 'Byadgi Chilli Powder', hsn: '0904', price: 220, stock: 4, reserved: 3 };
  var items = [{ id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 1 }];
  var order = { id: 1007, status: 'pending', paymentMode: 'cash', items: items };
  return { products: [product], orders: [order] };
}

function stockCounts(product) {
  return { stock: product.stock, reserved: product.reserved };
}

test('CURRENT BEHAVIOUR: stock check accepts Qty 1 and rejects Qty 2 with one sellable', function () {
  var products = [{ id: 6, name: 'Ghee', stock: 1, reserved: 0 }];
  assert.deepEqual(inventory.check(products, [{ id: 6, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 6, qty: 2 }]), {
    ok: false,
    msg: 'Ghee is out of stock (1 sellable available)'
  });
});

test('stock check rejects zero-quantity lines', function () {
  var products = [{ id: 6, name: 'Ghee', stock: 1, reserved: 0 }];
  assert.deepEqual(inventory.check(products, [{ id: 6, qty: 1 }, { id: 6, qty: 0 }]), {
    ok: false,
    msg: 'Ghee quantity must be a positive whole number'
  });
});

test('CURRENT BEHAVIOUR: wholesale reservations count against sellable stock', function () {
  var db = pendingOrder();
  assert.equal(inventory.getSellableStock(db.products[0]), 1);
  assert.deepEqual(inventory.check(db.products, db.orders[0].items), { ok: true });
});

test('CURRENT BEHAVIOUR: pending cancellation restores physical stock and preserves reservations', function () {
  var db = pendingOrder();
  var product = db.products[0];
  assert.deepEqual(stockCounts(product), { stock: 4, reserved: 3 });
  inventory.reserve(db.products, db.orders[0].items);
  assert.deepEqual(stockCounts(product), { stock: 3, reserved: 3 });
  var result = orders.cancel(db, 1007);
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.deepEqual(stockCounts(product), { stock: 4, reserved: 3 });
});

test('checkout can commit the last sellable unit without consuming wholesale reservations', function () {
  var db = pendingOrder();
  var items = db.orders[0].items;
  assert.equal(inventory.check(db.products, items).ok, true);
  assert.equal(inventory.check(db.products, items.concat(items)).ok, false);
  inventory.reserve(db.products, items);
  assert.deepEqual(stockCounts(db.products[0]), { stock: 3, reserved: 3 });
  assert.equal(inventory.check(db.products, items).ok, false);
});

test('cancelling a pending order restores committed units exactly once', function () {
  var db = pendingOrder();
  var order = db.orders[0];
  inventory.reserve(db.products, order.items);
  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.equal(orders.cancel(db, order.id).ok, false);
  assert.deepEqual(stockCounts(db.products[0]), { stock: 4, reserved: 3 });
});
