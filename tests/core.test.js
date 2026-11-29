/* Unit tests for the pure accounting core.  Run:  node --test tests/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');

function mk() {
  return { customers: [], sales: [], saleItems: [], payments: [], priceHistory: [] };
}
function addCustomer(s, name, place) {
  const c = { id: Core.uid('C'), name, place, phone: '', createdAt: 1, updatedAt: 1 };
  s.customers.push(c); return c;
}
function addSale(s, cust, date, lines, paid, method) {
  const r = Core.makeSaleRecords({ customerId: cust.id, date, lines, paidPaise: paid * 100, paidMethod: method || 'cash' });
  s.sales.push(r.sale); r.items.forEach((i) => s.saleItems.push(i)); return r;
}
function addPay(s, cust, date, amt, method) {
  const p = Core.makePaymentRecord({ customerId: cust.id, date, amountPaise: amt * 100, method: method || 'cash' });
  s.payments.push(p); return p;
}
const L = (type, kg, price) => ({ type, weightGrams: Core.parseWeight(String(kg)), pricePaise: price * 100 });
const bal = (s, c) => Core.buildLedger(s).byCustomer[c.id].balance / 100;

test('money & weight parsing', () => {
  assert.equal(Core.parseMoney('40'), 4000);
  assert.equal(Core.parseMoney('1,250.5'), 125050);
  assert.equal(Core.parseMoney('₹ 12.34'), 1234);
  assert.equal(Core.parseMoney('12.345'), null);
  assert.equal(Core.parseMoney('abc'), null);
  assert.equal(Core.parseMoney('-5'), null);
  assert.equal(Core.parseMoney(''), null);
  assert.equal(Core.parseWeight('15'), 15000);
  assert.equal(Core.parseWeight('2.5'), 2500);
  assert.equal(Core.parseWeight('0.125'), 125);
  assert.equal(Core.parseWeight('1.2345'), null);
  assert.equal(Core.parseWeight('x'), null);
});

test('TEST 15: decimal weights and currency calculations are exact', () => {
  assert.equal(Core.itemTotal(15000, 5000), 75000);       // 15kg x 50 = 750
  assert.equal(Core.itemTotal(2500, 4500), 11250);        // 2.5kg x 45 = 112.50
  assert.equal(Core.itemTotal(333, 4000), 1332);          // 0.333kg x 40 = 13.32
  assert.equal(Core.itemTotal(12500, 4000), 50000);       // 12.5kg x 40 = 500
  assert.equal(Core.itemTotal(7, 4001), 28);              // rounding to nearest paise
  // 0.1+0.2 style float traps never occur because everything is integer
  assert.equal(Core.itemTotal(Core.parseWeight('0.3'), Core.parseMoney('0.1')), 3);
  assert.equal(Core.formatMoney(75000), '₹750');
  assert.equal(Core.formatMoney(11250), '₹112.50');
  assert.equal(Core.formatMoney(10500000), '₹1,05,000');
  assert.equal(Core.formatMoney(115000), '₹1,150');
  assert.equal(Core.formatMoney(-2500), '-₹25');
  assert.equal(Core.formatKg(2500), '2.5'); assert.equal(Core.formatKg(15000), '15'); assert.equal(Core.formatKg(125), '0.125');
  assert.equal(Core.paiseToInput(4250), '42.5'); assert.equal(Core.paiseToInput(4000), '40'); assert.equal(Core.paiseToInput(4205), '42.05');
});

test('TESTS 2-4, 6: Kumar scenario balances', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'Villupuram');
  addSale(s, k, '2026-11-07', [L('red', 15, 50)], 500);
  assert.equal(bal(s, k), 250);                                   // TEST 2
  addSale(s, k, '2026-11-08', [L('white', 10, 40)], 0);
  assert.equal(bal(s, k), 650);                                   // TEST 3
  addSale(s, k, '2026-11-09', [L('red', 10, 50), L('white', 5, 40)], 300);
  assert.equal(bal(s, k), 1050);                                  // TEST 4
  addPay(s, k, '2026-11-09', 500);
  assert.equal(bal(s, k), 550);                                   // TEST 6
  const led = Core.buildLedger(s);
  assert.equal(led.totals.outstanding / 100, 550);
});

test('TEST 5: price change never alters old sales (each item stores its own price)', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'V');
  s.priceHistory.push({ id: 'p1', type: 'red', pricePaise: 5000, date: '2026-11-01', timestamp: 1 });
  const old = addSale(s, k, '2026-11-07', [L('red', 15, 50)], 0);
  s.priceHistory.push({ id: 'p2', type: 'red', pricePaise: 6000, date: '2026-11-09', timestamp: 2 });
  assert.equal(Core.currentPrice(s.priceHistory, 'red'), 6000);
  assert.equal(Core.priceAt(s.priceHistory, 'red', '2026-11-08'), 5000);
  assert.equal(Core.priceAt(s.priceHistory, 'red', '2026-11-09'), 6000);
  assert.equal(Core.priceAt(s.priceHistory, 'red', '2026-10-01'), 5000);   // before first record -> earliest
  assert.equal(old.items[0].pricePaise, 5000);
  assert.equal(bal(s, k), 750);                                            // still 15 x 50
  addSale(s, k, '2026-11-10', [L('red', 10, 60)], 0);
  assert.equal(bal(s, k), 750 + 600);
});

test('TEST 7: editing an old sale recalculates balance without duplicating', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'V');
  const r = addSale(s, k, '2026-11-07', [L('red', 15, 50)], 500);
  addSale(s, k, '2026-11-08', [L('white', 10, 40)], 0);
  assert.equal(bal(s, k), 650);
  // edit 15kg -> 12kg
  const it = s.saleItems.find((i) => i.saleId === r.sale.id);
  it.weightGrams = 12000; it.totalPaise = Core.itemTotal(12000, it.pricePaise);
  const sale = s.sales.find((x) => x.id === r.sale.id); sale.totalPaise = it.totalPaise;
  assert.equal(bal(s, k), 600 - 500 + 400);
  assert.equal(s.sales.length, 2); assert.equal(s.saleItems.length, 2);
});

test('TEST 8: editing a payment changes it in place - no duplicate', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'V');
  addSale(s, k, '2026-11-07', [L('red', 20, 50)], 0);
  const p = addPay(s, k, '2026-11-08', 300);
  assert.equal(bal(s, k), 700);
  p.amountPaise = 400 * 100;
  assert.equal(bal(s, k), 600);
  assert.equal(s.payments.length, 1);
});

test('TEST 9: customers are completely separate', () => {
  const s = mk(); const a = addCustomer(s, 'Kumar', 'V'); const b = addCustomer(s, 'Selvi', 'G');
  addSale(s, a, '2026-11-07', [L('red', 10, 50)], 0);
  addSale(s, b, '2026-11-07', [L('white', 5, 40)], 100);
  addPay(s, a, '2026-11-08', 100);
  assert.equal(bal(s, a), 400); assert.equal(bal(s, b), 100);
  assert.equal(Core.buildLedger(s).totals.outstanding / 100, 500);
});

test('void sale / void payment are not counted and are reversible', () => {
  const s = mk(); const k = addCustomer(s, 'K', 'V');
  const r = addSale(s, k, '2026-11-07', [L('red', 10, 50)], 100);
  const p = addPay(s, k, '2026-11-08', 200);
  assert.equal(bal(s, k), 200);
  r.sale.status = 'void';
  assert.equal(bal(s, k), -200);                    // only the payment remains -> advance
  r.sale.status = 'active'; p.status = 'void';
  assert.equal(bal(s, k), 400);
  p.status = 'active';
  assert.equal(bal(s, k), 200);
  const sum = Core.summarize(s, '2026-11-01', '2026-11-30');
  assert.equal(sum.salesTotal / 100, 500);
});

test('advance (overpayment) is shown separately and not counted as outstanding', () => {
  const s = mk(); const a = addCustomer(s, 'A', 'x'); const b = addCustomer(s, 'B', 'y');
  addSale(s, a, '2026-11-07', [L('red', 10, 50)], 0);
  addPay(s, a, '2026-11-08', 800);
  addSale(s, b, '2026-11-07', [L('red', 2, 50)], 0);
  const led = Core.buildLedger(s);
  assert.equal(led.byCustomer[a.id].balance / 100, -300);
  assert.equal(led.totals.outstanding / 100, 100);   // only B
  assert.equal(led.totals.advance / 100, 300);
  assert.equal(led.totals.owingCustomers, 1);
});

test('ledger running balance is chronological and oldest-unpaid uses FIFO', () => {
  const s = mk(); const k = addCustomer(s, 'K', 'V');
  addSale(s, k, '2026-11-01', [L('red', 10, 50)], 0);     // 500
  addSale(s, k, '2026-11-05', [L('red', 10, 50)], 0);     // 500
  addPay(s, k, '2026-11-06', 600);
  const L1 = Core.buildLedger(s).byCustomer[k.id];
  assert.equal(L1.balance / 100, 400);
  assert.equal(L1.oldestUnpaidDate, '2026-11-05');        // first sale is covered, second still open
  assert.deepEqual(L1.entries.map((e) => e.balanceAfter / 100), [500, 1000, 400]);
});

test('daily summary keeps sales and collections separate', () => {
  const s = mk(); const k = addCustomer(s, 'K', 'V'); const m = addCustomer(s, 'M', 'T');
  addSale(s, k, '2026-11-08', [L('red', 10, 50)], 0);                      // older sale, unpaid
  addSale(s, m, '2026-11-09', [L('red', 15, 50), L('white', 10, 40)], 1000, 'upi'); // 750+400=1150, paid 1000
  addPay(s, k, '2026-11-09', 500, 'cash');                                 // collects old balance
  const d = Core.summarize(s, '2026-11-09', '2026-11-09');
  assert.equal(d.redGrams, 15000); assert.equal(d.whiteGrams, 10000); assert.equal(d.totalGrams, 25000);
  assert.equal(d.salesTotal / 100, 1150);
  assert.equal(d.pendingFromSales / 100, 150);
  assert.equal(d.paidForSales / 100, 1000);
  assert.equal(d.olderPayments / 100, 500);
  assert.equal(d.collected / 100, 1500);
  assert.equal(d.byMethod.upi / 100, 1000); assert.equal(d.byMethod.cash / 100, 500);
  assert.equal(d.salesTotal, d.paidForSales + d.pendingFromSales);
  assert.equal(d.collected, d.paidForSales + d.olderPayments);
  // an over-payment at sale time counts as money for older balance
  const s2 = mk(); const c = addCustomer(s2, 'C', 'V');
  addSale(s2, c, '2026-11-09', [L('white', 5, 40)], 500);                   // 200 sale, paid 500
  const d2 = Core.summarize(s2, '2026-11-09', '2026-11-09');
  assert.equal(d2.pendingFromSales, 0); assert.equal(d2.olderPayments / 100, 300); assert.equal(d2.collected / 100, 500);
});

test('dates use local calendar days (no UTC shift) and week/month helpers', () => {
  const ts = new Date(2026, 10, 9, 23, 59, 0).getTime();     // 9 Nov 2026 11:59 PM local
  assert.equal(Core.localDate(ts), '2026-11-09');
  assert.equal(Core.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(Core.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(Core.weekStart('2026-11-09'), '2026-11-09');  // Monday
  assert.equal(Core.weekStart('2026-11-15'), '2026-11-09');  // Sunday -> previous Monday
  assert.equal(Core.monthStart('2026-11-09'), '2026-11-01');
  assert.equal(Core.monthEnd('2026-02-10'), '2026-02-28');
  assert.equal(Core.weekday('2026-11-09').en, 'Monday');
  assert.equal(Core.weekday('2026-11-09').ta, 'திங்கள்');
  assert.equal(Core.formatDate('2026-11-09'), '09 Nov 2026');
  assert.equal(Core.formatTime(new Date(2026, 10, 9, 15, 5).getTime()), '3:05 PM');
  assert.equal(Core.formatTime(new Date(2026, 10, 9, 0, 5).getTime()), '12:05 AM');
  assert.ok(!Core.isDateStr('2026-02-30'));
});

test('duplicate customer detection warns but never merges', () => {
  const cs = [{ id: '1', name: 'Kumar', place: 'Villupuram' }, { id: '2', name: 'Kumar', place: 'Gingee' }];
  assert.equal(Core.findSimilarCustomers(cs, 'kumar ', 'villupuram').length, 1);
  assert.equal(Core.findSimilarCustomers(cs, 'Kumaar', 'Villupuram').length, 1);   // typo
  assert.equal(Core.findSimilarCustomers(cs, 'Kumar', 'Tindivanam').length, 0);
  assert.equal(Core.findSimilarCustomers(cs, 'Kumar', 'Villupuram', '1').length, 0); // excluding itself
  assert.ok(Core.customerMatches({ name: 'Kumar', place: 'Villupuram', phone: '98765 43210' }, '9876'));
  assert.ok(Core.customerMatches({ name: 'Kumar', place: 'Villupuram' }, 'villu'));
  assert.ok(!Core.customerMatches({ name: 'Kumar', place: 'Villupuram' }, 'selvi'));
});

test('backup validation accepts good data and rejects tampered data', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'V');
  addSale(s, k, '2026-11-07', [L('red', 15, 50)], 500); addPay(s, k, '2026-11-08', 100);
  s.priceHistory.push({ id: 'p1', type: 'red', pricePaise: 5000, date: '2026-11-01', timestamp: 1 });
  const good = () => JSON.parse(JSON.stringify({ app: 'GuavaFarmBook', version: 1, stores: { ...s, settings: [{ key: 'languageMode', value: 'both' }], auditLogs: [] } }));
  let r = Core.validateBackup(good()); assert.ok(r.ok, r.errors.join('|'));
  assert.equal(r.counts.sales, 1);
  let b = good(); b.app = 'Other'; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.sales[0].customerId = 'ghost'; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.saleItems[0].totalPaise = 1; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.sales[0].totalPaise = 1; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.payments[0].amountPaise = -5; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.payments[0].amountPaise = 10.5; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.sales[0].date = '2026-13-45'; assert.ok(!Core.validateBackup(b).ok);
  b = good(); b.stores.customers.push(b.stores.customers[0]); assert.ok(!Core.validateBackup(b).ok);   // duplicate id
  b = good(); delete b.stores.payments; assert.ok(!Core.validateBackup(b).ok);
  assert.ok(!Core.validateBackup(null).ok); assert.ok(!Core.validateBackup([]).ok); assert.ok(!Core.validateBackup('x').ok);
});

test('sale line validation (Tamil + English messages)', () => {
  assert.ok(!Core.validateSaleLines([]).ok);
  let v = Core.validateSaleLines([{ type: 'red', weightGrams: 0, pricePaise: 5000 }]);
  assert.ok(!v.ok); assert.ok(v.errors[0].ta.length > 0 && v.errors[0].en.length > 0);
  assert.ok(Core.validateSaleLines([{ type: 'red', weightGrams: 1500, pricePaise: 5000 }]).ok);
  assert.ok(!Core.validateSaleLines([{ type: 'blue', weightGrams: 1500, pricePaise: 5000 }]).ok);
});

test('CSV escaping and formula-injection guard', () => {
  assert.equal(Core.csvCell('a,b'), '"a,b"');
  assert.equal(Core.csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(Core.csvCell('=1+1'), "'=1+1");
  assert.equal(Core.csvCell('-50.00'), '-50.00');
  assert.equal(Core.csvMoney(115000), '1150.00'); assert.equal(Core.csvMoney(5), '0.05');
});

test('SCENARIO 7: starting balance is kept apart from sales/payments and recalculates when corrected', () => {
  const s = mk(); const r = addCustomer(s, 'Ramesh', 'Villupuram');
  r.openingPaise = 150000;                                           // owes Rs 1,500 from the old notebook
  assert.equal(bal(s, r), 1500);
  const led0 = Core.buildLedger(s).byCustomer[r.id];
  assert.equal(led0.opening, 150000); assert.equal(led0.totalSales, 0); assert.equal(led0.totalPaid, 0);
  assert.equal(led0.entries.length, 0);                              // not a sale, not a payment
  addSale(s, r, '2026-11-10', [L('red', 10, 35)], 100);              // 350, paid 100
  assert.equal(bal(s, r), 1500 + 350 - 100);
  const p = addPay(s, r, '2026-11-11', 200);
  assert.equal(bal(s, r), 1550);
  r.openingPaise = 120000;                                           // corrected 1,500 -> 1,200
  assert.equal(bal(s, r), 1250);
  const led = Core.buildLedger(s).byCustomer[r.id];
  assert.deepEqual(led.entries.map((e) => e.balanceAfter / 100), [1450, 1250]);   // running balances start from the opening
  assert.equal(led.totalSales / 100, 350); assert.equal(led.totalPaid / 100, 300);
  assert.equal(Core.buildLedger(s).totals.outstanding / 100, 1250);
  // reports must not count the opening balance as a sale or as money received
  const sum = Core.summarize(s, '2026-11-01', '2026-11-30');
  assert.equal(sum.salesTotal / 100, 350); assert.equal(sum.collected / 100, 300);
  // customers without the field behave as before
  assert.equal(Core.openingOf({}), 0); assert.equal(Core.openingOf({ openingPaise: -5 }), 0); assert.equal(Core.openingOf({ openingPaise: 2.5 }), 0);
  // opening can be settled by payments: oldest unpaid date is the customer's first day
  const s2 = mk(); const c2 = addCustomer(s2, 'A', 'x'); c2.openingPaise = 50000; c2.createdAt = new Date(2026, 10, 1, 12).getTime();
  addSale(s2, c2, '2026-11-05', [L('red', 2, 50)], 0);
  assert.equal(Core.buildLedger(s2).byCustomer[c2.id].oldestUnpaidDate, '2026-11-01');
  addPay(s2, c2, '2026-11-06', 500);
  assert.equal(Core.buildLedger(s2).byCustomer[c2.id].oldestUnpaidDate, '2026-11-05');
});

test('backup validation: starting balance must be a non-negative whole number of paise', () => {
  const s = mk(); const k = addCustomer(s, 'Kumar', 'V'); k.openingPaise = 120000;
  const mkB = () => JSON.parse(JSON.stringify({ app: 'GuavaFarmBook', version: 1, stores: { ...s, settings: [], auditLogs: [] } }));
  assert.ok(Core.validateBackup(mkB()).ok);
  let b = mkB(); b.stores.customers[0].openingPaise = -1; assert.ok(!Core.validateBackup(b).ok);
  b = mkB(); b.stores.customers[0].openingPaise = 10.5; assert.ok(!Core.validateBackup(b).ok);
  b = mkB(); delete b.stores.customers[0].openingPaise; assert.ok(Core.validateBackup(b).ok);   // old backups have none
});

test('Tamil names keep their vowel signs when compared', () => {
  assert.equal(Core.normName('ராமு'), 'ராமு');
  assert.notEqual(Core.normName('ராமு'), Core.normName('ரமா'));
  assert.ok(Core.customerMatches({ name: 'முருகன்', place: 'கடலூர்' }, 'முரு'));
  assert.ok(!Core.customerMatches({ name: 'முருகன்', place: 'கடலூர்' }, 'மரம்'));
  assert.equal(Core.findSimilarCustomers([{ id: '1', name: 'ராமு', place: 'கடலூர்' }], 'ரமா', 'கடலூர்').length, 0);
  assert.equal(Core.findSimilarCustomers([{ id: '1', name: 'ராமு', place: 'கடலூர்' }], 'ராமு ', 'கடலூர்').length, 1);
});
