var test = require('node:test');
var assert = require('node:assert/strict');
var dates = require('../lib/dates');
var ledger = require('../lib/ledger');
var orders = require('../lib/orders');

function orderFixture() {
  return {
    orders: [
      { id: 3, date: '15/03/2022' },
      { id: 4, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 1, date: '28/12/2021' }
    ]
  };
}

function orderIds(filters) {
  return orders.list(orderFixture(), filters).map(function (order) {
    return order.id;
  });
}

function ledgerFixture() {
  return {
    customers: [{
      id: 1,
      name: 'Meera',
      openingBalance: 32.01,
      totalBilled: 2400,
      totalSettled: 1200,
      balance: 1232.01
    }],
    settlements: [],
    nextSettlementId: 501
  };
}

function assertSettlement(db, result, amount, totalSettled, balance) {
  assert.equal(result.ok, true);
  assert.strictEqual(result.customer, db.customers[0]);
  assert.equal(result.customer.totalSettled, totalSettled);
  assert.equal(result.customer.balance, balance);
  assert.deepEqual(db.settlements, [result.settlement]);
  assert.deepEqual(result.settlement, {
    id: 501,
    customerId: 1,
    customerName: 'Meera',
    date: dates.today(),
    amount: amount,
    mode: 'upi',
    note: 'Khata settlement'
  });
  assert.equal(db.nextSettlementId, 502);
}

test('normalizeDateKey returns a year-first key for both date formats', function () {
  assert.equal(dates.normalizeDateKey(' 2022-03-15 '), '2022-03-15');
  assert.equal(dates.normalizeDateKey(' 15/03/2022 '), '2022-03-15');
  assert.equal(dates.getFiscalYear('31/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-04-01'), 'FY22-23');
});

test('CURRENT BEHAVIOUR: normalizeDateKey handles empty and unrecognized input', function () {
  assert.equal(dates.normalizeDateKey(), '');
  assert.equal(dates.normalizeDateKey(''), '');
  assert.equal(dates.normalizeDateKey(' invalid '), 'invalid');
});

test('CURRENT BEHAVIOUR: numeric settlement reduces Meera’s balance to 732.01', function () {
  var db = ledgerFixture();
  assertSettlement(db, ledger.recordSettlement(db, 1, 500), 500, 1700, 732.01);
});

test('string settlement reduces Meera’s balance to 732.01', function () {
  var db = ledgerFixture();
  assertSettlement(db, ledger.recordSettlement(db, 1, '500'), 500, 1700, 732.01);
});

[0, -500].forEach(function (amount) {
  test('CURRENT BEHAVIOUR: rejects settlement amount ' + amount + ' without mutation', function () {
    var db = ledgerFixture();
    assert.deepEqual(ledger.recordSettlement(db, 1, amount), {
      ok: false,
      error: 'Settlement amount must be greater than zero'
    });
    assert.deepEqual(db, ledgerFixture());
  });
});

test('order history sorts chronologically and keeps same-date orders in input order', function () {
  assert.deepEqual(orderIds(), [3, 4, 2, 1]);
});

test('order history applies inclusive date-picker bounds across months and years', function () {
  assert.deepEqual(orderIds({ from: '2022-01-30' }), [3, 4, 2]);
  assert.deepEqual(orderIds({ to: '2022-03-15' }), [3, 4, 2, 1]);
  assert.deepEqual(orderIds({ from: '2022-01-30', to: '2022-03-15' }), [3, 4, 2]);
  assert.deepEqual(orderIds({ from: '2021-12-28', to: '2022-01-30' }), [2, 1]);
});

test('string settlements and stored string aggregates use numeric arithmetic', function () {
  var db = ledgerFixture();
  var customer = db.customers[0];
  customer.openingBalance = '32.01';
  customer.totalBilled = '2400';
  customer.totalSettled = '1200';
  assertSettlement(db, ledger.recordSettlement(db, 1, '500'), 500, 1700, 732.01);
  assert.equal(ledger.listCustomers(db)[0].balance, 732.01);
});

test('invalid settlement amounts leave the customer and settlement records unchanged', function () {
  ['invalid', 'Infinity', Infinity, NaN, '', '0', '-500', true, [500]].forEach(function (amount) {
    var db = ledgerFixture();
    var result = ledger.recordSettlement(db, 1, amount);
    assert.equal(result.ok, false, 'Rejected amount: ' + String(amount));
    assert.deepEqual(db, ledgerFixture());
  });
});
