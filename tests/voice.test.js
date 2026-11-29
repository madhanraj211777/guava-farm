/* Tests for the voice assistant's decisions (AI replies are simulated). Run: node --test tests/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');
const V = require('../js/voice-core.js');

const TODAY = '2026-11-10';
function ctxWith(customers, extra) {
  const snap = { customers, sales: [], saleItems: [], payments: [], priceHistory: [
    { id: 'p1', type: 'red', pricePaise: 3500, date: '2026-11-01', timestamp: 1 },
    { id: 'p2', type: 'white', pricePaise: 4500, date: '2026-11-01', timestamp: 2 },
    { id: 'p3', type: 'red', pricePaise: 4000, date: '2026-11-10', timestamp: 3 }   // red changed today: 35 -> 40
  ] };
  Object.assign(snap, extra || {});
  return { today: TODAY, customers, priceHistory: snap.priceHistory, ledger: Core.buildLedger(snap) };
}
const A = { id: 'C-a', name: 'Annamalai', place: 'Cuddalore', openingPaise: 50000 };
const K1 = { id: 'C-k1', name: 'Kumar', place: 'Villupuram' };
const K2 = { id: 'C-k2', name: 'Kumar', place: 'Gingee' };

test('yes / no is understood on the phone without the AI', () => {
  for (const y of ['சரி', 'சரிங்க', 'ஆமா', 'ஆமாம் சரி', 'ok', 'சரியா இருக்கு', 'போடுங்க']) assert.equal(V.classifyReply(y), 'yes', y);
  for (const n of ['இல்ல', 'இல்லை', 'வேண்டாம்', 'தப்பு', 'இல்லங்க']) assert.equal(V.classifyReply(n), 'no', n);
  for (const o of ['இல்ல வெள்ளை 25', 'சரி ஆனா 30 கிலோ', 'குமார்', '']) assert.equal(V.classifyReply(o), 'other', o);
  assert.equal(V.classifyReply('நிறுத்து'), 'stop');
});

test('full conversation: customer + red + white, the date is ASKED, correction, money, save', () => {
  const ctx = ctxWith([A, K1, K2]);
  let s = V.newSlots();
  // "அண்ணாமலை 30 கிலோ சிவப்பு காய் எடுத்தாங்க, அப்புறம் வெள்ளைக்காய் 20 கிலோ"  (no day said)
  let r = V.merge(s, { intent: 'sale', customer_id: 'C-a', red_kg: 30, white_kg: 20 }, ctx);
  s = r.slots;
  let step = V.next(s, ctx, r.notes);
  assert.equal(step.stage, 'date', 'must ask the date because he did not say it');
  assert.match(step.say.ta, /எந்த நாளுக்கு/);
  // "நேத்து"
  r = V.merge(s, { intent: 'sale', date: '2026-11-09' }, ctx); s = r.slots;
  step = V.next(s, ctx, r.notes);
  assert.equal(step.stage, 'confirmItems');
  // yesterday's red rate was 35 (today's 40 must NOT be used)
  const c = V.calc(s, ctx);
  assert.deepEqual(c.lines.map((l) => [l.type, l.pricePaise, l.totalPaise]), [['red', 3500, 105000], ['white', 4500, 90000]]);
  assert.match(step.say.ta, /நேத்து/); assert.match(step.say.ta, /1050 ரூபாய்/); assert.match(step.say.ta, /மொத்தம் 1950/);
  // "இல்ல, வெள்ளை 25" -> a correction, now understood on the phone (no AI)
  let fix = V.localTurn(s, 'confirmItems', 'இல்ல, வெள்ளை 25', ctx);
  assert.ok(fix && fix.local); s = fix.slots;
  assert.equal(s.red, 30, 'red must stay'); assert.equal(s.white, 25);
  step = fix.step;
  assert.equal(step.stage, 'confirmItems'); assert.match(step.say.ta, /மொத்தம் 2175/);
  // "சரி" (local)
  let lt = V.localTurn(s, 'confirmItems', 'சரி', ctx); s = lt.slots;
  assert.equal(lt.step.stage, 'money');
  // "ஆயிரம் கொடுத்தாங்க"
  r = V.merge(s, { intent: 'sale', money_received: 1000 }, ctx); s = r.slots;
  step = V.next(s, ctx, r.notes);
  assert.equal(step.stage, 'confirmSave');
  // old balance 500 (starting balance) + 2175 - 1000 = 1675
  assert.equal(step.calc.prev, 50000); assert.equal(step.calc.remain, 167500);
  assert.match(step.say.ta, /பழைய பாக்கி 500/); assert.match(step.say.ta, /மீதி பாக்கி 1675/);
  // "சரி" -> save, and the saved entry matches the buttons' format
  lt = V.localTurn(s, 'confirmSave', 'சரி', ctx);
  assert.equal(lt.save, true);
  const e = V.toEntry(s, ctx);
  assert.equal(e.customerId, 'C-a'); assert.equal(e.date, '2026-11-09'); assert.equal(e.receivedPaise, 100000);
  assert.deepEqual(e.lines, [{ type: 'red', weightGrams: 30000, pricePaise: 3500 }, { type: 'white', weightGrams: 25000, pricePaise: 4500 }]);
  // the shared save path produces exactly these records
  const recs = Core.makeSaleRecords({ customerId: e.customerId, date: e.date, lines: e.lines, paidPaise: e.receivedPaise });
  assert.equal(recs.sale.totalPaise, 217500);
});

test('everything said at once goes straight to one final check', () => {
  const ctx = ctxWith([A]);
  const r = V.merge(V.newSlots(), { intent: 'sale', customer_id: 'C-a', date: TODAY, red_kg: 10, money_received: 400 }, ctx);
  const step = V.next(r.slots, ctx, r.notes);
  assert.equal(step.stage, 'confirmSave');
  assert.equal(step.calc.total, 40000);                       // today's red rate 40
  assert.equal(step.calc.remain, 50000 + 40000 - 40000);
  assert.match(step.say.ta, /இன்னிக்கு/);
});

test('"nothing paid" at the money question is local and gives 0', () => {
  const ctx = ctxWith([A]);
  let s = Object.assign(V.newSlots('C-a'), { date: TODAY, red: 5, itemsConfirmed: true, intent: 'sale' });
  assert.equal(V.next(s, ctx).stage, 'money');
  const lt = V.localTurn(s, 'money', 'இல்லை', ctx);
  assert.equal(lt.slots.received, 0);
  assert.equal(lt.step.stage, 'confirmSave');
});

test('two customers with the same name: asks which one', () => {
  const ctx = ctxWith([K1, K2]);
  const r = V.merge(V.newSlots(), { intent: 'sale', customer_candidates: ['C-k1', 'C-k2'], red_kg: 5 }, ctx);
  const step = V.next(r.slots, ctx, r.notes);
  assert.equal(step.stage, 'customer'); assert.equal(step.buttons, 'candidates');
  assert.deepEqual(step.candidates, ['C-k1', 'C-k2']);
  assert.match(step.say.ta, /Villupuram/); assert.match(step.say.ta, /Gingee/);
});

test('unknown name, future date, impossible kg and invented ids are rejected', () => {
  const ctx = ctxWith([A]);
  let r = V.merge(V.newSlots(), { intent: 'sale', customer_heard: 'ராஜா', red_kg: 5 }, ctx);
  assert.match(V.next(r.slots, ctx, r.notes).say.ta, /ராஜா/);
  r = V.merge(V.newSlots(), { intent: 'sale', customer_id: 'C-does-not-exist' }, ctx);
  assert.equal(r.slots.customerId, null);
  r = V.merge(V.newSlots('C-a'), { intent: 'sale', date: '2026-11-11', red_kg: 5 }, ctx);
  assert.equal(r.slots.date, null); assert.equal(V.next(r.slots, ctx, r.notes).stage, 'date');
  r = V.merge(Object.assign(V.newSlots('C-a'), { date: TODAY }), { intent: 'sale', red_kg: 30000 }, ctx);
  assert.equal(r.slots.red, null); assert.match(V.next(r.slots, ctx, r.notes).say.ta, /அதிகம்/);
  r = V.merge(V.newSlots('C-a'), { intent: 'sale', red_kg: -3, money_received: -50 }, ctx);
  assert.equal(r.slots.red, null); assert.equal(r.slots.received, null);
});

test('changing the customer in the middle is asked, never silent', () => {
  const ctx = ctxWith([A, K1]);
  let s = Object.assign(V.newSlots('C-a'), { date: TODAY, red: 5, intent: 'sale' });
  const r = V.merge(s, { intent: 'sale', customer_id: 'C-k1' }, ctx);
  assert.equal(r.slots.customerId, 'C-a');
  const step = V.next(r.slots, ctx, r.notes);
  assert.equal(step.stage, 'switchCustomer');
  const lt = V.localTurn(r.slots, 'switchCustomer', 'ஆமா', ctx, { switchTo: 'C-k1' });
  assert.equal(lt.slots.customerId, 'C-k1');
});

test('money only, and balance question', () => {
  const ctx = ctxWith([A]);
  let r = V.merge(V.newSlots(), { intent: 'payment', customer_id: 'C-a', date: TODAY, money_received: 300 }, ctx);
  let step = V.next(r.slots, ctx, r.notes);
  assert.equal(step.stage, 'confirmSave'); assert.equal(step.calc.remain, 20000);
  assert.deepEqual(V.toEntry(r.slots, ctx).lines, []);
  r = V.merge(V.newSlots(), { intent: 'balance', customer_id: 'C-a' }, ctx);
  step = V.next(r.slots, ctx, r.notes);
  assert.equal(step.done, true); assert.match(step.say.ta, /பாக்கி 500 ரூபாய்/);
});

test('Tamil date speech', () => {
  assert.equal(V.dateSpeech(TODAY, TODAY), 'இன்னிக்கு');
  assert.equal(V.dateSpeech('2026-11-09', TODAY), 'நேத்து');
  assert.equal(V.dateSpeech('2026-11-08', TODAY), 'முந்தாநேத்து');
  assert.equal(V.dateSpeech('2026-11-02', TODAY), '2 நவம்பர், திங்கட்கிழமை');
  assert.equal(V.dateSpeech('2026-11-07', TODAY), '7 நவம்பர், சனிக்கிழமை');
  const p = V.buildPrompt(ctxWith([A]), V.newSlots(), 'start', 'அண்ணாமலை "30" கிலோ');
  assert.match(p, /C-a \| Annamalai \| Cuddalore/); assert.match(p, /2026-11-09 Monday/);
});

test('questions about a customer are answered from the saved records', () => {
  const custs = [A];
  const sale = Core.makeSaleRecords({ customerId: 'C-a', date: '2026-11-09', lines: [{ type: 'red', weightGrams: 30000, pricePaise: 3500 }], paidPaise: 50000 });
  const extra = { sales: [sale.sale], saleItems: sale.items, payments: [] };
  const ctx = Object.assign(ctxWith(custs, extra), extra);
  // balance: 500 opening + 1050 - 500 = 1050
  let step = V.next(V.merge(V.newSlots(), { intent: 'info', info_type: 'balance', customer_id: 'C-a' }, ctx).slots, ctx);
  assert.match(step.say.ta, /அண்ணாமலை|Annamalai/); assert.match(step.say.ta, /பாக்கி 1050 ரூபாய்/);
  step = V.next(V.merge(V.newSlots(), { intent: 'info', info_type: 'last_entry', customer_id: 'C-a' }, ctx).slots, ctx);
  assert.match(step.say.ta, /கடைசியா நேத்து/); assert.match(step.say.ta, /சிவப்பு 30 கிலோ, 1050 ரூபாய்/); assert.match(step.say.ta, /500 ரூபாய் கொடுத்தாங்க/);
  step = V.next(V.merge(V.newSlots(), { intent: 'info', info_type: 'day_entries', customer_id: 'C-a', date: '2026-11-10' }, ctx).slots, ctx);
  assert.match(step.say.ta, /இன்னிக்கு எதுவும் எழுதலை/);
  // day summary needs no customer
  step = V.next(V.merge(V.newSlots(), { intent: 'info', info_type: 'day_summary', date: '2026-11-09' }, ctx).slots, ctx);
  assert.match(step.say.ta, /சிவப்பு 30 கிலோ/); assert.match(step.say.ta, /விற்பனை 1050/); assert.match(step.say.ta, /வந்த பணம் 500/);
  // a question with no name asks for the name
  step = V.next(V.merge(V.newSlots(), { intent: 'info', info_type: 'balance' }, ctx).slots, ctx);
  assert.equal(step.stage, 'customer');
});

test('step by step, like a person, with NO AI at all: day, red, white, money, save', () => {
  const ctx = ctxWith([A]);
  let s = V.newSlots('C-a');
  let step = V.next(s, ctx);
  assert.equal(step.stage, 'date');
  const say = (stage, text) => { const r = V.localTurn(s, stage, text, ctx); assert.ok(r, 'must be understood on the phone: ' + text); s = r.slots; return r; };
  let r = say('date', 'நேத்து');                    assert.equal(s.date, '2026-11-09'); assert.equal(r.step.stage, 'red');
  assert.match(r.step.say.ta, /சிவப்பு கொய்யா எத்தனை கிலோ/);
  r = say('red', '30 கிலோ');                        assert.equal(s.red, 30); assert.equal(r.step.stage, 'white');
  assert.match(r.step.say.ta, /வெள்ளை கொய்யா எத்தனை கிலோ/);
  r = say('white', 'இல்லை');                        assert.equal(s.white, null); assert.equal(r.step.stage, 'confirmItems');
  assert.match(r.step.say.ta, /சிவப்பு கொய்யா 30 கிலோ, 1050 ரூபாய்/);
  r = say('confirmItems', 'சரி');                   assert.equal(r.step.stage, 'money');
  r = say('money', 'ஆயிரம்');                       assert.equal(s.received, 1000); assert.equal(r.step.stage, 'confirmSave');
  assert.match(r.step.say.ta, /மீதி பாக்கி 550 ரூபாய்/);          // 500 + 1050 - 1000
  r = V.localTurn(s, 'confirmSave', 'சரி', ctx);      assert.equal(r.save, true);
});

test('Tamil number words, red-only answers and "nothing bought"', () => {
  const ctx = ctxWith([A]);
  assert.deepEqual(V.numbers('முப்பது கிலோ'), [30]);
  assert.deepEqual(V.numbers('10.5 கிலோ'), [10.5]);
  assert.deepEqual(V.numbers('ஐநூறு ரூபாய்'), [500]);
  assert.deepEqual(V.localExtract('red', 'முப்பத்தஞ்சு', ctx), { intent: 'sale', red_kg: 35 });
  let s = Object.assign(V.newSlots('C-a'), { date: TODAY });
  let r = V.localTurn(s, 'red', 'வாங்கல', ctx); s = r.slots; assert.equal(r.step.stage, 'white');
  r = V.localTurn(s, 'white', 'இல்லை', ctx); s = r.slots;
  assert.equal(r.step.stage, 'money'); assert.match(r.step.say.ta, /பணம் மட்டும்/);
  r = V.localTurn(s, 'money', 'இல்லை', ctx);
  assert.equal(r.step.done, true); assert.match(r.step.say.ta, /எதுவும் சேமிக்கலை/);
});

test('a new customer is added by voice: name, "new?", village, "add?"', () => {
  const ctx = ctxWith([A]);
  let r = V.merge(V.newSlots(), { intent: 'sale', customer_heard: 'முருகன்' }, ctx);
  let s = r.slots, step = V.next(s, ctx, r.notes);
  assert.equal(step.stage, 'newConfirm'); assert.match(step.say.ta, /புது ஆளா/);
  let t = V.localTurn(s, 'newConfirm', 'ஆமா', ctx); s = t.slots;
  assert.equal(t.step.stage, 'newPlace'); assert.match(t.step.say.ta, /எந்த ஊர்/);
  t = V.localTurn(s, 'newPlace', 'கடலூர்', ctx); s = t.slots;
  assert.equal(t.step.stage, 'newSave'); assert.match(t.step.say.ta, /முருகன், ஊர் கடலூர்/);
  t = V.localTurn(s, 'newSave', 'சரி', ctx);
  assert.deepEqual(t.createCustomer, { name: 'முருகன்', place: 'கடலூர்' });
  // after the app saved him (new id), the sale continues with the date question
  const ctx2 = ctxWith([A, { id: 'C-m', name: 'முருகன்', place: 'கடலூர்' }]);
  const after = V.afterNewCustomer(s, 'C-m', ctx2);
  assert.equal(after.slots.customerId, 'C-m'); assert.equal(after.step.stage, 'date');
  // saying "no" to "new person?" asks the name again
  t = V.localTurn(r.slots, 'newConfirm', 'இல்லை', ctx); assert.equal(t.step.stage, 'customer'); assert.equal(t.slots.newName, null);
  // a Tamil-letter name is then found on the phone without the AI
  assert.deepEqual(V.localExtract('customer', 'முருகன் இன்னிக்கு', ctx2), { intent: 'sale', customer_id: 'C-m' });
});

test('words given to Groq Whisper: guava words + customer names and villages, kept short', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: 'C' + i, name: 'பெயர்' + i, place: 'ஊர்' + (i % 5) }));
  const ctx = { customers: [{ id: 'a', name: 'முருகன்', place: 'கடலூர்' }, { id: 'b', name: 'Kumar', place: 'கடலூர்' }].concat(many) };
  const h = V.hintWords(ctx);
  assert.match(h, /சிவப்பு கொய்யா/); assert.match(h, /வெள்ளை கொய்யா/); assert.match(h, /நேத்து/);
  assert.match(h, /முருகன்/); assert.match(h, /Kumar/);
  assert.equal(h.split('கடலூர்').length - 1, 1, 'each word only once');
  assert.ok(h.length < 620, 'short enough for Whisper');
});

test('first sentence with only a known name (and day) is understood on the phone', () => {
  const ctx = ctxWith([A, { id: 'C-m', name: 'முருகன்', place: 'கடலூர்' }]);
  let r = V.localTurn(V.newSlots(), 'start', 'முருகன்', ctx);
  assert.ok(r); assert.equal(r.slots.customerId, 'C-m'); assert.equal(r.step.stage, 'date');
  r = V.localTurn(V.newSlots(), 'start', 'முருகன் நேத்து', ctx);
  assert.equal(r.slots.date, '2026-11-09'); assert.equal(r.step.stage, 'red');
  assert.equal(V.localTurn(V.newSlots(), 'start', 'முருகன் சிவப்பு 30', ctx), null, 'a full sentence goes to the AI');
});

test('numbers the way he speaks: Tamil, joined Tamil, spoken English, digits', () => {
  const cases = { 'முப்பத்தஞ்சு': 35, 'இருபத்திரெண்டு கிலோ': 22, 'ரெண்டாயிரத்து ஐநூறு': 2500, 'ஆயிரத்து இருநூத்தி அம்பது': 1250,
    'twenty five': 25, 'two thousand five hundred': 2500, 'ட்வென்டி கிலோ': 20, 'ஐநூறு ரூபாய்': 500, '10.5 கிலோ': 10.5, '1,500': 1500,
    'பத்து அரை': 10.5, 'நூத்தி இருபது': 120, 'ரெண்டு ஆயிரம்': 2000, '2 ஆயிரம்': 2000, 'ஒரு இருபது கிலோ': 20, 'ஒரு ஆயிரம்': 1000, 'பதினஞ்சு': 15 };
  for (const [t, v] of Object.entries(cases)) assert.deepEqual(V.numbers(t), [v], t);
  assert.deepEqual(V.numbers('ஒரு 20 கிலோ'), [1, 20], 'a digit after a word starts a new number');
  assert.deepEqual(V.numbers('குமார் கடலூர்'), []);
});

test('dates the way he says them (today = 29 Nov 2026)', () => {
  const T = '2026-11-29';
  const cases = { 'நவம்பர் 24': '2026-11-24', '24 நவம்பர்': '2026-11-24', 'august 31': '2026-08-31', 'ஆகஸ்ட் 31': '2026-08-31',
    '24ம் தேதி': '2026-11-24', 'நேத்து': '2026-11-28', 'முந்தாநேத்து': '2026-11-27', 'இன்னிக்கு': T, 'வெள்ளிக்கிழமை': '2026-11-27',
    '3 நாள் முன்னாடி': '2026-11-26', 'டிசம்பர் 5': '2025-12-05', 'november இருபத்தி நாலு': '2026-11-24', 'நவம்பர் 30': '2025-11-30' };
  for (const [t, d] of Object.entries(cases)) assert.equal(V.parseDate(t, T), d, t);
  assert.equal(V.parseDate('பிப்ரவரி 31', T), null);
  assert.equal(V.parseDate('குமார்', T), null);
});

test('red and white kg in one sentence, and customer search', () => {
  assert.deepEqual(V.parseKg('சிவப்பு 20 வெள்ளை 10'), { plain: [], red: 20, white: 10 });
  assert.deepEqual(V.parseKg('20 கிலோ சிவப்பு'), { plain: [], red: 20 });
  assert.deepEqual(V.parseKg('வெள்ளை இல்லை சிவப்பு 15'), { plain: [], red: 15, white: 0 });
  assert.deepEqual(V.parseKg('முப்பது'), { plain: [30] });
  const cs = [{ id: 'a', name: 'முருகன்', place: 'கடலூர்' }, { id: 'b', name: 'முருகன்', place: 'நெல்லிக்குப்பம்' }, { id: 'c', name: 'ராமு', place: 'கடலூர்' }];
  assert.deepEqual(V.searchCustomers('முருகன்', cs).exact, ['a', 'b']);
  assert.deepEqual(V.searchCustomers('நெல்லிக்குப்பம் முருகன்', cs).exact, ['b'], 'the village picks one');
  assert.deepEqual(V.searchCustomers('ராம்', cs).close, ['c']);
  assert.deepEqual(V.searchCustomers('ராமு', cs).exact, ['c']);
  assert.equal(V.matchField('வெள்ளை கிலோ தப்பு'), 'white'); assert.equal(V.matchField('காசு'), 'money');
  assert.equal(V.classifyReply('எஸ்'), 'yes'); assert.equal(V.classifyReply('நோ'), 'no');
});
