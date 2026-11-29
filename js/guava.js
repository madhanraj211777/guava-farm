/* GUAVA FARM - guava.js
 *  - 🌳 கொய்யா பற்றி: everything about guava in simple Tamil, to read (or hear) in free time.
 *    General farm knowledge - for his own field, the local agriculture office / KVK gives the exact advice.
 *  - 📈 சந்தை விலை: today's guava prices in mandis (markets), from the Government of India's free
 *    "Agmarknet" data (api.data.gov.in). The market data does not separate red / white guava,
 *    so his own red / white rate is shown next to it.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;

  // [icon, title, english title, colour, paragraphs / bullet lists]
  var INFO = [
    ['🌳', 'கொய்யா – ஒரு அறிமுகம்', 'About guava', 'green', [
      'கொய்யாவின் அறிவியல் பெயர் சிடியம் குவாஜவா (Psidium guajava). இது வெப்ப மண்டல பழம். மலிவாகவும் நிறைய சத்தோடும் கிடைப்பதால் இதை "ஏழைகளின் ஆப்பிள்" என்று சொல்வார்கள்.',
      'இந்தியாவில் உத்தரப்பிரதேசம், மத்தியப்பிரதேசம், ஆந்திரா, கர்நாடகா, தமிழ்நாடு ஆகிய இடங்களில் அதிகம் விளைகிறது. தமிழ்நாட்டில் திண்டுக்கல், மதுரை, தேனி, கிருஷ்ணகிரி, தருமபுரி, கடலூர், விழுப்புரம் பகுதிகளில் கொய்யா தோட்டங்கள் அதிகம்.',
      'கொய்யா மரம் வறட்சியையும் ஓரளவு தாங்கும். நல்ல பராமரிப்பு இருந்தால் 25–30 வருடம் வரை காய்க்கும்.'
    ]],
    ['💪', 'கொய்யா சாப்பிட்டால் கிடைக்கும் நன்மைகள்', 'Health benefits', 'orange', [
      ['வைட்டமின் C நிறைய: ஒரு கொய்யாவில் ஆரஞ்சு பழத்தை விட சுமார் 3–4 மடங்கு வைட்டமின் C உள்ளது. சளி, காய்ச்சல் வராமல் உடலுக்கு எதிர்ப்பு சக்தி தரும்.',
        'நார்ச்சத்து அதிகம்: செரிமானம் நன்றாக நடக்கும், மலச்சிக்கல் குறையும்.',
        'சர்க்கரை நோய் உள்ளவர்களுக்கும் அளவோடு நல்லது: மெதுவாக செரிக்கும், ரத்த சர்க்கரை திடீரென ஏறாது.',
        'இதயத்துக்கு நல்லது: பொட்டாசியம், நார்ச்சத்து ரத்த அழுத்தம், கொழுப்பு கட்டுப்பட உதவும்.',
        'கண், தோல், பல்: வைட்டமின் A, C, ஆன்டிஆக்ஸிடன்ட் நிறைந்தது.',
        'எடை குறைக்க: குறைந்த கலோரி, வயிறு நிறைந்த உணர்வு தரும்.'],
      'குறிப்பு: இது பொதுவான தகவல். நோய்க்கு மருத்துவரின் ஆலோசனையே முக்கியம். அதிகம் சாப்பிட்டால் (முக்கியமா காய் விதையோடு) சிலருக்கு வயிறு உப்புசம் வரலாம்.'
    ]],
    ['🔴', 'சிவப்பு கொய்யா', 'Red guava', 'red', [
      'உள்ளே சதை இளஞ்சிவப்பு அல்லது சிவப்பு நிறம். மணம் அதிகம், இனிப்பும் நல்லா இருக்கும். ஜூஸ், ஜாம், ஜெல்லி செய்ய மிகவும் விரும்புவார்கள்.',
      'சிவப்பு நிறத்துக்கு காரணம் "லைகோபீன்" என்ற சத்து (தக்காளியில் இருப்பது போல). இது உடலுக்கு நல்ல ஆன்டிஆக்ஸிடன்ட்.',
      ['பிரபலமான சிவப்பு சதை ரகங்கள்: அர்கா கிரண், லலித், ஹிசார் சுர்க்கா, அர்கா ரஷ்மி.',
        'வெளித்தோல் சிவப்பு நிறம் கொண்ட ரகம்: அலகாபாத் சுர்க்கா (ஆப்பிள் கொய்யா).',
        'சந்தையில் பொதுவாக வெள்ளையை விட சிவப்புக்கு கொஞ்சம் அதிக விலை கிடைக்கும்.']
    ]],
    ['⚪', 'வெள்ளை கொய்யா', 'White guava', 'white', [
      'உள்ளே சதை வெள்ளை நிறம். சுவை இனிப்பு, கடிக்க கொஞ்சம் மொறுமொறுப்பு. நேரடியாக சாப்பிட அதிகம் விற்பனையாகும்.',
      ['லக்னோ-49 (சர்தார்): இந்தியாவில் அதிகம் பயிரிடப்படும் ரகம். பெரிய பழம், நல்ல மகசூல்.',
        'அலகாபாத் சஃபேடா: வழவழப்பான தோல், மிக நல்ல சுவை.',
        'அர்கா அமுல்யா, ஸ்வேதா: நல்ல மகசூல் தரும் ரகங்கள்.',
        'வெள்ளை கொய்யா நீண்ட நாள் கெடாமல் இருக்கும், தூரத்து சந்தைக்கு அனுப்ப ஏற்றது.']
    ]],
    ['🌱', 'கொய்யா சாகுபடி – எப்படி பயிரிடுவது', 'How to grow guava', 'green', [
      ['மண்: தண்ணீர் தேங்காத, வடிகால் நல்ல மண் வேண்டும். செம்மண், வண்டல் மண் நல்லது. தண்ணீர் தேங்கினால் வேர் அழுகும், வாடல் நோய் வரும்.',
        'நடவு காலம்: பொதுவாக ஜூன் – டிசம்பர் (மழைக்காலம்). பாசன வசதி இருந்தால் எப்போதும் நடலாம்.',
        'கன்று: ஒட்டு கன்று அல்லது பதியன் கன்று (layering) நல்லது. விதைக் கன்றில் காய் ஒரே மாதிரி வராது.',
        'குழி: 60 × 60 × 60 செ.மீ குழி எடுத்து, மேல் மண்ணோடு 10–20 கிலோ மக்கிய தொழு உரம் கலந்து நிரப்பவும்.',
        'இடைவெளி: சாதாரண நடவு 6 × 6 மீட்டர் (ஏக்கருக்கு சுமார் 110 மரம்). அடர் நடவு 3 × 3 மீட்டர் அல்லது 3 × 1.5 மீட்டர் – அதிக மரம், அதிக மகசூல், ஆனால் அடிக்கடி கவாத்து வேண்டும்.',
        'பாசனம்: இளம் கன்றுக்கு வாரம் 1–2 தடவை. சொட்டு நீர் பாசனம் தண்ணீரையும் உரத்தையும் மிச்சப்படுத்தும். பூக்கும் போதும் காய் பருக்கும் போதும் தண்ணீர் குறையக்கூடாது.',
        'காய்ப்பு: ஒட்டு கன்று 2–3 வருடத்தில் காய்க்கத் தொடங்கும். 5–6 வருடத்தில் நல்ல மகசூல்.']
    ]],
    ['✂', 'கவாத்து (கிளை வெட்டுதல்) & பருவம்', 'Pruning and seasons', 'green', [
      'கொய்யா புதிய கிளைகளில்தான் பூக்கும், காய்க்கும். அதனால் அறுவடை முடிந்ததும் காய்ந்த, நோய் வந்த, குறுக்கே போகும் கிளைகளை வெட்டி விட வேண்டும். மரத்தின் உள்ளே வெயில் படும்படி திறந்து வைக்கவும்.',
      'வருடத்துக்கு இரண்டு முக்கிய அறுவடை: மழைக்கால பயிர் (ஜூலை – செப்டம்பர்) மற்றும் குளிர்கால பயிர் (நவம்பர் – பிப்ரவரி). குளிர்கால கொய்யா சுவையும் தரமும் அதிகம், விலையும் நல்லா கிடைக்கும்.',
      'பூ வந்து சுமார் 4–5 மாதத்தில் பழம் பறிக்கலாம்.'
    ]],
    ['🧪', 'உரம் (பொதுவான அளவு)', 'Manure and fertiliser', 'brown', [
      ['ஒவ்வொரு வருடமும் மரத்துக்கு மக்கிய தொழு உரம் கொடுக்கவும்: முதல் வருடம் 10 கிலோ, ஒவ்வொரு வருடமும் கூட்டி, வளர்ந்த மரத்துக்கு 40–50 கிலோ.',
        'தழை (N), மணி (P), சாம்பல் (K) சத்து மரத்தின் வயதுக்கு ஏற்ப, இரண்டு தடவையாக (மழைக்கு முன், பின்) மரத்தைச் சுற்றி வட்டமாக இடவும்.',
        'துத்தநாகம் (zinc), போரான் குறைவு இருந்தால் இலை சிறுத்து, காய் வெடிக்கும் – நுண்ணூட்டக் கலவை தெளிக்கலாம்.',
        'உங்க மண்ணுக்கு சரியான அளவு அறிய: மண் பரிசோதனை செய்து, வேளாண்மை அலுவலகம் / கிருஷி விஞ்ஞான கேந்திரா (KVK) ஆலோசனை கேளுங்க.']
    ]],
    ['🐛', 'பூச்சி & நோய் – கவனிக்க வேண்டியவை', 'Pests and diseases', 'red', [
      ['பழ ஈ (Fruit fly): பழத்துக்குள் புழு வரும். விழுந்த, அழுகிய பழங்களை எடுத்து புதைக்கவும். இனக்கவர்ச்சி பொறி (மெத்தில் யூஜினால் பொறி) ஏக்கருக்கு 5–6 வைக்கலாம்.',
        'தேயிலைக் கொசு (Tea mosquito bug): காய், இளம் தளிரில் கருப்பு புள்ளி வரும்.',
        'மாவுப்பூச்சி (Mealy bug): வெள்ளை பஞ்சு போல ஒட்டியிருக்கும். களைகளை சுத்தமாக வைக்கவும்.',
        'வாடல் நோய் (Wilt): இலை மஞ்சளாகி, மரம் வாடும். தண்ணீர் தேங்க விடாதீர்கள். டிரைக்கோடெர்மா போன்ற உயிர் உரங்கள் உதவும்.',
        'பழ அழுகல் / ஆந்த்ராக்னோஸ்: பழத்தில் கருப்பு குழிவான புள்ளி. நோய் வந்த பழங்களை அகற்றவும்.',
        'மருந்து தெளிக்கும் முன் வேளாண்மை அலுவலர் ஆலோசனை கேளுங்க. அறுவடைக்கு அருகில் மருந்து தெளிக்க வேண்டாம்.']
    ]],
    ['🍃', 'கொய்யா இலையின் பயன்கள்', 'Guava leaf uses', 'green', [
      ['கொய்யா இலை கஷாயம் / தேநீர்: பாரம்பரியமாக வயிற்றுப்போக்கு, செரிமானத்துக்கு பயன்படுத்துவார்கள்.',
        'இளம் இலையை மென்று சாப்பிடுதல் அல்லது இலை கொதித்த தண்ணீரில் வாய் கொப்பளித்தல்: வாய்ப்புண், பல் வலி, ஈறு வீக்கத்துக்கு பாரம்பரிய வைத்தியம்.',
        'இலையில் ஆன்டிஆக்ஸிடன்ட் சத்துகள் உள்ளன. சிலர் சர்க்கரை கட்டுப்பாட்டுக்கும் பயன்படுத்துகிறார்கள்.',
        'உலர்ந்த இலைகளை உரமாக (மக்க வைத்து) பயன்படுத்தலாம்.',
        'குறிப்பு: இவை பாரம்பரிய பழக்கங்கள். மருந்தாக பயன்படுத்தும் முன் மருத்துவரிடம் கேளுங்க.']
    ]],
    ['🧺', 'அறுவடை, தரம் பிரித்தல், விற்பனை', 'Harvest and selling', 'blue', [
      ['பறிக்கும் நேரம்: பச்சை நிறம் மாறி இளம் மஞ்சள்-பச்சை வரும்போது. தூரத்து சந்தைக்கு கொஞ்சம் முன்னாடியே பறிக்கவும்.',
        'காலை குளிர்ச்சியான நேரத்தில் பறிக்கவும். பழம் கீழே விழாமல், அடிபடாமல் கூடையில் வைக்கவும்.',
        'பெரியது, நடுத்தரம், சிறியது என்று தரம் பிரித்தால் நல்ல விலை கிடைக்கும். அடிபட்டதை தனியாக வைக்கவும்.',
        'சேமிப்பு: சாதாரண வெப்பத்தில் 2–4 நாள். குளிர்ந்த இடத்தில் (8–10°C) 2–3 வாரம் வரை.',
        'இந்த ஆப்பில் "சந்தை விலை" பார்த்து, இன்றைய விலையை முடிவு செய்யலாம்.']
    ]],
    ['💡', 'சுவையான தகவல்கள்', 'Interesting facts', 'purple', [
      ['கொய்யா முதலில் தென் அமெரிக்காவிலிருந்து வந்தது. 17-ஆம் நூற்றாண்டில் போர்த்துகீசியர்கள் இந்தியாவுக்கு கொண்டு வந்தார்கள்.',
        'கொய்யா விதையும் சாப்பிடக்கூடியது, நார்ச்சத்து நிறைந்தது.',
        'கொய்யா மரக்கட்டை உறுதியானது – கருவிகளின் கைப்பிடி செய்ய பயன்படும்.',
        'கொய்யாவில் இருந்து ஜாம், ஜெல்லி, ஜூஸ், மிட்டாய் (கொய்யா சீஸ்) செய்து கூடுதல் லாபம் பார்க்கலாம்.']
    ]]
  ];

  function speakable(sec) {
    var out = [sec[1] + '.'];
    sec[4].forEach(function (p) { if (Array.isArray(p)) p.forEach(function (x) { out.push(x); }); else out.push(p); });
    return out.join(' ');
  }

  // ------------------------------------------------------------ SCREEN: about guava
  function viewInfo(root) {
    var box = h('div', { class: 'screen info-screen' });
    root.appendChild(box);
    box.appendChild(h('div', { class: 'info-hero' },
      h('img', { src: 'assets/img/farm-hero.svg', alt: '' }),
      h('div', { class: 'ih-text' }, h('div', { class: 'ih-ta' }, 'கொய்யா – முழு தகவல்'), h('div', { class: 'ih-en' }, 'All about guava – tap a topic, or 🔊 to hear it'))));
    box.appendChild(h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'go-market', onclick: function () { GFB.go('market'); } }, '📈 ', bi("TODAY'S MARKET PRICE", 'இன்றைய சந்தை விலை')));
    INFO.forEach(function (sec, i) {
      var body = h('div', { class: 'info-body' });
      sec[4].forEach(function (p) {
        if (Array.isArray(p)) body.appendChild(h('ul', null, p.map(function (x) { return h('li', null, x); })));
        else body.appendChild(h('p', null, p));
      });
      var det = h('details', { class: 'info-card c-' + sec[3], id: 'info-' + i },
        h('summary', null, h('span', { class: 'ic-icon' }, sec[0]), h('span', { class: 'ic-title' }, h('b', null, sec[1]), h('small', null, sec[2])), h('span', { class: 'ic-open' }, '▾')),
        body,
        h('button', { type: 'button', class: 'btn btn-ghost btn-block', onclick: function () { GFB.AI.speak(speakable(sec)); } }, '🔊 ', bi('READ ALOUD', 'சத்தமா படி')));
      if (i === 0) det.open = true;
      box.appendChild(det);
    });
    box.appendChild(h('div', { class: 'muted small center' }, bi('General information. For your own field, ask the agriculture office or KVK.', 'இது பொதுவான தகவல். உங்க தோட்டத்துக்கு வேளாண்மை அலுவலகம் / KVK ஆலோசனை கேளுங்க.')));
    GFB.cleanup = function () { GFB.AI.stopSpeaking(); };
  }

  // ------------------------------------------------------------ market prices (Agmarknet via data.gov.in)
  var RES = '9ef84268-d588-465a-a308-a864a43d0070';
  var SAMPLE_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';   // data.gov.in public sample key (few rows)
  var TA_DIST = { villupuram: 'விழுப்புரம்', chennai: 'சென்னை', cuddalore: 'கடலூர்', salem: 'சேலம்', madurai: 'மதுரை', dindigul: 'திண்டுக்கல்', theni: 'தேனி',
    krishnagiri: 'கிருஷ்ணகிரி', dharmapuri: 'தருமபுரி', coimbatore: 'கோயம்புத்தூர்', erode: 'ஈரோடு', trichy: 'திருச்சி', tiruchirappalli: 'திருச்சி', thanjavur: 'தஞ்சாவூர்',
    vellore: 'வேலூர்', tiruvannamalai: 'திருவண்ணாமலை', kancheepuram: 'காஞ்சிபுரம்', tirunelveli: 'திருநெல்வேலி', kanyakumari: 'கன்னியாகுமரி', namakkal: 'நாமக்கல்',
    karur: 'கரூர்', pudukkottai: 'புதுக்கோட்டை', sivaganga: 'சிவகங்கை', virudhunagar: 'விருதுநகர்', thoothukudi: 'தூத்துக்குடி', tirupur: 'திருப்பூர்', nagapattinam: 'நாகப்பட்டினம்',
    ramanathapuram: 'ராமநாதபுரம்', thiruvallur: 'திருவள்ளூர்', tiruvallur: 'திருவள்ளூர்', ariyalur: 'அரியலூர்', perambalur: 'பெரம்பலூர்', kallakurichi: 'கள்ளக்குறிச்சி', ranipet: 'ராணிப்பேட்டை',
    tenkasi: 'தென்காசி', chengalpattu: 'செங்கல்பட்டு', tirupathur: 'திருப்பத்தூர்', mayiladuthurai: 'மயிலாடுதுறை', tiruvarur: 'திருவாரூர்', nilgiris: 'நீலகிரி', 'the nilgiris': 'நீலகிரி' };
  function distTa(d) { var k = String(d || '').toLowerCase().trim(); return TA_DIST[k] || d; }
  function apiKey() { return GFB.DB.getSetting('dataGovKey', '').then(function (k) { return k || (window.GFB_CONFIG && window.GFB_CONFIG.dataGovKey) || SAMPLE_KEY; }); }
  function fetchPrices(state) {
    return apiKey().then(function (key) {
      var url = 'https://api.data.gov.in/resource/' + RES + '?api-key=' + encodeURIComponent(key) + '&format=json&limit=500&filters%5Bcommodity%5D=Guava' +
        (state ? '&filters%5Bstate%5D=' + encodeURIComponent(state) : '');
      if (navigator.onLine === false) throw new Error('offline');
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('Market data error ' + r.status);
        return r.json();
      }).then(function (j) {
        return (j.records || []).map(function (x) {
          return { state: x.state, district: x.district, market: x.market, variety: x.variety, grade: x.grade, date: x.arrival_date,
            min: +x.min_price || 0, max: +x.max_price || 0, modal: +x.modal_price || 0 };
        });
      });
    });
  }
  /** Rs per quintal (100 kg) -> "₹45 / கிலோ" */
  function perKg(q) { return '₹' + (Math.round(q) / 100).toFixed(q % 100 ? 1 : 0).replace(/\.0$/, ''); }

  function viewMarket(root) {
    var box = h('div', { class: 'screen market-screen' });
    root.appendChild(box);
    var list = h('div', { class: 'list', id: 'market-list' });
    var info = h('div', { class: 'info-box', id: 'market-info' }, '⏳ ', bi('Getting today\'s prices…', 'இன்றைய விலை எடுக்கிறது…'));
    var mine = h('div', { class: 'card my-rate', id: 'my-rate' });
    var state = 'Tamil Nadu';
    var chips = h('div', { class: 'chips', id: 'market-state' },
      [['Tamil Nadu', bi('Tamil Nadu', 'தமிழ்நாடு')], ['', bi('All India', 'இந்தியா முழுவதும்')]].map(function (o) {
        return h('button', { type: 'button', class: 'chip' + (o[0] === state ? ' on' : ''), 'data-state': o[0], onclick: function () {
          state = o[0]; Array.prototype.forEach.call(chips.children, function (c) { c.classList.toggle('on', c.getAttribute('data-state') === state); }); load();
        } }, o[1]);
      }));
    box.appendChild(h('div', { class: 'market-head' }, h('span', { class: 'mh-icon' }, '📈'), h('div', null, h('div', { class: 'mh-ta' }, 'கொய்யா சந்தை விலை'), h('div', { class: 'mh-en' }, 'Guava mandi prices (Govt. Agmarknet)'))));
    box.appendChild(mine);
    box.appendChild(chips);
    box.appendChild(info);
    box.appendChild(list);
    box.appendChild(h('div', { class: 'muted small' }, bi('Prices are per kg (the market reports per 100 kg). The market list does not say red or white. Markets report only on days they trade guava.',
      'விலை ஒரு கிலோவுக்கு (சந்தை 100 கிலோவுக்கு சொல்லும்). சந்தை தகவலில் சிவப்பு / வெள்ளை என்று பிரிக்கப்படவில்லை. கொய்யா வந்த நாள் மட்டும் விலை வரும்.')));
    GFB.Data.load().then(function (d) {
      mine.appendChild(h('div', { class: 'sub-title' }, '🏷 ', bi('Your rate today', 'உங்க இன்றைய விலை')));
      mine.appendChild(h('div', { class: 'my-rates' },
        h('span', { class: 'hb-rate red' }, h('span', { class: 'dot red' }), bi('Red', 'சிவப்பு'), ' ', h('b', null, Core.formatMoney(d.price.red))),
        h('span', { class: 'hb-rate white' }, h('span', { class: 'dot white' }), bi('White', 'வெள்ளை'), ' ', h('b', null, Core.formatMoney(d.price.white)))));
      mine.appendChild(h('button', { type: 'button', class: 'btn btn-small btn-ghost', onclick: function () { GFB.go('rates'); } }, '✏ ', bi('CHANGE MY RATE', 'என் விலையை மாத்து')));
    });
    function paint(rows, cachedAt) {
      GFB.clear(list); GFB.clear(info);
      if (!rows.length) {
        info.className = 'warn-box';
        info.appendChild(bi('No guava price reported today' + (state ? ' in Tamil Nadu' : '') + '. Try "All India", or check again later.', 'இன்னிக்கு ' + (state ? 'தமிழ்நாட்டில் ' : '') + 'கொய்யா விலை வரவில்லை. "இந்தியா முழுவதும்" தொட்டு பாருங்க, அல்லது பிறகு பாருங்க.'));
        return;
      }
      info.className = 'info-box good';
      var dates = rows.map(function (r) { return r.date; }).filter(Boolean);
      info.appendChild(bi(rows.length + ' markets · ' + (dates[0] || ''), rows.length + ' சந்தைகள் · ' + (dates[0] || '')));
      if (cachedAt) info.appendChild(h('div', { class: 'small' }, bi('No internet: last saved prices', 'இணையம் இல்லை: கடைசியா எடுத்த விலை')));
      var near = /villupuram|cuddalore|chennai|kallakurichi|tiruvannamalai|kancheepuram|chengalpattu|puducherry|pondicherry/i;
      function rank(r) { return /cuddalore|villupuram|puducherry|pondicherry/i.test(r.district) ? 2 : near.test(r.district) ? 1 : 0; }    // his own area first
      rows.sort(function (a, b) { return rank(b) - rank(a) || String(a.district).localeCompare(String(b.district)); });
      rows.forEach(function (r) {
        list.appendChild(h('div', { class: 'mkt-card pop' + (near.test(r.district) ? ' near' : '') },
          h('div', { class: 'mk-top' }, h('b', { class: 'mk-dist' }, '📍 ' + distTa(r.district)), h('span', { class: 'mk-market' }, r.market + (r.state && !state ? ' · ' + r.state : ''))),
          h('div', { class: 'mk-prices' },
            h('div', { class: 'mk-p' }, h('small', null, bi('Low', 'குறைந்த')), h('b', null, perKg(r.min))),
            h('div', { class: 'mk-p main' }, h('small', null, bi('Most sold at', 'பெரும்பாலும்')), h('b', null, perKg(r.modal)), h('small', null, '/ கிலோ')),
            h('div', { class: 'mk-p' }, h('small', null, bi('High', 'அதிக')), h('b', null, perKg(r.max)))),
          h('div', { class: 'mk-foot' }, (r.variety && r.variety !== 'Other' ? r.variety + ' · ' : '') + (r.date || ''))));
      });
    }
    function load() {
      GFB.clear(list); GFB.clear(info); info.className = 'info-box'; info.appendChild(bi('Getting today\'s prices…', 'இன்றைய விலை எடுக்கிறது…'));
      var key = 'marketCache:' + (state || 'all');
      fetchPrices(state).then(function (rows) {
        GFB.DB.setSetting(key, { at: Date.now(), rows: rows });
        paint(rows, null);
      }, function (e) {
        GFB.DB.getSetting(key, null).then(function (c) {
          if (c && c.rows) return paint(c.rows, c.at);
          GFB.clear(info); info.className = 'warn-box';
          info.appendChild(bi('Could not get market prices (' + e.message + '). Check the internet.', 'சந்தை விலை கிடைக்கவில்லை. இணையம் பாருங்க.'));
        });
      });
    }
    load();
  }

  GFB.Guava = { viewInfo: viewInfo, viewMarket: viewMarket, INFO: INFO, fetchPrices: fetchPrices };
})();
