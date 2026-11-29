/* GUAVA FARM - voice-core.js
 * The voice assistant's decisions, kept free of screen / microphone / internet code
 * so they can be tested.
 *
 * Safety rules:
 *  - The AI only EXTRACTS facts (who, which day, red kg, white kg, money). It never calculates
 *    money and never saves. Totals and balances are calculated here with the same code as the buttons.
 *  - Nothing is saved until the farmer says "சரி" (or taps YES) after hearing the full read-back.
 *  - The date is always asked when he did not say it.
 */
(function (root) {
  'use strict';
  var Core = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.GFB.Core;
  var V = {};

  var MAX_KG = 2000;          // anything above is asked again
  var MAX_RUPEES = 1000000;   // Rs 10 lakh
  var MAX_DAYS_BACK = 120;
  V.MAX_KG = MAX_KG;

  // ----------------------------------------------------------- yes / no
  var YES = ['ஆமா', 'ஆமாம்', 'ஆம்', 'ஆமாங்க', 'சரி', 'சரிங்க', 'சரியா', 'சரிதான்', 'ஓகே', 'ok', 'okay', 'yes', 'yeah',
    'போடு', 'போடுங்க', 'சேமி', 'சேமிங்க', 'கரெக்ட்', 'கரெக்டு', 'correct', 'இருக்கு', 'சரியாதான்', 'சரியாத்தான்', 'செய்', 'செய்யுங்க', 'பண்ணுங்க',
    'எஸ்', 'யெஸ்', 'ஓக்கே', 'ஓகே', 'ஒகே', 'ஆமாங்க', 'ஆமாம்ங்க', 'சரிங்கய்யா', 'சரிப்பா', 'சரிமா', 'ரைட்', 'right', 'மாத்து', 'மாத்துங்க', 'சேர்', 'சேருங்க',
    // English words, also as Whisper writes them in Tamil letters
    'sure', 'save', 'done', 'fine', 'yep', 'ya', 'yea', 'ஸேவ்', 'சேவ்', 'டன்', 'ஃபைன்', 'யா', 'ஆமா.', 'ஓக்', 'ஒக்கே', 'கரெக்ட்டு', 'சரியானது', 'சரியாச்சு'];
  var NO = ['இல்ல', 'இல்லை', 'இல்லங்க', 'இல்லைங்க', 'இல்லீங்க', 'வேண்டாம்', 'வேணாம்', 'தப்பு', 'தவறு', 'no', 'nope', 'இல்லயே', 'நோ', 'வேணாங்க', 'வேண்டாங்க', 'இல்லப்பா',
    'not', 'wrong', 'nah', 'none', 'ராங்', 'ராங்கு', 'நாட்', 'நோப்'];
  var STOP = ['நிறுத்து', 'நிறுத்துங்க', 'விடுங்க', 'விடு', 'stop', 'cancel', 'கேன்சல்', 'ஸ்டாப்', 'quit', 'exit'];

  // ----------------------------------------------------------- Tamil letters <-> English letters (for names)
  var T_VOW = { 'அ': 'a', 'ஆ': 'a', 'இ': 'i', 'ஈ': 'i', 'உ': 'u', 'ஊ': 'u', 'எ': 'e', 'ஏ': 'e', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'au' };
  var T_SIGN = { 'ா': 'a', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au', '்': '' };
  var T_CONS = { 'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'nj', 'ட': 'd', 'ண': 'n', 'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ல': 'l',
    'வ': 'v', 'ழ': 'l', 'ள': 'l', 'ற': 'r', 'ன': 'n', 'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஃ': 'f' };
  /** "ராணி" -> "rani", "கண்டரக்கோட்டை" -> "kandarakkottai" (rough, only for matching). */
  V.romanize = function (text) {
    var s = String(text || ''), out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], nx = s[i + 1];
      if (T_CONS[ch] !== undefined) {
        out += T_CONS[ch];
        if (nx !== undefined && T_SIGN[nx] !== undefined) { out += T_SIGN[nx]; i++; } else out += 'a';
      } else if (T_VOW[ch] !== undefined) out += T_VOW[ch];
      else if (T_SIGN[ch] !== undefined) out += T_SIGN[ch];
      else out += ch;
    }
    return out;
  };
  /** A sound key, the same for "Rani", "rani", "ராணி", "Raani" and "kandrakottai" ~ "கண்டரக்கோட்டை". */
  V.soundKey = function (text) {
    var s = V.romanize(String(text || '').toLowerCase()).toLowerCase().replace(/[^a-z]/g, '');
    s = s.replace(/th/g, 't').replace(/dh/g, 'd').replace(/ch/g, 's').replace(/sh/g, 's').replace(/zh/g, 'l').replace(/ph/g, 'p')
      .replace(/bh/g, 'b').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/ng/g, 'n').replace(/nj/g, 'n');
    s = s.replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k').replace(/c/g, 'k').replace(/q/g, 'k').replace(/w/g, 'v').replace(/z/g, 's')
      .replace(/f/g, 'p').replace(/x/g, 'ks').replace(/j/g, 's').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/y/g, 'i').replace(/h/g, '');
    s = s.replace(/(.)\1+/g, '$1');                     // doubled letters: "kottai" = "kotai"
    s = s.replace(/ai$/, 'e').replace(/[au]$/, '');      // "ராமு" ~ "ram", "சுதா" ~ "sudh"
    return s;
  };
  /** True when two names sound alike (Tamil letters or English letters, either way). */
  V.soundsLike = function (a, b) {
    var x = V.soundKey(a), y = V.soundKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var n = Math.max(x.length, y.length);
    if (Math.min(x.length, y.length) < 3) return false;
    return Core.levenshtein(x, y) <= (n >= 8 ? 2 : 1);
  };

  function words(text) {
    return String(text || '').toLowerCase().replace(/[.,!?'"।]/g, ' ').split(/\s+/).filter(Boolean);
  }
  /**
   * 'yes' | 'no' | 'stop' | 'other'.
   * Only a reply made of yes-words (or no-words) counts. Anything with numbers or other words
   * ("இல்ல, வெள்ளை 25") is 'other' and goes to the AI as a correction.
   */
  V.classifyReply = function (text) {
    var w = words(text);
    if (!w.length) return 'other';
    if (/\d/.test(text)) return 'other';
    function all(list) { return w.every(function (x) { return list.indexOf(x) >= 0; }); }
    if (all(YES)) return 'yes';
    if (all(NO)) return 'no';
    if (all(STOP.concat(NO))) return 'stop';
    return 'other';
  };

  // ----------------------------------------------------------- understood on the phone (no AI)
  var RED_W = ['சிவப்பு', 'செவப்பு', 'சிகப்பு', 'செகப்பு', 'சிவப்பு காய்', 'ரெட்', 'red', 'ரெட்டு'];
  var WHITE_W = ['வெள்ளை', 'வெள்ள', 'வெள்ளைக்காய்', 'வெள்ளக்காய்', 'வைட்', 'white', 'வொயிட்', 'வைட்டு'];
  var MONEY_W = ['ரூபாய்', 'ரூபா', 'ரூவா', 'பணம்', 'காசு', 'கொடுத்தாங்க', 'கொடுத்தாரு', 'குடுத்தாரு', 'குடுத்தாங்க', 'கொடுத்தார்', 'rupees',
    'money', 'amount', 'paid', 'cash', 'அமௌண்ட்', 'அமவுண்ட்', 'பேமெண்ட்', 'payment', 'கேஷ்', 'ருபீஸ்'];
  var NUM_W = { 'ஒன்னு': 1, 'ஒன்று': 1, 'ஒரு': 1, 'ரெண்டு': 2, 'இரண்டு': 2, 'மூணு': 3, 'மூன்று': 3, 'நாலு': 4, 'நான்கு': 4, 'அஞ்சு': 5, 'ஐந்து': 5,
    'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒம்பது': 9, 'ஒன்பது': 9, 'பத்து': 10, 'பதினைந்து': 15, 'பதினஞ்சு': 15, 'இருபது': 20, 'இருவது': 20, 'முப்பது': 30,
    'நாப்பது': 40, 'நாற்பது': 40, 'ஐம்பது': 50, 'அம்பது': 50, 'அறுபது': 60, 'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90, 'நூறு': 100,
    'இருநூறு': 200, 'முந்நூறு': 300, 'முன்னூறு': 300, 'நானூறு': 400, 'ஐநூறு': 500, 'அஞ்சுநூறு': 500, 'அறுநூறு': 600, 'எழுநூறு': 700, 'எண்ணூறு': 800,
    'தொள்ளாயிரம்': 900, 'ஆயிரம்': 1000, 'ரெண்டாயிரம்': 2000, 'இரண்டாயிரம்': 2000, 'மூவாயிரம்': 3000, 'நாலாயிரம்': 4000, 'ஐயாயிரம்': 5000, 'அஞ்சாயிரம்': 5000 };
  function has(text, list) { var t = String(text || '').toLowerCase(); return list.some(function (w) { return t.indexOf(w) >= 0; }); }

  // ----------------------------------------------------------- numbers (Tamil, spoken English, digits)
  // [value, kind, spellings...]  kind: 'n' = plain value, 'm' = multiplier (நூறு / ஆயிரம் / hundred / thousand)
  var NUM_DEF = [
    [1, 'n', 'ஒன்னு', 'ஒன்று', 'ஒண்ணு', 'ஒரு', 'one', 'ஒன்'], [2, 'n', 'ரெண்டு', 'இரண்டு', 'two', 'டூ'], [3, 'n', 'மூணு', 'மூன்று', 'three', 'த்ரீ'],
    [4, 'n', 'நாலு', 'நான்கு', 'four', 'ஃபோர்', 'போர்'], [5, 'n', 'அஞ்சு', 'ஐந்து', 'five', 'ஃபைவ்', 'பைவ்'], [6, 'n', 'ஆறு', 'six', 'சிக்ஸ்'],
    [7, 'n', 'ஏழு', 'seven', 'செவன்'], [8, 'n', 'எட்டு', 'eight', 'எய்ட்'], [9, 'n', 'ஒம்பது', 'ஒன்பது', 'nine', 'நைன்'],
    [10, 'n', 'பத்து', 'ten', 'டென்'], [11, 'n', 'பதினொன்னு', 'பதினொன்று', 'eleven'], [12, 'n', 'பன்னிரண்டு', 'பன்னெண்டு', 'பன்னண்டு', 'twelve'],
    [13, 'n', 'பதிமூணு', 'பதின்மூன்று', 'thirteen'], [14, 'n', 'பதினாலு', 'பதினான்கு', 'fourteen'], [15, 'n', 'பதினஞ்சு', 'பதினைந்து', 'fifteen'],
    [16, 'n', 'பதினாறு', 'sixteen'], [17, 'n', 'பதினேழு', 'seventeen'], [18, 'n', 'பதினெட்டு', 'eighteen'], [19, 'n', 'பத்தொன்பது', 'nineteen'],
    [20, 'n', 'இருபது', 'இருவது', 'twenty', 'ட்வென்டி', 'டுவென்டி', 'இருபத்தி', 'இருபத்து', 'இருபத்', 'இருவத்தி', 'இருவத்து', 'இருவத்'],
    [30, 'n', 'முப்பது', 'thirty', 'தர்ட்டி', 'முப்பத்தி', 'முப்பத்து', 'முப்பத்'],
    [40, 'n', 'நாப்பது', 'நாற்பது', 'forty', 'ஃபார்ட்டி', 'ஃபோர்ட்டி', 'நாப்பத்தி', 'நாப்பத்து', 'நாப்பத்', 'நாற்பத்தி', 'நாற்பத்து', 'நாற்பத்'],
    [50, 'n', 'ஐம்பது', 'அம்பது', 'fifty', 'ஃபிஃப்டி', 'பிப்டி', 'ஐம்பத்தி', 'ஐம்பத்து', 'ஐம்பத்', 'அம்பத்தி', 'அம்பத்து', 'அம்பத்'],
    [60, 'n', 'அறுபது', 'sixty', 'சிக்ஸ்டி', 'அறுபத்தி', 'அறுபத்து', 'அறுபத்'], [70, 'n', 'எழுபது', 'seventy', 'செவன்டி', 'எழுபத்தி', 'எழுபத்து', 'எழுபத்'],
    [80, 'n', 'எண்பது', 'eighty', 'எய்ட்டி', 'எண்பத்தி', 'எண்பத்து', 'எண்பத்'], [90, 'n', 'தொண்ணூறு', 'ninety', 'நைன்டி', 'தொண்ணூத்தி', 'தொண்ணூத்து', 'தொண்ணூற்று', 'தொண்ணூத்'],
    [100, 'm', 'நூறு', 'hundred', 'ஹண்ட்ரட்', 'நூத்தி', 'நூத்து', 'நூற்று', 'நூத்'],
    [200, 'n', 'இருநூறு', 'இருநூத்தி', 'இருநூத்து', 'இருநூற்று', 'இருநூத்'], [300, 'n', 'முந்நூறு', 'முன்னூறு', 'முன்னூத்தி', 'முன்னூத்து', 'முந்நூற்று', 'முன்னூத்'],
    [400, 'n', 'நானூறு', 'நானூத்தி', 'நானூத்து', 'நானூற்று', 'நானூத்'], [500, 'n', 'ஐநூறு', 'அஞ்சுநூறு', 'ஐந்நூறு', 'ஐநூத்தி', 'ஐநூத்து', 'ஐநூற்று', 'ஐநூத்'],
    [600, 'n', 'அறுநூறு', 'அறுநூத்தி', 'அறுநூத்து', 'அறுநூத்'], [700, 'n', 'எழுநூறு', 'எழுநூத்தி', 'எழுநூத்து', 'எழுநூத்'], [800, 'n', 'எண்ணூறு', 'எண்ணூத்தி', 'எண்ணூத்து', 'எண்ணூத்'],
    [900, 'n', 'தொள்ளாயிரம்', 'தொள்ளாயிரத்தி', 'தொள்ளாயிரத்து', 'தொள்ளாயிரத்'],
    [1000, 'm', 'ஆயிரம்', 'thousand', 'தவுசண்ட்', 'ஆயிரத்தி', 'ஆயிரத்து', 'ஆயிரத்'],
    [2000, 'n', 'ரெண்டாயிரம்', 'இரண்டாயிரம்', 'ரெண்டாயிரத்தி', 'ரெண்டாயிரத்து', 'இரண்டாயிரத்து', 'ரெண்டாயிரத்'],
    [3000, 'n', 'மூவாயிரம்', 'மூணாயிரம்', 'மூவாயிரத்தி', 'மூவாயிரத்து', 'மூவாயிரத்'], [4000, 'n', 'நாலாயிரம்', 'நாலாயிரத்தி', 'நாலாயிரத்து', 'நாலாயிரத்'],
    [5000, 'n', 'ஐயாயிரம்', 'அஞ்சாயிரம்', 'ஐயாயிரத்தி', 'ஐயாயிரத்து', 'ஐயாயிரத்'], [6000, 'n', 'ஆறாயிரம்', 'ஆறாயிரத்து'], [7000, 'n', 'ஏழாயிரம்', 'ஏழாயிரத்து'],
    [8000, 'n', 'எட்டாயிரம்', 'எட்டாயிரத்து'], [9000, 'n', 'ஒம்பதாயிரம்', 'ஒன்பதாயிரம்', 'ஒம்பதாயிரத்து'], [10000, 'n', 'பத்தாயிரம்', 'பத்தாயிரத்து'],
    // units joined to the word before (த் + அஞ்சு = தஞ்சு): முப்பத்தஞ்சு = முப்பத் + தஞ்சு
    [1, 'n', 'தொன்னு', 'தொன்று', 'தொண்ணு'], [5, 'n', 'தஞ்சு', 'தைந்து'], [6, 'n', 'தாறு'], [7, 'n', 'தேழு'], [8, 'n', 'தெட்டு'], [9, 'n', 'தொம்பது', 'தொன்பது']
  ];
  var MORPH = [];
  NUM_DEF.forEach(function (d) { for (var i = 2; i < d.length; i++) MORPH.push({ w: d[i], v: d[0], m: d[1] === 'm' }); });
  MORPH.sort(function (a, b) { return b.w.length - a.w.length; });
  var FRAC = { 'அரை': 0.5, 'half': 0.5, 'கால்': 0.25, 'முக்கால்': 0.75 };

  /** One word -> list of number pieces, or null when the word is not (entirely) a number. */
  function wordPieces(w) {
    if (/^\d+(?:[.,]\d+)?$/.test(w)) return [{ v: parseFloat(w.replace(',', '.')), m: false, digit: true }];
    var m = /^(\d+)(?:ம்|ஆம்|-ம்|வது|th|st|nd|rd)$/.exec(w);          // 24ம், 24th
    if (m) return [{ v: parseInt(m[1], 10), m: false, digit: true }];
    var out = [], i = 0;
    while (i < w.length) {
      var hit = null;
      for (var k = 0; k < MORPH.length; k++) { if (w.substr(i, MORPH[k].w.length) === MORPH[k].w) { hit = MORPH[k]; break; } }
      if (!hit) return null;
      out.push(hit); i += hit.w.length;
    }
    return out.length ? out : null;
  }
  function combine(pieces) {
    var total = 0, cur = 0;
    // "ஒரு இருபது" = "about twenty": the ஒரு is not a number there
    if (pieces.length > 1 && pieces[0].w === 'ஒரு' && !pieces[1].m) pieces = pieces.slice(1);
    pieces.forEach(function (p) {
      if (p.m && p.v === 1000) { total += (cur || 1) * 1000; cur = 0; }
      else if (p.m && p.v === 100) cur = (cur || 1) * 100;
      else cur += p.v;
    });
    return total + cur;
  }
  /** Numbers in a sentence, with their word position: [{value, at}] */
  V.numberRuns = function (text) {
    var t = String(text || '').toLowerCase().replace(/[,](?=\d{3}\b)/g, '').replace(/[.!?'"।]/g, function (c) { return c === '.' ? '.' : ' '; });
    var ws = t.replace(/(\d)\.(?!\d)/g, '$1 ').split(/[\s]+/).filter(Boolean), runs = [], cur = null;
    ws.forEach(function (w, idx) {
      w = w.replace(/^[.,]+|[.,]+$/g, '');
      if (FRAC[w] !== undefined && cur) { cur.value += FRAC[w]; return; }
      var p = w && w !== 'and' ? wordPieces(w) : null;
      if (w === 'and' && cur) return;
      if (p) {
        var joinable = cur && ((!p[0].digit && !cur.digit) || (cur.digit && p.length === 1 && p[0].m));   // "2 ஆயிரம்" = 2000
        if (joinable) { cur.pieces = cur.pieces.concat(p); cur.value = combine(cur.pieces); if (!p[0].digit) cur.digit = false; }
        else { cur = { pieces: p, value: combine(p), at: idx, digit: !!p[0].digit }; runs.push(cur); }
      } else cur = null;
    });
    return runs.map(function (r) { return { value: Math.round(r.value * 1000) / 1000, at: r.at }; });
  };
  V.words = function (text) { return words(text); };

  /** All numbers in the sentence: digits ("30", "10.5") or simple Tamil number words ("முப்பது"). */
  V.numbers = function (text) { return V.numberRuns(text).map(function (r) { return r.value; }); };
  /** "இன்னிக்கு" / "நேத்து" / "முந்தாநேத்து" -> date, or null */
  V.parseDay = function (text, today) {
    var t = String(text || '').toLowerCase();
    today = today || Core.today();
    if (/முந்தா\s*நே|முந்தாநா|முந்தைய\s*நாள்|day before|டே பிஃபோர்|டே பிபோர்/.test(t)) return Core.addDays(today, -2);
    if (/நேத்|நேற்|yesterday|யெஸ்டர்டே|எஸ்டர்டே|எஸ்டர்டே|யஸ்டர்டே/.test(t)) return Core.addDays(today, -1);
    if (/இன்னிக்|இன்னைக்|இன்று|இன்றை|இப்போ|today|டுடே|டுடேய்/.test(t)) return today;
    return null;
  };
  var MONTHS = [
    ['ஜனவரி', 'ஜனவரிஐ', 'january', 'jan'], ['பிப்ரவரி', 'பெப்ரவரி', 'பிப்ரவரி', 'february', 'feb'], ['மார்ச்', 'மார்ச்சு', 'march', 'mar'],
    ['ஏப்ரல்', 'ஏப்ரல்', 'april', 'apr'], ['மே', 'may'], ['ஜூன்', 'ஜுன்', 'june', 'jun'], ['ஜூலை', 'ஜுலை', 'july', 'jul'],
    ['ஆகஸ்ட்', 'ஆகஸ்டு', 'ஆகஸ்ட', 'august', 'aug'], ['செப்டம்பர்', 'செப்டம்பர', 'செப்டெம்பர்', 'september', 'sep', 'sept'],
    ['அக்டோபர்', 'அக்டோபர', 'october', 'oct'], ['நவம்பர்', 'நவம்பர', 'நவம்பர்ல', 'november', 'nov'], ['டிசம்பர்', 'டிசம்பர', 'december', 'dec']
  ];
  var WEEKDAYS = [['ஞாயிறு', 'ஞாயித்துக்கிழமை', 'ஞாயிற்றுக்கிழமை', 'sunday'], ['திங்கள்', 'திங்கட்கிழமை', 'திங்கக்கிழமை', 'monday'],
    ['செவ்வாய்', 'செவ்வாய்க்கிழமை', 'tuesday'], ['புதன்', 'புதன்கிழமை', 'wednesday'], ['வியாழன்', 'வியாழக்கிழமை', 'thursday'],
    ['வெள்ளிக்கிழமை', 'friday'], ['சனி', 'சனிக்கிழமை', 'saturday']];
  function monthIn(t) {
    var ws = words(t);
    for (var i = 0; i < ws.length; i++) {
      for (var m = 0; m < 12; m++) {
        if (MONTHS[m].some(function (x) { return ws[i] === x || (x.length > 3 && ws[i].indexOf(x) === 0); })) return { month: m, at: i };
      }
    }
    return null;
  }
  /** Most recent date (today or before) with this month (0-11) and day. */
  function recentDate(month, day, today) {
    var y = parseInt(today.slice(0, 4), 10);
    for (var k = 0; k < 2; k++) {
      var d = new Date(y - k, month, day, 12);
      if (d.getMonth() !== month) return null;                // 31 Feb
      var s = Core.localDate(d.getTime());
      if (s <= today) return s;
    }
    return null;
  }
  /**
   * Any way he says a day -> 'YYYY-MM-DD' (today or earlier), or null.
   * இன்னிக்கு / நேத்து / முந்தாநேத்து, "நவம்பர் 24", "24 நவம்பர்", "august 31", "24ம் தேதி", "வெள்ளிக்கிழமை", "3 நாள் முன்னாடி".
   */
  V.parseDate = function (text, today) {
    today = today || Core.today();
    var t = String(text || '').toLowerCase();
    var mo = monthIn(t), runs = V.numberRuns(t);
    if (mo) {
      var near = runs.filter(function (r) { return r.value >= 1 && r.value <= 31 && Math.abs(r.at - mo.at) <= 2; });
      if (near.length) return recentDate(mo.month, Math.floor(near[0].value), today);
    }
    if (/தேதி|date/.test(t)) {
      var dn = runs.filter(function (r) { return r.value >= 1 && r.value <= 31; })[0];
      if (dn) {
        var p = today.split('-').map(Number), day = Math.floor(dn.value);
        var cand = recentDate(p[1] - 1, day, today);
        if (!cand || cand < Core.addDays(today, -31)) cand = recentDate((p[1] + 10) % 12, day, today);
        return cand;
      }
    }
    var ago = /(நாள்|நாளைக்கு|days?)\s*(முன்|முந்தி|ago|back)/.test(t) && runs[0];
    if (ago && ago.value >= 1 && ago.value <= 400) return Core.addDays(today, -Math.floor(ago.value));
    var simple = V.parseDay(t, today);
    if (simple) return simple;
    var ws = words(t);
    for (var wd = 0; wd < 7; wd++) {
      if (WEEKDAYS[wd].some(function (x) { return ws.indexOf(x) >= 0; })) {
        for (var back = 0; back < 7; back++) { var dd = Core.addDays(today, -back); if (new Date(dd + 'T12:00:00').getDay() === wd) return dd; }
      }
    }
    return null;
  };

  /** Which part he talks about: 'red' | 'white' | 'money' | 'date' | 'name' | null */
  V.matchField = function (text) {
    if (has(text, RED_W)) return 'red';
    if (has(text, WHITE_W)) return 'white';
    if (has(text, MONEY_W)) return 'money';
    if (/தேதி|நாள்|date|day|டேட்/.test(String(text).toLowerCase())) return 'date';
    if (/பேர்|பெயர்|name|ஆள்|நேம்/.test(String(text).toLowerCase())) return 'name';
    return null;
  };

  /**
   * Red / white kg in one sentence: "சிவப்பு 20 வெள்ளை 10", "20 கிலோ சிவப்பு", "வெள்ளை இல்லை".
   * Returns {red, white, plain} (undefined when not said; 0 for "இல்லை").
   */
  V.parseKg = function (text) {
    var ws = words(text), runs = V.numberRuns(text), out = { plain: [] }, used = {};
    function kindAt(i) { var w = ws[i] || ''; return has(w, RED_W) ? 'red' : has(w, WHITE_W) ? 'white' : null; }
    runs.forEach(function (r) {
      var target = null;
      for (var b = r.at - 1; b >= Math.max(0, r.at - 3); b--) { var k = kindAt(b); if (k) { target = k; break; } }
      if (!target) for (var f = r.at + 1; f <= Math.min(ws.length - 1, r.at + 3); f++) { var k2 = kindAt(f); if (k2) { target = k2; break; } }
      if (target && !used[target]) { out[target] = r.value; used[target] = true; } else out.plain.push(r.value);
    });
    ws.forEach(function (w, i) {
      var k = kindAt(i);
      if (k && out[k] === undefined && /^(இல்ல|இல்லை|வேண்டாம்|வேணாம்|இல்லங்க|no)$/.test(ws[i + 1] || '')) out[k] = 0;
    });
    return out;
  };

  /**
   * Customers matching what he said or typed: exact name first, then close spellings.
   * Returns {exact:[ids], close:[ids]}.
   */
  V.searchCustomers = function (text, customers) {
    var t = Core.normName(text), tw = t.split(' ').filter(function (x) { return x.length >= 2; });
    var exact = [], close = [];
    (customers || []).forEach(function (c) {
      var n = Core.normName(c.name), p = Core.normName(c.place);
      if (!n) return;
      var pk = V.soundKey(p);
      var placeSaid = p && (t.indexOf(p) >= 0 || (pk.length >= 3 && tw.some(function (w) { return V.soundsLike(w, p); })));
      if (t.indexOf(n) >= 0) { exact.push({ id: c.id, place: placeSaid }); return; }
      // said in Tamil letters, written in English letters (or the other way): "ராணி" = "rani"
      var nk = V.soundKey(n.replace(/ /g, ''));
      if (nk.length >= 2) {
        var grams = tw.map(function (w) { return w.replace(/(க்கு|வுக்கு|கிட்ட|கிட்டே|ட்ட|டம்|ோட|ோடது|ுடைய|ோட்ட|ும்|kku|ku)$/, '') || w; });
        for (var gi = 0; gi + 1 < tw.length; gi++) grams.push(tw[gi] + tw[gi + 1]);
        var nTa = /[\u0B80-\u0BFF]/.test(n);
        // same sound in the OTHER script ("ராணி" said, "rani" written) counts as the exact name
        if (grams.some(function (w) { return /[\u0B80-\u0BFF]/.test(w) !== nTa && V.soundKey(w) === nk; })) { exact.push({ id: c.id, place: placeSaid }); return; }
        if (grams.some(function (w) { return V.soundsLike(w, nk); })) { close.push({ id: c.id, place: placeSaid }); return; }
      }
      var first = n.split(' ')[0];
      var near = tw.some(function (w) {
        return (w.length >= 3 && (first.indexOf(w) === 0 || w.indexOf(first) === 0)) || (w.length >= 3 && Core.levenshtein(w, first) <= (first.length > 5 ? 2 : 1));
      });
      if (near) close.push({ id: c.id, place: placeSaid });
    });
    function pick(list) {                                           // if a village was also said, keep only those
      var withPlace = list.filter(function (x) { return x.place; });
      return (withPlace.length ? withPlace : list).map(function (x) { return x.id; });
    }
    return { exact: pick(exact), close: pick(close) };
  };

  /** Customers whose name appears in the sentence (exact letters, Tamil or English). */
  V.findByName = function (text, customers) {
    var t = Core.normName(text);
    if (!t) return [];
    var hits = (customers || []).filter(function (c) {
      var n = Core.normName(c.name);
      return n.length >= 2 && (' ' + t + ' ').indexOf(' ' + n.split(' ')[0]) >= 0 && t.indexOf(n) >= 0;
    });
    return hits.map(function (c) { return c.id; });
  };
  /** Words like "பேரு", "அவங்க" taken out, to keep just the name / village. */
  V.cleanName = function (text) {
    var drop = ['பேரு', 'பெயர்', 'பேர்', 'அவங்க', 'அவரு', 'அவர்', 'ஊரு', 'ஊர்', 'புது', 'ஆளு', 'ஆள்', 'name', 'village', 'என்', 'சொல்லு', 'சொல்லுங்க'];
    return words(text).filter(function (w) { return drop.indexOf(w) < 0; }).join(' ').replace(/^./, function (c) { return c.toUpperCase(); }).slice(0, 60);
  };

  /**
   * Try to understand the reply on the phone for the question that was asked.
   * Returns an object in the same shape the AI returns, or null (then the AI is asked).
   */
  V.localExtract = function (stage, text, ctx) {
    var nums = V.numbers(text), kind = V.classifyReply(text);
    var isRed = has(text, RED_W), isWhite = has(text, WHITE_W);
    if (stage === 'date') {
      var d = V.parseDay(text, ctx.today);
      return d ? { intent: 'sale', date: d } : null;
    }
    if ((stage === 'red' || stage === 'white') && !(isRed && isWhite)) {
      var tp = isRed ? 'red' : isWhite ? 'white' : stage;
      if (kind === 'no' || /வாங்கல|எடுக்கல|இல்லை$|இல்ல$/.test(text.trim())) { var z = { intent: 'sale' }; z[stage + '_kg'] = 0; return z; }
      if (nums.length === 1 && !has(text, MONEY_W)) { var o = { intent: 'sale' }; o[tp + '_kg'] = nums[0]; return o; }
      return null;
    }
    if (stage === 'money') {
      if (kind === 'no' || /கொடுக்கல|குடுக்கல|ஒன்னும்|ஒண்ணும்/.test(text)) return { intent: 'sale', nothing_paid: true };
      if (nums.length === 1 && !isRed && !isWhite) return { intent: 'sale', money_received: nums[0] };
      return null;
    }
    // A short correction such as "இல்ல, வெள்ளை 25" or "சிவப்பு 30 கிலோ"
    if ((stage === 'confirmItems' || stage === 'confirmSave' || stage === 'fix') && nums.length === 1 && (isRed !== isWhite)) {
      var c = { intent: 'sale' }; c[(isRed ? 'red' : 'white') + '_kg'] = nums[0]; return c;
    }
    if ((stage === 'confirmSave' || stage === 'fix') && nums.length === 1 && has(text, MONEY_W) && !isRed && !isWhite) return { intent: 'sale', money_received: nums[0] };
    if (stage === 'fix' || stage === 'confirmSave' || stage === 'confirmItems') {
      var dd = V.parseDay(text, ctx.today);
      if (dd && !nums.length) return { intent: 'sale', date: dd };
    }
    if (stage === 'start') {           // first sentence: a known name (and the day) can be found on the phone
      var sid = V.findByName(text, ctx.customers);
      if (sid.length && !nums.length && !isRed && !isWhite) {
        var st = sid.length === 1 ? { intent: 'sale', customer_id: sid[0] } : { intent: 'sale', customer_candidates: sid };
        var sd = V.parseDay(text, ctx.today); if (sd) st.date = sd;
        return st;
      }
      return null;
    }
    if (stage === 'customer') {
      var ids = V.findByName(text, ctx.customers);
      if (ids.length === 1) return { intent: 'sale', customer_id: ids[0] };
      if (ids.length > 1) return { intent: 'sale', customer_candidates: ids };
      return null;
    }
    return null;
  };

  // ----------------------------------------------------------- speaking helpers
  var TA_MONTHS = ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'];
  var TA_DAY_SPOKEN = { Sunday: 'ஞாயிற்றுக்கிழமை', Monday: 'திங்கட்கிழமை', Tuesday: 'செவ்வாய்க்கிழமை', Wednesday: 'புதன்கிழமை',
    Thursday: 'வியாழக்கிழமை', Friday: 'வெள்ளிக்கிழமை', Saturday: 'சனிக்கிழமை' };
  V.dateSpeech = function (d, today) {
    today = today || Core.today();
    if (d === today) return 'இன்னிக்கு';
    if (d === Core.addDays(today, -1)) return 'நேத்து';
    if (d === Core.addDays(today, -2)) return 'முந்தாநேத்து';
    var p = d.split('-');
    return parseInt(p[2], 10) + ' ' + TA_MONTHS[parseInt(p[1], 10) - 1] + ', ' + TA_DAY_SPOKEN[Core.weekday(d).en];
  };
  /** paise -> "1950" / "112.50" (no ₹ sign, no commas: phone voices read this best) */
  V.rupeesSpeech = function (paise) {
    var neg = paise < 0, a = Math.abs(paise), r = Math.floor(a / 100), p = a % 100;
    return (neg ? 'மைனஸ் ' : '') + r + (p ? '.' + (p < 10 ? '0' : '') + p : '');
  };
  function kgSpeech(kg) { return String(Math.round(kg * 1000) / 1000); }

  // ----------------------------------------------------------- state
  V.newSlots = function (customerId) {
    return { intent: null, customerId: customerId || null, date: null, red: null, white: null, received: null, itemsConfirmed: false,
      askedRed: false, askedWhite: false, newName: null, newPlace: null };
  };
  V.hasItems = function (s) { return !!(s.red || s.white); };

  function validKg(x) { return typeof x === 'number' && isFinite(x) && x >= 0; }
  function validMoney(x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= MAX_RUPEES; }
  V.validDate = function (d, today) {
    today = today || Core.today();
    return Core.isDateStr(d) && d <= today && d >= Core.addDays(today, -MAX_DAYS_BACK);
  };

  /**
   * Put what the AI understood into the slots. Returns {slots, notes}.
   * notes: {candidates:[ids], switchTo: id, badDate, bigKg, customerNotFound, heardName}
   */
  V.merge = function (slots, ai, ctx) {
    var s = Object.assign({}, slots), notes = {};
    ai = ai || {};
    var ids = {};
    (ctx.customers || []).forEach(function (c) { ids[c.id] = c; });

    if (ai.intent === 'payment' && !V.hasItems(s)) s.intent = 'payment';
    if (ai.intent === 'sale') s.intent = 'sale';
    if (ai.intent === 'balance') { ai.intent = 'info'; ai.info_type = 'balance'; }
    if (ai.intent === 'info' && !V.hasItems(s) && s.received === null) {
      s.intent = 'info'; s.infoType = ai.info_type && ai.info_type !== 'none' ? ai.info_type : 'balance';
    }

    var cands = (ai.customer_candidates || []).filter(function (id) { return ids[id]; });
    if (ai.customer_id && ids[ai.customer_id]) {
      if (s.customerId && s.customerId !== ai.customer_id && (V.hasItems(s) || s.received !== null)) notes.switchTo = ai.customer_id;
      else s.customerId = ai.customer_id;
    } else if (cands.length > 1) {
      notes.candidates = cands.slice(0, 4);
    } else if (cands.length === 1 && !s.customerId) {
      s.customerId = cands[0];
    } else if (ai.customer_heard && !s.customerId) {
      notes.customerNotFound = true; notes.heardName = ai.customer_heard;
      s.newName = V.cleanName(ai.customer_heard) || ai.customer_heard;
    }

    if (ai.date) {
      if (V.validDate(ai.date, ctx.today)) s.date = ai.date; else notes.badDate = ai.date;
    }

    var itemsChanged = false;
    ['red', 'white'].forEach(function (t) {
      var v = ai[t + '_kg'];
      if (v === null || v === undefined) return;
      if (!validKg(v)) return;
      if (v > MAX_KG) { notes.bigKg = v; return; }
      var nv = v === 0 ? null : v;
      s[t === 'red' ? 'askedRed' : 'askedWhite'] = true;
      if (nv !== s[t]) { s[t] = nv; itemsChanged = true; }
    });
    if (itemsChanged) { s.itemsConfirmed = false; if (s.intent !== 'sale') s.intent = 'sale'; }

    if (ai.nothing_paid) s.received = 0;
    else if (validMoney(ai.money_received)) s.received = ai.money_received;

    if (!s.intent && V.hasItems(s)) s.intent = 'sale';
    if (!s.intent && s.received !== null) s.intent = 'payment';
    return { slots: s, notes: notes };
  };

  /** Money for the slots, using the rate of THAT day. All paise. */
  V.calc = function (s, ctx) {
    var date = s.date || ctx.today;
    var out = { lines: [], total: 0, prev: 0, received: 0, remain: 0 };
    ['red', 'white'].forEach(function (t) {
      if (!s[t]) return;
      var grams = Math.round(s[t] * 1000);
      var price = Core.priceAt(ctx.priceHistory, t, date);
      var amt = Core.itemTotal(grams, price);
      out.lines.push({ type: t, kg: s[t], weightGrams: grams, pricePaise: price, totalPaise: amt });
      out.total += amt;
    });
    var L = s.customerId && ctx.ledger.byCustomer[s.customerId];
    out.prev = L ? L.balance : 0;
    out.received = s.received === null ? 0 : Math.round(s.received * 100);
    out.remain = out.prev + out.total - out.received;
    return out;
  };

  function custName(ctx, id) {
    var L = ctx.ledger.byCustomer[id];
    return L ? L.customer.name : '';
  }
  function itemsSpeech(c) {
    return c.lines.map(function (l) {
      return (l.type === 'red' ? 'சிவப்பு கொய்யா ' : 'வெள்ளை கொய்யா ') + kgSpeech(l.kg) + ' கிலோ, ' + V.rupeesSpeech(l.totalPaise) + ' ரூபாய்.';
    }).join(' ');
  }

  /**
   * What to do next. Returns {stage, say: {ta, en}, buttons?: 'yesno'|'candidates'|'days', candidates?}
   * stages: customer, date, items, confirmItems, money, confirmSave, switchCustomer, balance
   */
  V.next = function (s, ctx, notes) {
    notes = notes || {};
    if (notes.switchTo) {
      return { stage: 'switchCustomer', switchTo: notes.switchTo, buttons: 'yesno',
        say: { ta: 'முன்னாடி ' + custName(ctx, s.customerId) + ' சொன்னீங்க. இப்போ ' + custName(ctx, notes.switchTo) + ' சொல்றீங்க. ' + custName(ctx, notes.switchTo) + '-க்கு மாத்தட்டுமா?',
          en: 'You said ' + custName(ctx, s.customerId) + ' before, now ' + custName(ctx, notes.switchTo) + '. Change to ' + custName(ctx, notes.switchTo) + '?' } };
    }
    if (s.intent === 'info' && s.infoType === 'day_summary' && !V.hasItems(s)) return V.answer(s, ctx);
    if (!s.customerId) {
      if (notes.candidates && notes.candidates.length > 1) {
        var names = notes.candidates.map(function (id) { var L = ctx.ledger.byCustomer[id]; return L.customer.name + ' (' + L.customer.place + ')'; });
        return { stage: 'customer', buttons: 'candidates', candidates: notes.candidates,
          say: { ta: 'எந்த ஆள்? ' + names.join(', அல்லது ') + '? பேரும் ஊரும் சொல்லுங்க, இல்லைன்னா பட்டனை தொடுங்க.', en: 'Which person? ' + names.join(' or ') + '? Say the name and village, or tap.' } };
      }
      if (s.newName && s.newPlace) {
        return { stage: 'newSave', buttons: 'yesno', say: { ta: 'புது ஆள்: ' + s.newName + ', ஊர் ' + s.newPlace + '. சேர்க்கட்டுமா?', en: 'New customer: ' + s.newName + ', village ' + s.newPlace + '. Add?' } };
      }
      if (s.newName && s.newConfirmed) {
        return { stage: 'newPlace', say: { ta: s.newName + ' எந்த ஊர்?', en: 'Which village is ' + s.newName + ' from?' } };
      }
      if (s.newName) {
        return { stage: 'newConfirm', buttons: 'yesno',
          say: { ta: '"' + s.newName + '" என்ற பேர்ல யாரும் இல்லை. புது ஆளா? சேர்க்கட்டுமா?', en: 'No customer called "' + s.newName + '". Is this a new person? Add?' } };
      }
      return { stage: 'customer', say: { ta: 'யாருக்கு? பேரை சொல்லுங்க.', en: 'Who is it for? Say the name.' } };
    }
    if (s.intent === 'info' && !V.hasItems(s) && s.received === null) return V.answer(s, ctx);
    if (notes.badDate) {
      return { stage: 'date', buttons: 'days', say: { ta: 'அந்த தேதி சரியில்லை. எந்த நாளுக்கு? இன்னிக்கா, நேத்தா?', en: 'That date is not possible. Which day? Today or yesterday?' } };
    }
    if (!s.date) {
      return { stage: 'date', buttons: 'days', say: { ta: 'எந்த நாளுக்கு? இன்னிக்கா, நேத்தா?', en: 'For which day? Today or yesterday?' } };
    }
    if (notes.bigKg) {
      return { stage: 'items', say: { ta: notes.bigKg + ' கிலோ ரொம்ப அதிகம். சரியான கிலோவை மீண்டும் சொல்லுங்க.', en: notes.bigKg + ' kg is too much. Say the correct kg again.' } };
    }
    var c = V.calc(s, ctx);
    var who = custName(ctx, s.customerId) + ', ' + V.dateSpeech(s.date, ctx.today) + '. ';
    // Ask red and white one by one (unless he already said them, or already finished with the money)
    if (s.intent !== 'payment' && !s.itemsConfirmed && !(V.hasItems(s) && s.received !== null)) {
      if (!s.askedRed && s.red === null) {
        return { stage: 'red', buttons: 'none', say: { ta: who + 'சிவப்பு கொய்யா எத்தனை கிலோ? வாங்கலைன்னா "இல்லை" சொல்லுங்க.', en: 'Red guava: how many kg? Say "no" if none.' } };
      }
      if (!s.askedWhite && s.white === null) {
        return { stage: 'white', buttons: 'none', say: { ta: 'வெள்ளை கொய்யா எத்தனை கிலோ? வாங்கலைன்னா "இல்லை" சொல்லுங்க.', en: 'White guava: how many kg? Say "no" if none.' } };
      }
    }
    if (s.intent !== 'payment' && !V.hasItems(s)) {
      // neither red nor white: money only
      if (s.received === null) return { stage: 'money', say: { ta: 'கொய்யா எதுவும் இல்லை. பணம் மட்டும் கொடுத்தாங்களா? எவ்வளவு? இல்லைன்னா "இல்லை" சொல்லுங்க.', en: 'No guava. Did they only pay money? How much? Say "no" if nothing.' } };
      if (!(s.received > 0)) return { stage: 'nothing', done: true, say: { ta: 'கொய்யாவும் இல்லை, பணமும் இல்லை. எதுவும் சேமிக்கலை.', en: 'No guava and no money. Nothing was saved.' } };
    }
    if (V.hasItems(s) && s.received === null) {
      if (!s.itemsConfirmed) {
        return { stage: 'confirmItems', buttons: 'yesno',
          say: { ta: who + itemsSpeech(c) + (c.lines.length > 1 ? ' மொத்தம் ' + V.rupeesSpeech(c.total) + ' ரூபாய்.' : '') + ' சரியா?',
            en: 'Total ₹' + V.rupeesSpeech(c.total) + '. Is this correct?' } };
      }
      return { stage: 'money', say: { ta: 'பணம் எவ்வளவு கொடுத்தாங்க? ஒன்னும் கொடுக்கலைன்னா "இல்லை" சொல்லுங்க.', en: 'How much money did they give? Say "no" if nothing.' } };
    }
    if (!V.hasItems(s) && !(s.received > 0)) {
      return { stage: 'money', say: { ta: who + 'எவ்வளவு பணம் கொடுத்தாங்க?', en: 'How much money did they give?' } };
    }
    var head = V.hasItems(s) ? who + itemsSpeech(c) + ' ' : who;
    var remainTa = c.remain < 0 ? 'முன்பணம் ' + V.rupeesSpeech(-c.remain) + ' ரூபாய்' : 'இப்போ மீதி பாக்கி ' + V.rupeesSpeech(c.remain) + ' ரூபாய்';
    return { stage: 'confirmSave', buttons: 'yesno', calc: c,
      say: { ta: head + V.rupeesSpeech(c.received) + ' ரூபாய் வாங்கினீங்க. பழைய பாக்கி ' + V.rupeesSpeech(c.prev) + '. ' + remainTa + '. சேமிக்கட்டுமா?',
        en: 'Received ₹' + V.rupeesSpeech(c.received) + '. Old balance ₹' + V.rupeesSpeech(c.prev) + ', new balance ₹' + V.rupeesSpeech(c.remain) + '. Save?' } };
  };

  function entrySpeech(e, ctx) {
    var parts = [];
    if (e.kind === 'sale') {
      e.items.forEach(function (it) {
        parts.push((it.type === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + kgSpeech(it.weightGrams / 1000) + ' கிலோ, ' + V.rupeesSpeech(it.totalPaise) + ' ரூபாய்');
      });
      parts.push(e.paid ? V.rupeesSpeech(e.paid) + ' ரூபாய் கொடுத்தாங்க' : 'பணம் கொடுக்கலை');
    } else parts.push(V.rupeesSpeech(e.amount) + ' ரூபாய் கொடுத்தாங்க');
    return parts.join('. ');
  }
  /** Answer a question from the saved records (the AI never makes up these numbers). */
  V.answer = function (s, ctx) {
    var done = { stage: 'answer', done: true };
    if (s.infoType === 'day_summary') {
      var d = s.date || ctx.today;
      var snap = { customers: ctx.customers, sales: ctx.sales || [], saleItems: ctx.saleItems || [], payments: ctx.payments || [] };
      var S = Core.summarize(snap, d, d);
      done.say = { ta: V.dateSpeech(d, ctx.today) + ': சிவப்பு ' + kgSpeech(S.redGrams / 1000) + ' கிலோ, வெள்ளை ' + kgSpeech(S.whiteGrams / 1000) + ' கிலோ. விற்பனை ' + V.rupeesSpeech(S.salesTotal) + ' ரூபாய். வந்த பணம் ' + V.rupeesSpeech(S.collected) + ' ரூபாய்.',
        en: Core.formatDate(d) + ': red ' + kgSpeech(S.redGrams / 1000) + ' kg, white ' + kgSpeech(S.whiteGrams / 1000) + ' kg. Sales ' + money(S.salesTotal) + '. Money received ' + money(S.collected) + '.' };
      return done;
    }
    var L = ctx.ledger.byCustomer[s.customerId], name = L.customer.name;
    var active = L.entries.filter(function (e) { return !e.void; });
    if (s.infoType === 'last_entry') {
      var e = active[active.length - 1];
      done.say = e ? { ta: name + ' கடைசியா ' + V.dateSpeech(e.kind === 'sale' ? e.sale.date : e.payment.date, ctx.today) + ': ' + entrySpeech(e, ctx) + '. இப்போ பாக்கி ' + V.rupeesSpeech(L.balance) + ' ரூபாய்.', en: name + ': last entry. Balance ' + money(L.balance) + '.' }
        : { ta: name + '-க்கு இன்னும் எதுவும் எழுதலை. பாக்கி ' + V.rupeesSpeech(L.balance) + ' ரூபாய்.', en: 'Nothing written yet for ' + name + '.' };
      return done;
    }
    if (s.infoType === 'day_entries') {
      var day = s.date || ctx.today;
      var list = active.filter(function (x) { return (x.kind === 'sale' ? x.sale.date : x.payment.date) === day; });
      done.say = list.length
        ? { ta: name + ', ' + V.dateSpeech(day, ctx.today) + ': ' + list.map(function (x) { return entrySpeech(x, ctx); }).join('. ') + '. இப்போ பாக்கி ' + V.rupeesSpeech(L.balance) + ' ரூபாய்.', en: name + ', ' + Core.formatDate(day) + '. Balance ' + money(L.balance) + '.' }
        : { ta: name + ', ' + V.dateSpeech(day, ctx.today) + ' எதுவும் எழுதலை.', en: 'Nothing for ' + name + ' on ' + Core.formatDate(day) + '.' };
      return done;
    }
    done.say = L.balance < 0
      ? { ta: name + ' முன்பணம் ' + V.rupeesSpeech(-L.balance) + ' ரூபாய் கொடுத்திருக்காங்க.', en: name + ' has an advance of ' + money(-L.balance) + '.' }
      : { ta: name + ' பாக்கி ' + V.rupeesSpeech(L.balance) + ' ரூபாய்.', en: name + ' owes ' + money(L.balance) + '.' };
    return done;
  };
  var money = Core.formatMoney;

  /**
   * A local reply (no AI) to a yes/no stage. Returns {slots, step} or null when the AI is needed.
   */
  V.localTurn = function (s, stage, reply, ctx, extra) {
    var kind = V.classifyReply(reply);
    if (kind === 'stop') return { stop: true };
    var n;
    if (stage === 'switchCustomer') {
      if (kind === 'yes') { n = Object.assign({}, s, { customerId: extra && extra.switchTo, itemsConfirmed: false }); return { slots: n, step: V.next(n, ctx) }; }
      if (kind === 'no') return { slots: s, step: V.next(s, ctx) };
      return null;
    }
    // ---- adding a new customer by voice
    if (stage === 'newConfirm') {
      if (kind === 'yes') { n = Object.assign({}, s, { newConfirmed: true }); return { slots: n, step: V.next(n, ctx) }; }
      if (kind === 'no') { n = Object.assign({}, s, { newName: null, newConfirmed: false }); return { slots: n, step: { stage: 'customer', say: { ta: 'சரி. பேரை மீண்டும் சொல்லுங்க.', en: 'OK. Say the name again.' } } }; }
      return null;
    }
    if (stage === 'newPlace') {
      if (kind !== 'other') return { slots: s, step: V.next(s, ctx) };
      var place = V.cleanName(reply);
      if (!place) return { slots: s, step: V.next(s, ctx) };
      n = Object.assign({}, s, { newPlace: place }); return { slots: n, step: V.next(n, ctx) };
    }
    if (stage === 'newSave') {
      if (kind === 'yes') return { slots: s, createCustomer: { name: s.newName, place: s.newPlace } };
      if (kind === 'no') { n = Object.assign({}, s, { newName: null, newPlace: null, newConfirmed: false }); return { slots: n, step: { stage: 'customer', say: { ta: 'சரி, சேர்க்கலை. யாருக்கு? பேரை சொல்லுங்க.', en: "OK, not added. Who is it for? Say the name." } } }; }
      return null;
    }
    if (stage === 'confirmItems') {
      if (kind === 'yes') { n = Object.assign({}, s, { itemsConfirmed: true }); return { slots: n, step: V.next(n, ctx) }; }
      if (kind === 'no') return { slots: s, step: { stage: 'fix', say: { ta: 'சரி. எதை மாத்தணும்? சொல்லுங்க. உதாரணமா "வெள்ளை 25 கிலோ".', en: 'OK. What should change? For example "white 25 kg".' } } };
    }
    if (stage === 'confirmSave') {
      if (kind === 'yes') return { slots: s, save: true };
      if (kind === 'no') return { slots: s, step: { stage: 'fix', say: { ta: 'சரி. எதை மாத்தணும்? கிலோவா, பணமா, தேதியா? சொல்லுங்க.', en: 'OK. What should change? KG, money or date?' } } };
    }
    // ---- days, numbers, "இல்லை", short corrections, exact names: no AI needed
    var local = V.localExtract(stage, reply, ctx);
    if (local) {
      var r = V.merge(s, local, ctx);
      return { slots: r.slots, step: V.next(r.slots, ctx, r.notes), local: true };
    }
    return null;
  };

  /** After the new customer was saved (id), carry on with the sale. */
  V.afterNewCustomer = function (s, id, ctx) {
    var n = Object.assign({}, s, { customerId: id, newName: null, newPlace: null, newConfirmed: false });
    return { slots: n, step: V.next(n, ctx) };
  };

  /** The entry to save (same shape as the buttons use). */
  V.toEntry = function (s, ctx) {
    var c = V.calc(s, ctx);
    return {
      customerId: s.customerId, date: s.date === ctx.today ? null : s.date,
      lines: c.lines.map(function (l) { return { type: l.type, weightGrams: l.weightGrams, pricePaise: l.pricePaise }; }),
      receivedPaise: c.received, method: 'cash', via: 'voice'
    };
  };

  // ----------------------------------------------------------- AI prompt
  V.SYSTEM = [
    'You help a guava farmer in Cuddalore, Tamil Nadu, who speaks colloquial Tamil, keep his sales notebook.',
    'You receive what he just said (speech-to-text, may contain mistakes), the question the app asked him, today\'s date, the customer list and what is already known.',
    'Return ONLY facts he actually said in THIS reply. Never guess numbers. Leave a field null when he did not say it.',
    'Do NOT calculate money. Do NOT repeat values that are already known unless he changed them.',
    '',
    'Words: சிவப்பு / செவப்பு / சிகப்பு / சிவப்பு காய் / ரெட் = red guava. வெள்ளை / வெள்ளக்காய் / வெள்ளைக்காய் / வைட் = white guava. காய், கொய்யா = guava.',
    'இன்னிக்கு / இன்று / இன்னைக்கு = today. நேத்து / நேற்று = yesterday. முந்தாநேத்து = 2 days ago. A weekday name means the most recent such day (today or earlier). "9ம் தேதி" = day 9 of this month (or last month if that is in the future).',
    'Kilo: "அரை" = 0.5, "கால்" = 0.25, "முக்கால்" = 0.75, "பத்தரை" = 10.5, "பத்தேகால்" = 10.25. Tamil number words: பத்து 10, இருபது 20, முப்பது 30, நூறு 100, ஐநூறு 500, ஆயிரம் 1000, ரெண்டாயிரம் 2000.',
    'எடுத்தாங்க / வாங்குனாங்க / வாங்கினார் = bought (sale). கொடுத்தாங்க / குடுத்தாரு / கொடுத்தார் = money he received from the customer. "ஒன்னும் கொடுக்கல", "காசு கொடுக்கல", "கடனா" = nothing paid (nothing_paid true).',
    'QUESTIONS (intent "info"): "குமாருக்கு பாக்கி எவ்வளவு?" = info_type balance. "குமார் கடைசியா என்ன எடுத்தாரு?" = last_entry. "குமார் நேத்து என்ன எடுத்தாரு / எவ்வளவு கொடுத்தாரு?" = day_entries with that date. "இன்னிக்கு மொத்தம் எவ்வளவு வித்தோம் / எவ்வளவு வந்துச்சு?" = day_summary with that date (no customer needed). Never answer the question yourself: only fill intent, info_type, customer and date.',
    'Corrections: "இல்ல, வெள்ளை 25" means white_kg 25. "சிவப்பு வேண்டாம்" means red_kg 0.',
    'Customer: choose customer_id ONLY from the list. Names in the list may be written in English letters while he speaks Tamil: match by sound (குமார் = Kumar). If several fit, put their ids in customer_candidates. If none fits, set customer_heard to the name you heard.',
    'Short answers: if the app asked about "red", a bare number is red_kg; "white" -> white_kg; "money" -> money_received; "date" -> date; "customer" -> the name. "இல்லை" to red/white means 0.',
    'New person: if he says a name that is not in the list, put it in customer_heard (in the letters he used).',
    'Dates must be YYYY-MM-DD. Money is in rupees.'
  ].join('\n');

  V.buildPrompt = function (ctx, s, stage, transcript) {
    var days = [];
    for (var i = 0; i < 8; i++) {
      var d = Core.addDays(ctx.today, -i), w = Core.weekday(d);
      days.push(d + ' ' + w.en + ' (' + w.ta + ')' + (i === 0 ? ' = today' : i === 1 ? ' = yesterday' : ''));
    }
    var custs = (ctx.customers || []).slice(0, 400).map(function (c) { return c.id + ' | ' + c.name + ' | ' + c.place; });
    var known = {
      customer: s.customerId ? custName(ctx, s.customerId) : null, date: s.date, red_kg: s.red, white_kg: s.white, money_received: s.received
    };
    return [
      'Today: ' + ctx.today + '. Recent days:', days.join('\n'), '',
      'Customers (id | name | village):', custs.join('\n') || '(none)', '',
      'Already known: ' + JSON.stringify(known),
      'The app just asked about: ' + (stage || 'start'),
      'He said: "' + String(transcript).replace(/"/g, "'") + '"'
    ].join('\n');
  };

  V.SCHEMA = {
    type: 'OBJECT',
    properties: {
      intent: { type: 'STRING', enum: ['sale', 'payment', 'balance', 'info', 'cancel', 'unclear', 'other'] },
      info_type: { type: 'STRING', enum: ['balance', 'last_entry', 'day_entries', 'day_summary', 'none'], nullable: true },
      customer_id: { type: 'STRING', nullable: true },
      customer_candidates: { type: 'ARRAY', items: { type: 'STRING' } },
      customer_heard: { type: 'STRING', nullable: true },
      date: { type: 'STRING', nullable: true },
      red_kg: { type: 'NUMBER', nullable: true },
      white_kg: { type: 'NUMBER', nullable: true },
      money_received: { type: 'NUMBER', nullable: true },
      nothing_paid: { type: 'BOOLEAN' }
    },
    required: ['intent']
  };

  /**
   * Words for Whisper to expect: guava words, days, yes/no and customer names.
   * Whisper reads only the last ~224 tokens of a prompt, so it is kept short.
   */
  /** Things Whisper "hears" in silence or noise (from video subtitles it learned from). */
  var HALLUCINATIONS = ['நன்றி', 'நன்றி வணக்கம்', 'வணக்கம்', 'thank you', 'thanks for watching', 'thank you for watching', 'subscribe', 'please subscribe',
    'like and subscribe', 'bye', 'you', 'music', 'இசை', 'சப்ஸ்கிரைப்', 'சப்ஸ்க்ரைப்', 'ம்', 'ம்ம்', 'ஹ்ம்', 'ஆ', 'ஓ', 'ஏ', 'அ', '...', 'சரி சரி சரி'];
  function bare(t) { return String(t || '').toLowerCase().replace(/[.,!?'"।…\-–—()\[\]♪]/g, ' ').replace(/\s+/g, ' ').trim(); }
  /**
   * Whisper reply (verbose_json) that is really noise: every piece is probably "no speech",
   * very low confidence, a known made-up line, or just words copied from the hint prompt.
   */
  V.isNoiseResult = function (data, hint) {
    var t = bare(data && data.text);
    if (!t) return true;
    if (HALLUCINATIONS.indexOf(t) >= 0) return true;
    var segs = (data && data.segments) || [];
    if (segs.length) {
      if (segs.every(function (s) { return (s.no_speech_prob || 0) > 0.6; })) return true;
      var lp = segs.reduce(function (a, s) { return a + (s.avg_logprob || 0); }, 0) / segs.length;
      if (lp < -1.1 && t.length < 12) return true;
    }
    if (hint) {                                     // only prompt words, e.g. "சிவப்பு கொய்யா, வெள்ளை கொய்யா"
      var hw = bare(hint).split(' '), ws = t.split(' ');
      if (ws.length >= 3 && ws.every(function (w) { return hw.indexOf(w) >= 0; })) return true;
    }
    return false;
  };
  /** A reply that cannot be a person's name (yes / no words, fillers, noise). */
  V.notAName = function (text) {
    var t = bare(text);
    if (!t || t.length < 2) return true;
    if (HALLUCINATIONS.indexOf(t) >= 0) return true;
    if (V.classifyReply(text) !== 'other') return true;
    var ws = t.split(' ');
    var FILL = ['சரி', 'ஆமா', 'ஆம்', 'இல்லை', 'இல்ல', 'ok', 'okay', 'ஓகே', 'யெஸ்', 'yes', 'no', 'நோ', 'என்ன', 'ஏன்', 'அப்படியா', 'ம்', 'ஹலோ', 'hello', 'சொல்லுங்க', 'சொல்லு', 'கொய்யா', 'guava', 'பணம்', 'money', 'இன்னிக்கு', 'நேத்து', 'today', 'yesterday'];
    return ws.every(function (w) { return FILL.indexOf(w) >= 0 || /^\d+$/.test(w); });
  };

  V.hintWords = function (ctx) {
    // NOTE: no "சரி / ஆமா / இல்லை" here - on a noisy, silent recording Whisper tends to "hear" words from
    // the prompt, and a made-up "சரி" was taken as a reply / a name.
    var base = 'சிவப்பு கொய்யா, வெள்ளை கொய்யா, கிலோ, ரூபாய், இன்னிக்கு, நேத்து, கொடுத்தாங்க.';
    var names = [], seen = {};
    (ctx.customers || []).forEach(function (c) {
      [c.name, c.place].forEach(function (n) { n = String(n || '').trim(); if (n && !seen[n]) { seen[n] = 1; names.push(n); } });
    });
    var out = base, i = 0;
    while (i < names.length && (out + ' ' + names[i]).length < 600) { out += (i ? ', ' : ' ') + names[i]; i++; }
    return out;
  };

  // ----------------------------------------------------------- AI help for the step-by-step screens
  V.WIZ_SYSTEM = [
    'You help a guava farmer near Cuddalore, Tamil Nadu. He speaks colloquial village Tamil, sometimes with English words and English numbers. The text is speech-to-text and may contain mistakes.',
    'The app asks ONE thing at a time ("step"). Return ONLY facts he really said. Never guess numbers or names. Leave fields null when not said. Do not calculate money.',
    'Customer: choose customer_id ONLY from the list, matching by sound (Tamil speech vs English letters: குமார் = Kumar). Several possible -> customer_candidates. None -> customer_heard (the name as he said it).',
    'Dates: YYYY-MM-DD, today or earlier. இன்னிக்கு = today, நேத்து = yesterday, முந்தாநேத்து = 2 days ago, "நவம்பர் 24" = most recent 24 November.',
    'Guava: சிவப்பு / செவப்பு / ரெட் = red. வெள்ளை / வெள்ளக்காய் / வைட் = white. Money words: பணம், காசு, ரூபாய், கொடுத்தான், தந்தான்.',
    'Corrections (step "fix"): find the customer, the date of the wrong entry, which part is wrong (field: red / white / money) and the correct number (new_value). If he says both "500 இல்ல 400", old_value is 500 and new_value is 400. Example: "ராமு நவம்பர் 4 அன்னைக்கு காசு தந்தான், அதை சரி பண்ணு" -> customer ramu, date 4 Nov, field money, new_value null.',
    'Questions (step "ask"): question_type balance ("பாக்கி எவ்வளவு"), last_entry ("கடைசியா என்ன"), day_entries (a customer on a day), day_summary (all sales of a day), change_request (he wants to correct something).',
    'answer_yes_no: "yes" for ஆமா / சரி / ஓகே, "no" for இல்லை / வேண்டாம், else "none".'
  ].join('\n');
  V.WIZ_SCHEMA = {
    type: 'OBJECT',
    properties: {
      customer_id: { type: 'STRING', nullable: true },
      customer_candidates: { type: 'ARRAY', items: { type: 'STRING' } },
      customer_heard: { type: 'STRING', nullable: true },
      date: { type: 'STRING', nullable: true },
      red_kg: { type: 'NUMBER', nullable: true },
      white_kg: { type: 'NUMBER', nullable: true },
      amount: { type: 'NUMBER', nullable: true },
      field: { type: 'STRING', enum: ['red', 'white', 'money', 'none'], nullable: true },
      new_value: { type: 'NUMBER', nullable: true },
      old_value: { type: 'NUMBER', nullable: true },
      answer_yes_no: { type: 'STRING', enum: ['yes', 'no', 'none'], nullable: true },
      question_type: { type: 'STRING', enum: ['balance', 'last_entry', 'day_entries', 'day_summary', 'change_request', 'none'], nullable: true }
    }
  };
  V.buildWizPrompt = function (ctx, stepName, text, known) {
    var days = [];
    for (var i = 0; i < 8; i++) { var d = Core.addDays(ctx.today, -i), w = Core.weekday(d); days.push(d + ' ' + w.en); }
    var custs = (ctx.customers || []).slice(0, 400).map(function (c) { return c.id + ' | ' + c.name + ' | ' + c.place; });
    return ['Today: ' + ctx.today + '. Recent days: ' + days.join(', '), '', 'Customers (id | name | village):', custs.join('\n') || '(none)', '',
      'Already known: ' + JSON.stringify(known || {}), 'Step: ' + stepName, 'He said: "' + String(text).replace(/"/g, "'") + '"'].join('\n');
  };
  /** Check an AI reply against the real lists: unknown ids, future dates and silly numbers are dropped. */
  V.cleanWiz = function (a, ctx) {
    a = a || {};
    var ids = {}; (ctx.customers || []).forEach(function (c) { ids[c.id] = 1; });
    var out = {};
    if (a.customer_id && ids[a.customer_id]) out.customerId = a.customer_id;
    var cands = (a.customer_candidates || []).filter(function (id) { return ids[id]; });
    if (cands.length) out.candidates = cands.slice(0, 6);
    if (a.customer_heard) out.heard = String(a.customer_heard).slice(0, 60);
    if (a.date && Core.isDateStr(a.date) && a.date <= ctx.today && a.date >= Core.addDays(ctx.today, -400)) out.date = a.date;
    function num(x, max) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= max ? x : undefined; }
    var r = num(a.red_kg, MAX_KG), w = num(a.white_kg, MAX_KG), m = num(a.amount, MAX_RUPEES), nv = num(a.new_value, MAX_RUPEES), ov = num(a.old_value, MAX_RUPEES);
    if (r !== undefined) out.red = r; if (w !== undefined) out.white = w; if (m !== undefined) out.amount = m;
    if (nv !== undefined) out.newValue = nv; if (ov !== undefined) out.oldValue = ov;
    if (a.field && a.field !== 'none') out.field = a.field;
    if (a.answer_yes_no && a.answer_yes_no !== 'none') out.yesNo = a.answer_yes_no;
    if (a.question_type && a.question_type !== 'none') out.question = a.question_type;
    return out;
  };

  /** Same as SCHEMA plus what he said, for recorded voice. */
  V.SCHEMA_AUDIO = JSON.parse(JSON.stringify(V.SCHEMA));
  V.SCHEMA_AUDIO.properties.heard_text = { type: 'STRING' };
  V.SCHEMA_AUDIO.required = ['heard_text', 'intent'];

  if (typeof module !== 'undefined' && module.exports) module.exports = V;
  else { root.GFB = root.GFB || {}; root.GFB.VoiceCore = V; }
})(typeof window !== 'undefined' ? window : globalThis);
