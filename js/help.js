/* GUAVA FARM - help.js
 * "எப்படி பயன்படுத்துவது?" - how to use the app, for someone who cannot read much:
 *  - short animated guides (a little phone on the screen, a finger shows where to tap,
 *    a bubble shows what to say, and the app reads each step aloud in Tamil),
 *  - questions & answers.
 * The same topics are used by the chat helper (chat.js) to answer "how do I ...?".
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi;

  // A scene = a pretend phone screen: rows of buttons, which one the finger taps, and what he says.
  // row: [icon, tamil, english, colour]   colour: sale | pay | fix | ask | new | cust | yes | no | plain | input | date
  var HOME_ROWS = [['➕', 'புதிய ஆள்', 'NEW PERSON', 'new'], ['🛒', 'கொய்யா கொடுத்தேன்', 'GUAVA SOLD', 'sale'], ['💰', 'பணம் வாங்கினேன்', 'MONEY RECEIVED', 'pay'],
    ['✏', 'தவறு திருத்து', 'CORRECT A MISTAKE', 'fix'], ['💬', 'உதவி & கேள்வி', 'HELP & ASK', 'ask'], ['👥', 'கணக்கு பார்', 'ACCOUNTS', 'cust']];
  function home(tap) { return { title: 'முகப்பு', rows: HOME_ROWS, tap: tap }; }
  var YESNO = [['✖', 'இல்லை', 'NO', 'no'], ['✔', 'ஆமா', 'YES', 'yes']];
  var NAMES = [['👤', 'ராணி · கண்டரக்கோட்டை   ₹2,060', 'Rani', 'plain'], ['👤', 'முருகன் · கடலூர்   ₹500', 'Murugan', 'plain'], ['👤', 'கவி · சேலம்   ₹220', 'Kavi', 'plain']];
  var DAYS = [['☀', 'இன்று', 'TODAY', 'date'], ['🌙', 'நேற்று', 'YESTERDAY', 'date'], ['📅', 'வேற நாள் ◀ ▶', 'OTHER DAY', 'date']];

  var TOPICS = [
    { id: 'new', icon: '➕', ta: 'புதிய ஆள் சேர்ப்பது', en: 'Add a new person', go: 'do/new',
      words: ['புது ஆள்', 'புதிய ஆள்', 'புது ஆளு', 'சேர்க்க', 'சேர்ப்ப', 'new person', 'new customer', 'add person', 'add customer', 'நியூ', 'கஸ்டமர்', 'contact'],
      steps: [
        { ta: 'முகப்பில் "புதிய ஆள்" பட்டனை தொடுங்க.', en: 'On home, tap NEW PERSON.', scene: home(0) },
        { ta: 'பேரை சொல்லுங்க, இல்லைன்னா எழுதுங்க. உதாரணமா "ராணி".', en: 'Say or type the name, e.g. "Rani".', scene: { title: 'புதிய ஆள்', q: 'புது ஆள் பேரு என்ன?', rows: [['⌨', 'ராணி', 'type here', 'input']], say: 'ராணி', tap: 0 } },
        { ta: 'பேரு சரியா? "ஆமா" சொல்லுங்க, இல்லைன்னா ஆமா பட்டனை தொடுங்க.', en: 'Name correct? Say or tap YES.', scene: { title: 'புதிய ஆள்', q: 'பேரு: ராணி. சரியா?', rows: YESNO, say: 'ஆமா', tap: 1 } },
        { ta: 'ஊர் பேரை சொல்லுங்க. உதாரணமா "கண்டரக்கோட்டை".', en: 'Say the village.', scene: { title: 'புதிய ஆள்', q: 'எந்த ஊர்?', rows: [['⌨', 'கண்டரக்கோட்டை', 'village', 'input']], say: 'கண்டரக்கோட்டை', tap: 0 } },
        { ta: 'பழைய நோட்டில் பாக்கி இருந்தா தொகையை சொல்லுங்க. இல்லைன்னா "இல்லை".', en: 'Old notebook balance, or "no".', scene: { title: 'புதிய ஆள்', q: 'பழைய பாக்கி எவ்வளவு?', rows: [['₹', '500', 'amount', 'input'], ['✖', 'பழைய பாக்கி இல்லை', 'NONE', 'plain']], say: 'ஐநூறு', tap: 0 } },
        { ta: 'கடைசியா எல்லாம் சரியா பார்த்து "ஆமா, சேர்" தொடுங்க. சேர்த்தாச்சு!', en: 'Check and tap YES, ADD. Done!', scene: { title: 'புதிய ஆள்', q: 'ராணி, கண்டரக்கோட்டை, ₹500. சேர்க்கட்டுமா?', rows: YESNO, say: 'ஆமா', tap: 1, done: true } }
      ] },
    { id: 'sale', icon: '🛒', ta: 'கொய்யா கொடுத்தது போடுவது', en: 'Write a guava sale', go: 'do/sale',
      words: ['கொய்யா', 'வித்த', 'விற்பனை', 'கிலோ', 'சிவப்பு', 'வெள்ளை', 'sale', 'sold', 'guava', 'kg', 'sell', 'கொய்யா கொடுத்'],
      steps: [
        { ta: 'முகப்பில் "கொய்யா கொடுத்தேன்" தொடுங்க.', en: 'On home, tap GUAVA SOLD.', scene: home(1) },
        { ta: 'பேர் பட்டியல் வரும், ஒவ்வொருவரின் பாக்கியும் தெரியும். பேரை தொடுங்க, இல்லைன்னா பேரை சொல்லுங்க.', en: 'The list shows each balance. Tap or say the name.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'யாருக்கு கொய்யா கொடுத்தீங்க?', rows: NAMES, say: 'ராணி', tap: 0 } },
        { ta: 'ஆள் சரியா? பாக்கி தப்புன்னா ✏ பேனாவை தொட்டு திருத்தலாம். சரின்னா "ஆமா".', en: 'Right person? The ✏ pen corrects the balance. Then YES.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'ராணி. பாக்கி ₹2,060 ✏. சரியா?', rows: YESNO, say: 'ஆமா', tap: 1 } },
        { ta: 'எந்த நாள்? "இன்னிக்கு", "நேத்து" சொல்லுங்க. வேற நாளுக்கு காலண்டரில் ◀ ▶ தொட்டு மாதம் மாத்தி தேதியை தொடுங்க.', en: 'Which day? Today / yesterday, or pick a date (◀ ▶ = month).', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'எந்த நாள் கொடுத்தீங்க?', rows: DAYS, say: 'நேத்து', tap: 1 } },
        { ta: 'சிவப்பு எத்தனை கிலோ, வெள்ளை எத்தனை கிலோ? ஒரே தடவையில் சொல்லலாம்: "சிவப்பு 12, வெள்ளை 10".', en: 'Red kg and white kg - both at once is fine.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'சிவப்பு கொய்யா எத்தனை கிலோ?', rows: [['🔴', '12 KG', 'red', 'input'], ['✖', 'சிவப்பு இல்லை', 'NO RED', 'plain']], say: 'சிவப்பு 12 வெள்ளை 10', tap: 0 } },
        { ta: 'மொத்தம், புது பாக்கி காட்டும். சரின்னா "ஆமா, சேமி".', en: 'Total and new balance are shown. YES, SAVE.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'மொத்தம் ₹1,000. புது பாக்கி ₹3,060. சேமிக்கட்டுமா?', rows: YESNO, say: 'ஆமா', tap: 1 } },
        { ta: 'அப்புறம் "இப்போ எவ்வளவு பணம் கொடுத்தாங்க?" கேட்கும். கொடுத்தா தொகை சொல்லுங்க. கொடுக்கலைன்னா "இல்லை" அல்லது "பணம் தரலை ₹0" தொடுங்க.', en: 'Money now? Say the amount, or tap NOT PAID (₹0).', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'இப்போ எவ்வளவு பணம் கொடுத்தாங்க?', rows: [['₹', '500', 'amount', 'input'], ['✖', 'இப்போ பணம் தரலை (₹0)', 'NOT PAID', 'plain']], say: 'இல்லை', tap: 1, done: true } }
      ] },
    { id: 'pay', icon: '💰', ta: 'பணம் வாங்கினது போடுவது', en: 'Write money received', go: 'do/pay',
      words: ['பணம்', 'பணம் வாங்க', 'பணம் கொடுத்', 'காசு', 'cash', 'பல நாள்', 'தரலை', 'money', 'payment', 'paid', 'pay', 'ரூபாய்', 'வாங்கினேன்', 'பேமெண்ட்', 'combine', 'சேர்த்து'],
      steps: [
        { ta: 'முகப்பில் "பணம் வாங்கினேன்" தொடுங்க.', en: 'On home, tap MONEY RECEIVED.', scene: home(2) },
        { ta: 'யார் கொடுத்தாங்க? பேரை தொடுங்க அல்லது சொல்லுங்க. பிறகு "ஆமா".', en: 'Who paid? Tap or say the name, then YES.', scene: { title: 'பணம் வாங்கினேன்', q: 'யார் பணம் கொடுத்தாங்க?', rows: NAMES, say: 'கவி', tap: 2 } },
        { ta: 'எப்போ கொடுத்தாங்க? இன்னிக்கா, நேத்தா, இல்லைன்னா காலண்டரில் தேதி.', en: 'When? Today, yesterday or a date.', scene: { title: 'பணம் வாங்கினேன்', q: 'எப்போ பணம் கொடுத்தாங்க?', rows: DAYS, say: 'இன்னிக்கு', tap: 0 } },
        { ta: 'பல நாள் பணத்தை சேர்த்து ஒரே நாளில் கொடுத்தாலும் சரி. "பாக்கி நாட்கள்" பட்டியலில் எந்த நாள் வரை கொடுத்தாங்கன்னு தொட்டா தொகை தானா வரும். இல்லைன்னா தொகையை சொல்லுங்க.', en: 'Paid for many days at once? Tap "up to" a day, or say the amount.', scene: { title: 'பணம் வாங்கினேன்', q: 'எவ்வளவு பணம் கொடுத்தாங்க?', rows: [['🧾', 'நவ 1   ₹100   இதுவரை ₹100', 'up to Nov 1', 'plain'], ['🧾', 'நவ 2   ₹120   இதுவரை ₹220', 'up to Nov 2', 'plain'], ['💯', 'முழு பாக்கி ₹220', 'FULL', 'pay']], say: 'இருநூத்தி இருபது', tap: 1 } },
        { ta: 'பணம் தரலைன்னா "பணம் தரலை ₹0" தொடுங்க. எதுவும் சேமிக்காது.', en: 'Nothing given? Tap NO MONEY (₹0). Nothing is saved.', scene: { title: 'பணம் வாங்கினேன்', q: 'எவ்வளவு பணம் கொடுத்தாங்க?', rows: [['₹', '0', 'amount', 'input'], ['✖', 'பணம் தரலை (₹0)', 'NO MONEY', 'plain']], tap: 1 } },
        { ta: 'மீதி பாக்கி காட்டும். சரின்னா "ஆமா, சேமி".', en: 'Remaining balance is shown. YES, SAVE.', scene: { title: 'பணம் வாங்கினேன்', q: '₹220 கொடுத்தாங்க. மீதி பாக்கி ₹0. சேமிக்கட்டுமா?', rows: YESNO, say: 'ஆமா', tap: 1, done: true } }
      ] },
    { id: 'date', icon: '📅', ta: 'பழைய / வேற தேதிக்கு போடுவது', en: 'Writing for another date', go: 'do/sale',
      words: ['தேதி', 'பழைய நாள்', 'வேற நாள்', 'காலண்டர்', 'மாதம்', 'date', 'calendar', 'month', 'old day', 'other day', 'டேட்'],
      steps: [
        { ta: '"எந்த நாள்?" கேட்கும்போது "இன்று", "நேற்று", "முந்தாநேற்று" பட்டன்கள் வரும்.', en: 'Today / yesterday / day before buttons.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'எந்த நாள் கொடுத்தீங்க?', rows: DAYS, tap: 2 } },
        { ta: 'வேற நாளுக்கு கீழே காலண்டர் இருக்கு. ◀ தொட்டா போன மாதம், ▶ தொட்டா அடுத்த மாதம். தேதியை தொடுங்க.', en: 'Calendar: ◀ previous month, ▶ next month. Tap the date.', scene: { title: 'காலண்டர்', q: '◀   அக்டோபர் 2026   ▶', rows: [['📅', '1   2   3   4   5   6   7', 'week 1', 'plain'], ['📅', '8   9   10   11   12   13   14', 'week 2', 'plain'], ['📅', '15  16  17  18  19  20  21', 'week 3', 'date']], tap: 2 } },
        { ta: 'இல்லைன்னா தேதியை சொல்லுங்க: "நவம்பர் 24", "august 31", "3 நாள் முன்னாடி". பிறகு "ஆமா".', en: 'Or say it: "November 24". Then YES.', scene: { title: 'கொய்யா கொடுத்தேன்', q: '24 நவம்பர். சரியா?', rows: YESNO, say: 'நவம்பர் 24', tap: 1, done: true } }
      ] },
    { id: 'fix', icon: '✏', ta: 'தவறு திருத்துவது', en: 'Correct a mistake', go: 'do/fix',
      words: ['தவறு', 'தப்பு', 'திருத்த', 'மாத்த', 'மாற்ற', 'சரி பண்ண', 'சரிபண்ண', 'wrong', 'mistake', 'correct', 'change', 'edit', 'fix', 'ரத்து', 'cancel'],
      steps: [
        { ta: 'முகப்பில் "தவறு திருத்து" தொடுங்க.', en: 'On home, tap CORRECT A MISTAKE.', scene: home(3) },
        { ta: 'என்ன தவறுன்னு ஒரே வரியில் சொல்லுங்க. உதாரணமா: "ராமு நவம்பர் 4 பணம் 400 இல்ல 500".', en: 'Say it in one line, e.g. "Ramu, 4 November, money 500".', scene: { title: 'தவறு திருத்து', q: 'என்ன தவறு? சொல்லுங்க.', rows: [['🗣', 'ராமு நவம்பர் 4 பணம் 500', 'say it', 'input']], say: 'ராமு நவம்பர் 4 பணம் 500', tap: 0 } },
        { ta: 'இல்லைன்னா பேரை தொட்டு, எந்த நாள் பதிவுன்னு தொட்டு, எதை மாத்தணும் (சிவப்பு / வெள்ளை / பணம்) தொடுங்க.', en: 'Or tap: name → entry → red / white / money.', scene: { title: 'தவறு திருத்து', q: 'எதை மாத்தணும்?', rows: [['🔴', 'சிவப்பு கிலோ', 'RED', 'plain'], ['⚪', 'வெள்ளை கிலோ', 'WHITE', 'plain'], ['💰', 'பணம்', 'MONEY', 'plain'], ['❌', 'முழுசா ரத்து', 'CANCEL', 'no']], tap: 2 } },
        { ta: 'பழையது, புதியது, மாத்தின பிறகு பாக்கி காட்டும். சரின்னா "ஆமா, மாத்து".', en: 'Old, new and the balance after. YES, CHANGE.', scene: { title: 'தவறு திருத்து', q: '₹400 → ₹500. பாக்கி ₹600 ஆகும். மாத்தட்டுமா?', rows: YESNO, say: 'ஆமா', tap: 1, done: true } }
      ] },
    { id: 'balance', icon: '🖊', ta: 'பாக்கியை திருத்துவது (✏ பேனா)', en: 'Correct a balance (✏ pen)', go: 'customers',
      words: ['பாக்கி தப்பு', 'பாக்கி தவறு', 'பாக்கி மாத்த', 'பாக்கி திருத்த', 'பேனா', 'pen', 'balance wrong', 'edit balance', 'change balance', 'correct balance'],
      steps: [
        { ta: 'பேர் தேர்ந்தெடுத்த பிறகு, பாக்கி பக்கத்தில் சின்ன ✏ பேனா இருக்கும். அதை தொடுங்க.', en: 'Next to the balance there is a small ✏ pen. Tap it.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'ராணி. பாக்கி ₹2,060 ✏', rows: [['✏', 'பாக்கி ₹2,060  ✏', 'pen', 'fix'], ['✔', 'ஆமா', 'YES', 'yes']], tap: 0 } },
        { ta: 'சரியான பாக்கியை சொல்லுங்க அல்லது எழுதுங்க.', en: 'Say or type the correct balance.', scene: { title: 'பாக்கி திருத்து', q: 'சரியான பாக்கி எவ்வளவு?', rows: [['₹', '2,000', 'amount', 'input']], say: 'ரெண்டாயிரம்', tap: 0 } },
        { ta: '"ஆமா, திருத்து" தொடுங்க. பழைய நோட்டு பாக்கி மட்டும் மாறும்; விற்பனை, பணம் மாறாது.', en: 'YES. Only the old-notebook amount changes.', scene: { title: 'பாக்கி திருத்து', q: '₹2,060 → ₹2,000. மாத்தட்டுமா?', rows: YESNO, say: 'ஆமா', tap: 1, done: true } }
      ] },
    { id: 'accounts', icon: '👥', ta: 'ஒருவரின் கணக்கு பார்ப்பது', en: "See one person's account", go: 'customers',
      words: ['கணக்கு பார்', 'விவரம்', 'details', 'detail', 'history', 'account', 'எப்போ வாங்கின', 'எவ்வளவு வாங்கின', 'வாடிக்கையாளர்', 'customers', 'list'],
      steps: [
        { ta: 'முகப்பில் "கணக்கு பார்" தொடுங்க.', en: 'On home, tap ACCOUNTS.', scene: home(5) },
        { ta: 'பேரை தொடுங்க. மேலே தேடும் பெட்டியில் பேரை எழுதியும் தேடலாம்.', en: 'Tap the name, or search it.', scene: { title: 'வாடிக்கையாளர்கள்', q: 'பேரை தொடுங்க', rows: NAMES, tap: 0 } },
        { ta: 'ஒவ்வொரு நாளும் என்ன வாங்கினாங்க, எத்தனை கிலோ, எவ்வளவு பணம் கொடுத்தாங்க, அன்றைய பாக்கி — எல்லாம் வரும்.', en: 'Every day: what they bought, kg, money given, balance.', scene: { title: 'ராணி', q: 'பாக்கி ₹2,060', rows: [['📅', 'நவ 28 · சிவப்பு 12 KG ₹600', 'Nov 28', 'plain'], ['📅', 'நவ 27 · வெள்ளை 10 KG ₹400', 'Nov 27', 'plain'], ['💰', 'நவ 26 · பணம் ₹500', 'Nov 26', 'pay']], done: true } }
      ] },
    { id: 'chat', icon: '💬', ta: 'கேள்வி கேட்பது', en: 'Ask a question', go: 'chat',
      words: ['கேள்வி', 'ask a question', 'question', 'chat', 'சாட்'],
      steps: [
        { ta: 'முகப்பில் "உதவி & கேள்வி" தொடுங்க.', en: 'On home, tap HELP & ASK.', scene: home(4) },
        { ta: '🎤 தொட்டு கேளுங்க, இல்லைன்னா எழுதுங்க. உதாரணமா: "ராணி பாக்கி எவ்வளவு?", "இன்னிக்கு மொத்தம் எவ்வளவு?", "பணம் எப்படி போடுவது?"', en: 'Tap 🎤 and ask, or type.', scene: { title: 'உதவி & கேள்வி', q: 'என்ன கேட்கணும்?', rows: [['🗣', 'ராணி பாக்கி எவ்வளவு?', 'ask', 'input']], say: 'ராணி பாக்கி எவ்வளவு?', tap: 0 } },
        { ta: 'பதில் சொல்லும். வேலை செய்ய வேண்டுமானா "இப்போ செய்" பட்டனும் வரும்.', en: 'It answers, and shows a button to do it now.', scene: { title: 'உதவி & கேள்வி', q: 'ராணி பாக்கி ₹2,060.', rows: [['📒', 'கணக்கு பார்', 'OPEN', 'cust'], ['💰', 'பணம் போடு', 'MONEY', 'pay']], done: true } }
      ] },
    { id: 'rate', icon: '🏷', ta: 'இன்றைய விலை மாற்றுவது', en: "Change today's rate", go: 'rates',
      words: ['விலை', 'rate', 'price', 'ரேட்', 'ப்ரைஸ்'],
      steps: [
        { ta: 'முகப்பில் கீழே "இன்றைய விலை" தொடுங்க.', en: "Tap TODAY'S RATE.", scene: { title: 'முகப்பு', rows: [['🏷', 'இன்றைய விலை  🔴₹50  ⚪₹40', "TODAY'S RATE", 'plain'], ['💾', 'காப்பு & மற்றவை', 'BACKUP', 'plain']], tap: 0 } },
        { ta: 'சிவப்பு அல்லது வெள்ளை விலையை தொட்டு, புது விலையை எழுதி, "சேமி" தொடுங்க. புது விற்பனைக்கு மட்டும் புது விலை.', en: 'Type the new price, SAVE. Only new sales use it.', scene: { title: 'இன்றைய விலை', q: 'புது விலை', rows: [['🔴', '₹55 / KG', 'red', 'input'], ['✔', 'சேமி', 'SAVE', 'yes']], tap: 1, done: true } }
      ] },
    { id: 'voice', icon: '🎤', ta: 'குரல் / மைக் பயன்படுத்துவது', en: 'Using voice and the mic', go: 'settings',
      words: ['குரல்', 'மைக்', 'voice', 'mic', 'speak', 'பேச', 'கேட்கலை', 'listen', 'ai voice', 'sound', 'சத்தம்', 'english', 'ஆங்கிலம்'],
      steps: [
        { ta: 'ஒவ்வொரு கேள்வியையும் ஆப் சத்தமா சொல்லும், பிறகு தானா கேட்கும். நீங்க பேசுங்க.', en: 'The app speaks each question, then listens.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'எந்த நாள் கொடுத்தீங்க?', rows: [['🎤', 'பேசுங்க, கேட்கிறேன்', 'LISTENING', 'ask']], say: 'நேத்து', tap: 0 } },
        { ta: 'கேட்கலைன்னா 🎤 பட்டனை தொட்டு மீண்டும் பேசுங்க. பேசாம தொட்டும் போடலாம்.', en: 'Tap 🎤 to speak again, or just tap the buttons.', scene: { title: 'கொய்யா கொடுத்தேன்', q: 'கேட்கலை. 🎤 தொட்டு பேசுங்க.', rows: [['🎤', 'தொட்டு பேசுங்க', 'TAP AND SPEAK', 'ask']], tap: 0 } },
        { ta: 'சத்தம் வேண்டாம்னா மேலே "AI குரல் ON" தொட்டு OFF ஆக்குங்க. முகப்பிலும் இருக்கு.', en: 'Tap AI VOICE ON to turn it OFF.', scene: { title: 'கொய்யா கொடுத்தேன்', rows: [['🔊', 'AI குரல் ON', 'AI VOICE ON', 'fix']], tap: 0 } },
        { ta: 'தமிழ், ஆங்கிலம், கலந்து பேசலாம். "காப்பு & மற்றவை" → குரல் உதவி → பேச்சு மொழியில் மாத்தலாம்.', en: 'Tamil, English or mixed - set it in BACKUP & MORE → Voice.', scene: { title: 'குரல் உதவி', rows: [['🗣', 'தமிழ் (+ English கலந்து)', 'TAMIL', 'yes'], ['🌐', 'தானா கண்டுபிடி', 'AUTO', 'plain'], ['🇬🇧', 'English', 'ENGLISH', 'plain']], tap: 0, done: true } }
      ] },
    { id: 'backup', icon: '☁', ta: 'காப்பு (மிக முக்கியம்)', en: 'Backup (very important)', go: 'settings',
      words: ['காப்பு', 'backup', 'பேக்கப்', 'restore', 'cloud', 'மேகம்', 'போன் மாத்', 'அழிஞ்சு', 'அழிந்த', 'delete', 'திரும்ப வர', 'திரும்ப கொண்டு'],
      steps: [
        { ta: 'முகப்பில் கீழே "காப்பு & மற்றவை" தொடுங்க.', en: 'Tap BACKUP & MORE.', scene: { title: 'முகப்பு', rows: [['🏷', 'இன்றைய விலை', "TODAY'S RATE", 'plain'], ['💾', 'காப்பு & மற்றவை', 'BACKUP', 'cust']], tap: 1 } },
        { ta: '"தானியங்கி மேக காப்பு"-வில் Email அல்லது போன் நம்பர், ரகசிய PIN போட்டு "இணை" தொடுங்க. ஒருமுறை போதும். PIN-ஐ எழுதி வைங்க.', en: 'Cloud backup: email or phone + PIN, CONNECT. Once.', scene: { title: '☁ மேக காப்பு', rows: [['📧', 'Email / போன் நம்பர்', 'ID', 'input'], ['🔒', 'PIN ••••••', 'PIN', 'input'], ['☁', 'இணை', 'CONNECT', 'yes']], tap: 2 } },
        { ta: 'அதுக்கு பிறகு இணையம் இருக்கும்போது ஆப் தானா தினமும் காப்பு வைக்கும். நீங்க எதுவும் செய்ய வேண்டாம்.', en: 'Then it saves by itself every day when online.', scene: { title: '☁ மேக காப்பு', q: '✅ இணைந்துள்ளது. கடைசி காப்பு: இன்று', rows: [['☁', 'இப்போ மேகத்தில் சேமி', 'SAVE NOW', 'plain']] } },
        { ta: 'போன் மாத்தினா அல்லது கணக்கு அழிஞ்சா: அதே ID, PIN போட்டு "மேகத்திலிருந்து திரும்ப எடு" தொடுங்க. எல்லாம் திரும்ப வரும்.', en: 'New phone / deleted: same ID + PIN → BRING BACK.', scene: { title: '☁ மேக காப்பு', rows: [['♻', 'மேகத்திலிருந்து திரும்ப எடு', 'BRING BACK', 'yes']], tap: 0, done: true } }
      ] }
  ];

  var FAQ = [
    ['அன்னிக்கு பணம் தரலைன்னா என்ன செய்யணும்?', 'If they did not pay that day?', 'கொய்யா போட்ட பிறகு "எவ்வளவு பணம்?" கேட்கும். "இல்லை" சொல்லுங்க அல்லது "பணம் தரலை ₹0" தொடுங்க. பாக்கியில் சேர்ந்திடும்; பணம் கொடுக்கும்போது "பணம் வாங்கினேன்" போடுங்க.'],
    ['பல நாள் பணத்தை ஒரே நாளில் கொடுத்தா?', 'They paid for many days at once?', '"பணம் வாங்கினேன்" → பேர் → நாள். "பாக்கி நாட்கள்" பட்டியலில் எந்த நாள் வரை கொடுத்தாங்கன்னு தொடுங்க; தொகை தானா வரும். இல்லைன்னா மொத்த தொகையை சொல்லுங்க. பாக்கி சரியா குறையும்.'],
    ['பழைய தேதிக்கு எப்படி போடுவது?', 'How to write for an old date?', 'நாள் கேட்கும்போது காலண்டர் வரும். ◀ ▶ தொட்டு மாதத்தை மாத்தி, தேதியை தொடுங்க. "நவம்பர் 24" மாதிரி சொல்லியும் போடலாம்.'],
    ['பாக்கி தப்பா இருந்தா?', 'The balance is wrong?', 'பாக்கி பக்கத்தில் இருக்கும் சின்ன ✏ பேனாவை தொட்டு சரியான பாக்கியை போடுங்க. ஒரு குறிப்பிட்ட நாள் பதிவு தப்புன்னா "தவறு திருத்து" பயன்படுத்துங்க.'],
    ['தப்பா சேமிச்சுட்டேன், என்ன செய்ய?', 'Saved by mistake?', 'சேமித்த உடனே "தவறா? திரும்ப எடு" பட்டன் வரும். பிறகு என்றால் "தவறு திருத்து" → பதிவை தொட்டு → "முழுசா ரத்து".'],
    ['ஆங்கிலத்தில் பேசலாமா?', 'Can I speak English?', 'ஆமா. தமிழ், ஆங்கிலம், இரண்டும் கலந்து பேசலாம் ("rani yesterday red 10 kg"). "காப்பு & மற்றவை" → குரல் உதவி → பேச்சு மொழி.'],
    ['சத்தம் வேண்டாம், எப்படி நிறுத்துவது?', 'How to turn the voice off?', 'மேலே "AI குரல் ON" பட்டனை தொடுங்க. OFF ஆகும். பட்டன்களை தொட்டு போடலாம்.'],
    ['இணையம் இல்லைன்னா வேலை செய்யுமா?', 'Does it work without internet?', 'ஆமா. பட்டன், எழுதுவது எல்லாம் இணையம் இல்லாமல் வேலை செய்யும். குரல் கேட்க இணையம் வேண்டும்.'],
    ['போன் மாத்தினா / கணக்கு அழிஞ்சா என்ன ஆகும்?', 'New phone, or records deleted?', '"காப்பு & மற்றவை" → "தானியங்கி மேக காப்பு" இணைச்சிருந்தா, அதே Email/போன் நம்பர் + PIN போட்டு "மேகத்திலிருந்து திரும்ப எடு" தொடுங்க. எல்லாம் திரும்ப வரும். காப்பு File-ஐ WhatsApp-லும் வைக்கலாம்.'],
    ['தமிழ் குரல் வரலையே?', 'No Tamil voice?', 'Android Settings → Languages → Text-to-speech → "Speech Services by Google" → Install voice data → தமிழ். பிறகு ஆப்பை மூடி திறங்க. இணையம் இருந்தா ஆப் வேற தமிழ் குரலையும் முயற்சிக்கும்.']
  ];

  function topic(id) { return TOPICS.filter(function (t) { return t.id === id; })[0] || null; }
  /** Best how-to topic for a question, or null. */
  function match(text) {
    var t = String(text || '').toLowerCase(), best = null, score = 0;
    TOPICS.forEach(function (tp) {
      var s = 0;
      tp.words.forEach(function (w) { if (t.indexOf(w.toLowerCase()) >= 0) s += w.length > 4 ? 2 : 1; });
      if (s > score) { score = s; best = tp; }
    });
    return score ? best : null;
  }
  /** All steps of a topic as one Tamil answer. */
  function answerOf(tp) { return tp.steps.map(function (s, i) { return (i + 1) + '. ' + s.ta; }).join('\n'); }

  // ------------------------------------------------------------ the pretend phone
  function phone(scene) {
    var rows = scene.rows.map(function (r, i) {
      return h('div', { class: 'ph-row c-' + r[3] + (i === scene.tap ? ' target' : ''), 'data-i': i },
        h('span', { class: 'ph-ic' }, r[0]), h('span', { class: 'ph-lbl' }, h('b', null, r[1]), h('small', null, r[2])));
    });
    var finger = h('div', { class: 'ph-finger', 'aria-hidden': 'true' }, '👆');
    var screen = h('div', { class: 'ph-screen' },
      h('div', { class: 'ph-bar' }, h('span', null, '◀'), h('b', null, scene.title || ''), h('span', null, '🏠')),
      scene.q ? h('div', { class: 'ph-q' }, scene.q) : null,
      h('div', { class: 'ph-rows' }, rows),
      scene.say ? h('div', { class: 'ph-say' }, '🗣 "' + scene.say + '"') : null,
      scene.done ? h('div', { class: 'ph-done' }, '✔') : null,
      finger);
    var ph = h('div', { class: 'phone' }, h('div', { class: 'ph-notch' }), screen);
    // move the finger onto the button to tap (CSSOM, allowed by the CSP)
    if (scene.tap !== undefined) {
      setTimeout(function () {
        var tgt = screen.querySelector('.ph-row.target');
        if (!tgt) return;
        finger.style.top = (tgt.offsetTop + tgt.offsetHeight / 2 - 6) + 'px';
        finger.style.left = Math.min(tgt.offsetLeft + tgt.offsetWidth * 0.62, screen.clientWidth - 40) + 'px';
        finger.classList.add('go');
      }, 350);
    } else finger.hidden = true;
    return ph;
  }

  // ------------------------------------------------------------ SCREEN: list of guides + Q&A
  function viewList(root) {
    var box = h('div', { class: 'screen help-screen' });
    root.appendChild(box);
    box.appendChild(h('div', { class: 'help-hero' }, h('div', { class: 'hh-icon' }, '📺'),
      h('div', null, h('div', { class: 'hh-ta' }, 'எப்படி பயன்படுத்துவது?'), h('div', { class: 'hh-en' }, 'How to use – tap a picture to watch'))));
    box.appendChild(h('div', { class: 'guide-grid' }, TOPICS.map(function (tp) {
      return h('button', { type: 'button', class: 'guide-tile g-' + tp.id, 'data-guide': tp.id, onclick: function () { GFB.go('help/' + tp.id); } },
        h('span', { class: 'gt-icon' }, tp.icon), h('span', { class: 'gt-play' }, '▶'), bi(tp.en, tp.ta));
    })));
    box.appendChild(h('div', { class: 'sec-title' }, '❓ ', bi('Questions & answers', 'கேள்வி – பதில்')));
    box.appendChild(h('div', { class: 'faq' }, FAQ.map(function (f, i) {
      var det = h('details', { class: 'faq-item', id: 'faq-' + i },
        h('summary', null, h('span', { class: 'faq-q' }, f[0]), h('small', null, f[1])),
        h('div', { class: 'faq-a' }, f[2],
          h('button', { type: 'button', class: 'btn btn-small btn-ghost', onclick: function () { GFB.AI.speak(f[2]); } }, '🔊 ', bi('READ ALOUD', 'சத்தமா படி'))));
      det.addEventListener('toggle', function () { if (det.open) GFB.AI.getVoiceOn().then(function (on) { if (on !== false) GFB.AI.speak(f[0] + ' ' + f[2]); }); });
      return det;
    })));
    box.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'help-chat', onclick: function () { GFB.go('chat'); } }, '💬 ', bi('ASK SOMETHING ELSE', 'வேற கேள்வி கேள்')));
    GFB.cleanup = function () { GFB.AI.stopSpeaking(); };
  }

  // ------------------------------------------------------------ SCREEN: play one guide
  function viewGuide(root, params) {
    var tp = topic(params.id);
    if (!tp) return viewList(root);
    var at = 0, playing = false, timer = null, gone = false, voiceOn = true, tok = 0;
    var box = h('div', { class: 'screen guide-screen' });
    root.appendChild(box);
    var stage = h('div', { class: 'guide-stage' });
    var caption = h('div', { class: 'guide-cap' });
    var dots = h('div', { class: 'guide-dots' });
    var playBtn = h('button', { type: 'button', class: 'g-ctrl play', id: 'g-play', 'aria-label': 'Play / pause', onclick: function () { playing = !playing; paintPlay(); if (playing) next(true); else stop(); } });
    box.appendChild(h('div', { class: 'guide-title' }, h('span', { class: 'gt-icon' }, tp.icon), bi(tp.en, tp.ta)));
    box.appendChild(h('div', { class: 'demo-flag' }, '📺 ', bi('DEMO – only to watch. Nothing is saved or changed.', 'டெமோ – பார்க்க மட்டும். எதுவும் சேமிக்காது, மாறாது.')));
    box.appendChild(stage);
    box.appendChild(caption);
    box.appendChild(dots);
    box.appendChild(h('div', { class: 'guide-ctrls' },
      h('button', { type: 'button', class: 'g-ctrl', id: 'g-prev', 'aria-label': 'Back', onclick: function () { go(at - 1); } }, '⏮'),
      playBtn,
      h('button', { type: 'button', class: 'g-ctrl', id: 'g-next', 'aria-label': 'Next', onclick: function () { go(at + 1); } }, '⏭')));
    box.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-huge btn-block', id: 'g-do', onclick: function () { GFB.go(tp.go); } }, '👉 ', bi('DO IT NOW', 'இப்போ செய்')));
    box.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'g-all', onclick: function () { GFB.go('help'); } }, '📺 ', bi('OTHER GUIDES', 'மற்ற வீடியோக்கள்')));
    function paintPlay() { playBtn.textContent = playing ? '⏸' : '▶'; }
    function stop() { clearTimeout(timer); tok++; GFB.AI.stopSpeaking(); }
    function go(i) {
      if (i < 0 || i >= tp.steps.length) return;
      stop(); at = i; paint();
    }
    function next(restart) {
      if (restart && at >= tp.steps.length - 1) at = -1;
      if (restart) { go(at + 1); return; }
      if (at < tp.steps.length - 1) go(at + 1); else { playing = false; paintPlay(); }
    }
    function paint() {
      var s = tp.steps[at], my = ++tok;
      GFB.clear(stage); stage.appendChild(phone(s.scene));
      GFB.clear(caption);
      caption.appendChild(h('div', { class: 'gc-step' }, (at + 1) + ' / ' + tp.steps.length));
      caption.appendChild(h('div', { class: 'gc-ta', lang: 'ta' }, s.ta));
      caption.appendChild(h('div', { class: 'gc-en' }, s.en));
      GFB.clear(dots);
      tp.steps.forEach(function (x, i) { dots.appendChild(h('button', { type: 'button', class: 'gd' + (i === at ? ' on' : i < at ? ' done' : ''), 'aria-label': 'Step ' + (i + 1), onclick: function () { go(i); } })); });
      var wait = Math.max(3500, s.ta.length * 70);
      (voiceOn ? GFB.AI.speak(s.ta) : Promise.resolve()).then(function () {
        if (!playing) return;
        if (gone || my !== tok || !playing) return;
        timer = setTimeout(function () { if (!gone && my === tok && playing) next(); }, voiceOn ? 1400 : wait);
      });
    }
    GFB.cleanup = function () { gone = true; stop(); };
    paintPlay();
    return GFB.AI.getVoiceOn().then(function (on) { voiceOn = on !== false; paint(); });
  }

  function view(root, params) { return params && params.id ? viewGuide(root, params) : viewList(root); }

  GFB.Help = { view: view, TOPICS: TOPICS, FAQ: FAQ, match: match, topic: topic, answerOf: answerOf };
})();
