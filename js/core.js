/* GUAVA FARM - core.js
 * Pure logic: money, weight, dates, accounting ledger, backup validation.
 * No DOM / IndexedDB access here, so it can be unit-tested in Node.
 *
 * MONEY  : always integer paise (1 rupee = 100 paise).
 * WEIGHT : always integer grams (1 kg = 1000 g).
 * PRICE  : integer paise per kg.
 * Item total (paise) = round(grams * pricePaisePerKg / 1000)
 */
(function (root) {
  'use strict';

  var Core = {};

  var MAX_PAISE = 100000000000; // Rs 1,000 crore - sanity cap
  var MAX_GRAMS = 100000000;    // 1,00,000 kg - sanity cap

  // ---------------------------------------------------------------- parsing
  /** "1,250.50" / "₹ 40" -> paise (integer) or null when invalid. Max 2 decimals. */
  Core.parseMoney = function (str) {
    if (str === null || str === undefined) return null;
    var s = String(str).replace(/[₹,\s]/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var parts = s.split('.');
    var paise = parseInt(parts[0], 10) * 100 + (parts[1] ? parseInt((parts[1] + '0').slice(0, 2), 10) : 0);
    if (!isFinite(paise) || paise > MAX_PAISE) return null;
    return paise;
  };

  /** "15" / "2.5" -> grams (integer) or null. Max 3 decimals. Zero is allowed here; callers check > 0. */
  Core.parseWeight = function (str) {
    if (str === null || str === undefined) return null;
    var s = String(str).replace(/[\s,]/g, '');
    if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
    var parts = s.split('.');
    var g = parseInt(parts[0], 10) * 1000 + (parts[1] ? parseInt((parts[1] + '000').slice(0, 3), 10) : 0);
    if (!isFinite(g) || g > MAX_GRAMS) return null;
    return g;
  };

  /** Item total in paise (rounded to nearest paise). */
  Core.itemTotal = function (grams, pricePaise) {
    return Math.round((grams * pricePaise) / 1000);
  };

  // -------------------------------------------------------------- formatting
  function groupIndian(intStr) {
    if (intStr.length <= 3) return intStr;
    var last3 = intStr.slice(-3);
    var rest = intStr.slice(0, -3);
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }

  /** paise -> "₹1,150" or "₹112.50". */
  Core.formatMoney = function (paise, opts) {
    opts = opts || {};
    var neg = paise < 0;
    var abs = Math.abs(paise);
    var rupees = Math.floor(abs / 100);
    var p = abs % 100;
    var out = groupIndian(String(rupees));
    if (p !== 0 || opts.forceDecimals) out += '.' + (p < 10 ? '0' : '') + p;
    return (neg ? '-' : '') + '₹' + out;
  };

  /** grams -> "15" / "2.5" / "2.125" (no trailing zeros). */
  Core.formatKg = function (grams) {
    var kg = Math.floor(grams / 1000);
    var g = grams % 1000;
    if (g === 0) return String(kg);
    var frac = String(g);
    while (frac.length < 3) frac = '0' + frac;
    frac = frac.replace(/0+$/, '');
    return kg + '.' + frac;
  };

  /** paise -> plain input string "40" / "42.5" (for input fields). */
  Core.paiseToInput = function (paise) {
    var rupees = Math.floor(paise / 100);
    var p = paise % 100;
    if (p === 0) return String(rupees);
    var f = (p < 10 ? '0' : '') + p;
    return rupees + '.' + f.replace(/0$/, '');
  };

  // ------------------------------------------------------------------ dates
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DAYS_TA = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];
  Core.MONTHS = MONTHS;
  Core.DAYS_EN = DAYS_EN;
  Core.DAYS_TA = DAYS_TA;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /** Local (device) date string YYYY-MM-DD from a timestamp. NEVER uses UTC. */
  Core.localDate = function (ts) {
    var d = new Date(ts === undefined ? Date.now() : ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };
  Core.today = function () { return Core.localDate(Date.now()); };

  Core.isDateStr = function (s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
  };

  function dateObj(s) {
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
  }
  Core.addDays = function (s, n) {
    var d = dateObj(s);
    d.setDate(d.getDate() + n);
    return Core.localDate(d.getTime());
  };
  /** Monday of the week containing s. */
  Core.weekStart = function (s) {
    var d = dateObj(s);
    var dow = (d.getDay() + 6) % 7; // Monday = 0
    return Core.addDays(s, -dow);
  };
  Core.monthStart = function (s) { return s.slice(0, 8) + '01'; };
  Core.monthEnd = function (s) {
    var p = s.split('-').map(Number);
    var d = new Date(p[0], p[1], 0, 12);
    return Core.localDate(d.getTime());
  };
  /** "09 Nov 2026" */
  Core.formatDate = function (s) {
    if (!Core.isDateStr(s)) return s || '';
    var p = s.split('-');
    return p[2] + ' ' + MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0];
  };
  Core.weekday = function (s) {
    var d = dateObj(s).getDay();
    return { en: DAYS_EN[d], ta: DAYS_TA[d] };
  };
  /** "3:45 PM" */
  Core.formatTime = function (ts) {
    var d = new Date(ts);
    var h = d.getHours();
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + pad2(d.getMinutes()) + ' ' + ap;
  };
  /** Timestamp on date `s` using the time-of-day of `refTs` (or now). */
  Core.tsOnDate = function (s, refTs) {
    var ref = new Date(refTs === undefined ? Date.now() : refTs);
    var p = s.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2], ref.getHours(), ref.getMinutes(), ref.getSeconds(), ref.getMilliseconds());
    return d.getTime();
  };

  // ------------------------------------------------------------------ misc
  Core.uid = function (prefix) {
    var r;
    if (typeof crypto !== 'undefined' && crypto.randomUUID) r = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    else r = Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    return (prefix || 'ID') + '-' + r;
  };
  Core.shortRef = function (id) { return String(id).slice(-6).toUpperCase(); };

  Core.normName = function (s) {
    return String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();   // \p{M} keeps Tamil vowel signs (ா ு ்)
  };
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }
  Core.levenshtein = lev;

  /** Customers with the same/similar name AND same/similar place. Never merges anything. */
  Core.findSimilarCustomers = function (customers, name, place, excludeId) {
    var n = Core.normName(name), p = Core.normName(place);
    return customers.filter(function (c) {
      if (excludeId && c.id === excludeId) return false;
      var cn = Core.normName(c.name), cp = Core.normName(c.place);
      var nameClose = cn === n || (n.length >= 4 && lev(cn, n) <= 1);
      var placeClose = cp === p || (p.length >= 4 && lev(cp, p) <= 1);
      return nameClose && placeClose;
    });
  };

  /** Case-insensitive match of query against customer name / place / phone. */
  Core.customerMatches = function (c, q) {
    q = Core.normName(q);
    if (!q) return true;
    var digits = q.replace(/\s/g, '');
    return Core.normName(c.name).indexOf(q) >= 0 ||
      Core.normName(c.place).indexOf(q) >= 0 ||
      (c.phone && /^\d+$/.test(digits) && String(c.phone).replace(/\D/g, '').indexOf(digits) >= 0);
  };

  // ----------------------------------------------------------------- prices
  /**
   * Price (paise/kg) of `type` that applies on date `dateStr`.
   * history: [{type, pricePaise, date, timestamp}]
   * Latest record whose date <= dateStr; if none, the earliest record.
   */
  Core.priceAt = function (history, type, dateStr) {
    var list = history.filter(function (h) { return h.type === type; });
    if (!list.length) return null;
    list.sort(function (a, b) { return a.timestamp - b.timestamp; });
    var best = null;
    list.forEach(function (h) { if (h.date <= dateStr) best = h; });
    return (best || list[0]).pricePaise;
  };
  Core.currentPrice = function (history, type) {
    var list = history.filter(function (h) { return h.type === type; });
    if (!list.length) return null;
    list.sort(function (a, b) { return a.timestamp - b.timestamp; });
    return list[list.length - 1].pricePaise;
  };

  // ----------------------------------------------------------------- ledger
  /** Starting balance (paise) of a customer: money owed from the old paper notebook. 0 when none. */
  Core.openingOf = function (c) {
    return (c && Number.isInteger(c.openingPaise) && c.openingPaise > 0) ? c.openingPaise : 0;
  };
  /**
   * Balance correction (paise, may be below zero) made with the ✏ pen when the balance had to go
   * lower than the old-notebook amount allows. Not a sale, not money received. 0 when none.
   */
  Core.balanceFixOf = function (c) {
    return (c && Number.isInteger(c.balanceFixPaise)) ? c.balanceFixPaise : 0;
  };
  function byTs(a, b) { return (a.ts - b.ts) || (a.order - b.order) || (a.id < b.id ? -1 : 1); }

  /**
   * Build per-customer ledgers from raw records.
   * snap = {customers, sales, saleItems, payments}
   *
   * Balance = sum(active sale totals) - sum(active sale "paid now") - sum(active standalone payments)
   *   > 0 : customer owes money (OUTSTANDING)
   *   < 0 : customer paid in advance (ADVANCE), shown separately, never mixed into outstanding
   * Void records are listed but never counted.
   */
  Core.buildLedger = function (snap) {
    var itemsBySale = {};
    (snap.saleItems || []).forEach(function (it) {
      (itemsBySale[it.saleId] = itemsBySale[it.saleId] || []).push(it);
    });
    var res = { byCustomer: {}, totals: { outstanding: 0, advance: 0, owingCustomers: 0 } };

    (snap.customers || []).forEach(function (c) {
      res.byCustomer[c.id] = {
        customer: c, entries: [], totalSales: 0, totalPaid: 0, totalPayments: 0, totalPaidWithSales: 0,
        balance: 0, lastTs: 0, lastDate: null, oldestUnpaidDate: null, saleCount: 0, totalGrams: 0,
        opening: Core.openingOf(c),     // starting balance from the old notebook (kept apart from sales/payments)
        fix: Core.balanceFixOf(c)       // ✏ pen correction below the old-notebook amount (usually 0)
      };
    });

    var raw = {};
    (snap.sales || []).forEach(function (s) {
      var L = res.byCustomer[s.customerId]; if (!L) return;
      var items = (itemsBySale[s.id] || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      var total = items.reduce(function (a, it) { return a + it.totalPaise; }, 0);
      (raw[s.customerId] = raw[s.customerId] || []).push({
        kind: 'sale', id: s.id, ts: s.timestamp, order: 0, sale: s, items: items,
        total: total, paid: s.paidPaise || 0, void: s.status === 'void'
      });
    });
    (snap.payments || []).forEach(function (p) {
      var L = res.byCustomer[p.customerId]; if (!L) return;
      (raw[p.customerId] = raw[p.customerId] || []).push({
        kind: 'payment', id: p.id, ts: p.timestamp, order: 1, payment: p, amount: p.amountPaise, void: p.status === 'void'
      });
    });

    Object.keys(res.byCustomer).forEach(function (cid) {
      var L = res.byCustomer[cid];
      var list = (raw[cid] || []).sort(byTs);
      var running = L.opening + L.fix, cumSales = 0, cumPaid = 0;
      var activeSales = [];
      list.forEach(function (e) {
        if (!e.void) {
          if (e.kind === 'sale') {
            running += e.total - e.paid;
            L.totalSales += e.total; L.totalPaid += e.paid; L.totalPaidWithSales += e.paid;
            L.saleCount++;
            e.items.forEach(function (it) { L.totalGrams += it.weightGrams; });
            activeSales.push(e);
          } else {
            running -= e.amount;
            L.totalPaid += e.amount; L.totalPayments += e.amount;
          }
          if (e.ts > L.lastTs) { L.lastTs = e.ts; L.lastDate = e.kind === 'sale' ? e.sale.date : e.payment.date; }
        }
        e.balanceAfter = running;
        L.entries.push(e);
      });
      L.balance = running;
      // Oldest unpaid sale (FIFO): pay oldest sales first with all money received.
      if (L.balance > 0) {
        var paid = L.totalPaid - L.fix, cum = L.opening;
        if (L.opening > paid) L.oldestUnpaidDate = Core.localDate(L.customer.createdAt || 0);   // the old notebook amount is the oldest debt
        else for (var i = 0; i < activeSales.length; i++) {
          cum += activeSales[i].total;
          if (cum > paid) { L.oldestUnpaidDate = activeSales[i].sale.date; break; }
        }
      }
      if (L.balance > 0) { res.totals.outstanding += L.balance; res.totals.owingCustomers++; }
      else if (L.balance < 0) res.totals.advance += -L.balance;
    });
    return res;
  };

  // ---------------------------------------------------------------- summary
  /**
   * Summary for an inclusive date range [from, to] (YYYY-MM-DD).
   * "Sales" use sale.date. "Payments" use sale.paid (sale date) + standalone payment.date.
   * Sales revenue and money collected are kept strictly separate.
   */
  Core.summarize = function (snap, from, to, customerId) {
    var custById = {};
    (snap.customers || []).forEach(function (c) { custById[c.id] = c; });
    var itemsBySale = {};
    (snap.saleItems || []).forEach(function (it) { (itemsBySale[it.saleId] = itemsBySale[it.saleId] || []).push(it); });

    var S = {
      from: from, to: to,
      redGrams: 0, whiteGrams: 0, totalGrams: 0,
      salesTotal: 0,            // value of goods sold in range
      paidWithSale: 0,          // all money handed over at the time of those sales
      paidForSales: 0,          // part of it that settles those same sales
      extraWithSales: 0,        // part of it that was more than the sale (old balance)
      pendingFromSales: 0,      // part of those sales NOT paid yet
      standalonePayments: 0,    // separate payment entries
      olderPayments: 0,         // money received against older balances
      collected: 0,             // actual money received in range
      byMethod: { cash: 0, upi: 0, other: 0 },
      saleCount: 0, paymentCount: 0,
      sales: [], payments: []
    };

    (snap.sales || []).forEach(function (s) {
      if (s.status === 'void' || s.date < from || s.date > to) return;
      if (customerId && s.customerId !== customerId) return;
      var items = (itemsBySale[s.id] || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      var total = items.reduce(function (a, it) { return a + it.totalPaise; }, 0);
      items.forEach(function (it) {
        if (it.type === 'red') S.redGrams += it.weightGrams; else S.whiteGrams += it.weightGrams;
      });
      S.salesTotal += total;
      var sp = s.paidPaise || 0;
      S.paidWithSale += sp;
      S.paidForSales += Math.min(sp, total);
      if (total > sp) S.pendingFromSales += total - sp;
      else S.extraWithSales += sp - total;     // customer paid more than this sale (old balance)
      var m = s.paidMethod || 'cash';
      if (s.paidPaise) S.byMethod[m] = (S.byMethod[m] || 0) + s.paidPaise;
      S.saleCount++;
      S.sales.push({ sale: s, items: items, total: total, customer: custById[s.customerId] });
    });
    (snap.payments || []).forEach(function (p) {
      if (p.status === 'void' || p.date < from || p.date > to) return;
      if (customerId && p.customerId !== customerId) return;
      S.standalonePayments += p.amountPaise;
      var m = p.method || 'cash';
      S.byMethod[m] = (S.byMethod[m] || 0) + p.amountPaise;
      S.paymentCount++;
      S.payments.push({ payment: p, customer: custById[p.customerId] });
    });
    S.totalGrams = S.redGrams + S.whiteGrams;
    // Payments received against OLDER balances = separate payment entries + any extra paid at a sale.
    S.olderPayments = S.standalonePayments + S.extraWithSales;
    // Actual money received in the range (never mixed with sales revenue).
    S.collected = S.paidWithSale + S.standalonePayments;
    // invariant: salesTotal = paidForSales + pendingFromSales ; collected = paidForSales + olderPayments
    S.sales.sort(function (a, b) { return a.sale.timestamp - b.sale.timestamp; });
    S.payments.sort(function (a, b) { return a.payment.timestamp - b.payment.timestamp; });
    return S;
  };

  // ----------------------------------------------------------- record makers
  /**
   * Validate sale input lines. lines: [{type, weightGrams, pricePaise}]
   * returns {ok, errors:[{en,ta}]}
   */
  Core.validateSaleLines = function (lines) {
    var errors = [];
    if (!lines || !lines.length) errors.push({ en: 'Please add guava', ta: 'கொய்யா வகையைச் சேர்க்கவும்' });
    (lines || []).forEach(function (l, i) {
      if (l.type !== 'red' && l.type !== 'white') errors.push({ en: 'Invalid guava type', ta: 'தவறான கொய்யா வகை' });
      if (!(Number.isInteger(l.weightGrams) && l.weightGrams > 0)) errors.push({ en: 'Please enter weight (item ' + (i + 1) + ')', ta: 'சரியான எடையை உள்ளிடவும் (' + (i + 1) + ')' });
      if (!(Number.isInteger(l.pricePaise) && l.pricePaise > 0)) errors.push({ en: 'Invalid price (item ' + (i + 1) + ')', ta: 'தவறான விலை (' + (i + 1) + ')' });
    });
    return { ok: errors.length === 0, errors: errors };
  };

  /** Build sale + saleItems records. */
  Core.makeSaleRecords = function (o) {
    var now = o.now || Date.now();
    var saleId = o.saleId || Core.uid('S');
    var date = o.date || Core.localDate(now);
    var ts = o.timestamp || (date === Core.localDate(now) ? now : Core.tsOnDate(date, now));
    var items = o.lines.map(function (l, i) {
      return {
        id: l.id || Core.uid('I'), saleId: saleId, customerId: o.customerId, order: i,
        type: l.type, weightGrams: l.weightGrams, pricePaise: l.pricePaise,
        totalPaise: Core.itemTotal(l.weightGrams, l.pricePaise)
      };
    });
    var total = items.reduce(function (a, it) { return a + it.totalPaise; }, 0);
    var sale = {
      id: saleId, customerId: o.customerId, date: date, timestamp: ts,
      totalPaise: total, paidPaise: o.paidPaise || 0, paidMethod: o.paidMethod || 'cash',
      notes: o.notes || '', status: 'active', createdAt: now, updatedAt: now, editCount: 0
    };
    if (o.demo) sale.demo = true;
    if (o.demo) items.forEach(function (it) { it.demo = true; });
    return { sale: sale, items: items };
  };

  Core.makePaymentRecord = function (o) {
    var now = o.now || Date.now();
    var date = o.date || Core.localDate(now);
    var p = {
      id: o.id || Core.uid('P'), customerId: o.customerId, date: date,
      timestamp: o.timestamp || (date === Core.localDate(now) ? now : Core.tsOnDate(date, now)),
      amountPaise: o.amountPaise, method: o.method || 'cash', notes: o.notes || '',
      status: 'active', createdAt: now, updatedAt: now, editCount: 0
    };
    if (o.demo) p.demo = true;
    return p;
  };

  // ------------------------------------------------------- backup validation
  var STORES = ['customers', 'sales', 'saleItems', 'payments', 'priceHistory', 'settings', 'auditLogs'];
  Core.BACKUP_STORES = STORES;

  /**
   * Strictly validate a parsed backup object.
   * returns {ok, errors:[string], counts:{store:n}}
   */
  Core.validateBackup = function (b) {
    var errors = [];
    function err(m) { if (errors.length < 30) errors.push(m); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { ok: false, errors: ['Not a valid backup file / இது சரியான காப்பு கோப்பு அல்ல'], counts: {} };
    if (b.app !== 'GuavaFarmBook') err('Not a Guava Farm backup / இது கொய்யா தோட்ட காப்பு கோப்பு அல்ல');
    if (!Number.isInteger(b.version) || b.version < 1 || b.version > 1) err('Unsupported backup version / ஆதரிக்கப்படாத பதிப்பு');
    if (!b.stores || typeof b.stores !== 'object') { err('Missing data / தரவு இல்லை'); return { ok: false, errors: errors, counts: {} }; }

    var S = {}, counts = {};
    STORES.forEach(function (n) {
      var v = b.stores[n];
      if (n === 'auditLogs' && v === undefined) v = [];
      if (!Array.isArray(v)) { err('Missing or invalid table: ' + n); v = []; }
      S[n] = v; counts[n] = v.length;
    });

    function isInt(n) { return Number.isInteger(n); }
    function isStr(s) { return typeof s === 'string' && s.length > 0; }
    var seen;
    function checkIds(name) {
      seen = {};
      S[name].forEach(function (r, i) {
        if (!r || typeof r !== 'object' || !isStr(r.id)) { err(name + ' #' + (i + 1) + ': bad id'); return; }
        if (seen[r.id]) err(name + ': duplicate id ' + r.id);
        seen[r.id] = true;
      });
      return seen;
    }

    var custIds = checkIds('customers');
    S.customers.forEach(function (c) {
      if (!c || !isStr(c.name) || !isStr(c.place)) err('Customer ' + (c && c.id) + ': name/place missing');
      else if (c.openingPaise !== undefined && !(Number.isInteger(c.openingPaise) && c.openingPaise >= 0)) err('Customer ' + c.id + ': bad starting balance');
      else if (c.balanceFixPaise !== undefined && !Number.isInteger(c.balanceFixPaise)) err('Customer ' + c.id + ': bad balance correction');
    });
    var saleIds = checkIds('sales');
    var saleTotals = {};
    S.saleItems.forEach(function (it) {
      if (!it || !isStr(it.id) || !isStr(it.saleId)) { err('saleItem: bad id'); return; }
      if (it.type !== 'red' && it.type !== 'white') err('Item ' + it.id + ': bad type');
      if (!isInt(it.weightGrams) || it.weightGrams <= 0) err('Item ' + it.id + ': bad weight');
      if (!isInt(it.pricePaise) || it.pricePaise <= 0) err('Item ' + it.id + ': bad price');
      if (!isInt(it.totalPaise) || it.totalPaise !== Core.itemTotal(it.weightGrams, it.pricePaise)) err('Item ' + it.id + ': total does not match weight x price');
      if (!saleIds[it.saleId]) err('Item ' + it.id + ': sale not found');
      saleTotals[it.saleId] = (saleTotals[it.saleId] || 0) + (isInt(it.totalPaise) ? it.totalPaise : 0);
    });
    checkIds('saleItems');
    S.sales.forEach(function (s) {
      if (!s || !isStr(s.id)) return;
      if (!custIds[s.customerId]) err('Sale ' + s.id + ': customer not found');
      if (!Core.isDateStr(s.date)) err('Sale ' + s.id + ': bad date');
      if (!isInt(s.timestamp)) err('Sale ' + s.id + ': bad time');
      if (!isInt(s.paidPaise) || s.paidPaise < 0) err('Sale ' + s.id + ': bad paid amount');
      if (s.status !== 'active' && s.status !== 'void') err('Sale ' + s.id + ': bad status');
      if (!isInt(s.totalPaise) || s.totalPaise !== (saleTotals[s.id] || 0)) err('Sale ' + s.id + ': total does not match items');
    });
    checkIds('payments');
    S.payments.forEach(function (p) {
      if (!p || !isStr(p.id)) return;
      if (!custIds[p.customerId]) err('Payment ' + p.id + ': customer not found');
      if (!Core.isDateStr(p.date)) err('Payment ' + p.id + ': bad date');
      if (!isInt(p.timestamp)) err('Payment ' + p.id + ': bad time');
      if (!isInt(p.amountPaise) || p.amountPaise <= 0) err('Payment ' + p.id + ': bad amount');
      if (p.status !== 'active' && p.status !== 'void') err('Payment ' + p.id + ': bad status');
    });
    checkIds('priceHistory');
    S.priceHistory.forEach(function (h) {
      if (!h || !isStr(h.id)) return;
      if (h.type !== 'red' && h.type !== 'white') err('Price ' + h.id + ': bad type');
      if (!isInt(h.pricePaise) || h.pricePaise <= 0) err('Price ' + h.id + ': bad price');
      if (!Core.isDateStr(h.date) || !isInt(h.timestamp)) err('Price ' + h.id + ': bad date');
    });
    S.settings.forEach(function (s) { if (!s || !isStr(s.key)) err('Setting: bad key'); });
    S.auditLogs.forEach(function (a) { if (!a || !isStr(a.id)) err('Audit log: bad id'); });
    return { ok: errors.length === 0, errors: errors, counts: counts };
  };

  // --------------------------------------------------------------------- csv
  Core.csvCell = function (v) {
    var s = v === null || v === undefined ? '' : String(v);
    // neutralise spreadsheet formula injection
    if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  Core.toCsv = function (rows) {
    return rows.map(function (r) { return r.map(Core.csvCell).join(','); }).join('\r\n');
  };
  /** paise -> "1150.00" for CSV (plain number, no symbol). */
  Core.csvMoney = function (paise) {
    var neg = paise < 0, a = Math.abs(paise);
    return (neg ? '-' : '') + Math.floor(a / 100) + '.' + (a % 100 < 10 ? '0' : '') + (a % 100);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else { root.GFB = root.GFB || {}; root.GFB.Core = Core; }
})(typeof window !== 'undefined' ? window : globalThis);
