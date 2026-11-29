/* GUAVA FARM - language.js
 * Every visible label has Tamil + English. Language mode (both / Tamil only / English only)
 * is applied with a CSS class on <body>, so nothing needs re-rendering.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h;

  /** Bilingual label node: Tamil (main) + English (small). */
  function bi(en, ta, cls) {
    return h('span', { class: 'bi ' + (cls || '') },
      h('span', { class: 'ta', lang: 'ta' }, ta),
      h('span', { class: 'en', lang: 'en' }, en));
  }

  var L = {
    appName: ['Guava Farm', 'என் கொய்யா தோட்டம்'],
    subtitle: ['Simple account book', 'எளிய கணக்கு புத்தகம்'],
    home: ['Home', 'முகப்பு'], back: ['Back', 'பின்'],
    newSale: ['New Sale', 'புதிய விற்பனை'],
    customers: ['Customers', 'வாடிக்கையாளர்கள்'],
    customer: ['Customer', 'வாடிக்கையாளர்'],
    pending: ['Pending Payments', 'பாக்கி பணம்'],
    notebook: ['Daily Notebook', 'தினசரி கணக்கு'],
    priceSettings: ['Price Settings', 'விலை அமைப்பு'],
    reports: ['Reports', 'அறிக்கைகள்'],
    settings: ['Settings & Backup', 'அமைப்பு & காப்புப் பிரதி'],
    collect: ['Collect Payment', 'பணம் வசூல்'],
    white: ['White Guava', 'வெள்ளை கொய்யா'],
    red: ['Red Guava', 'சிவப்பு கொய்யா'],
    perKg: ['per kg', 'ஒரு கிலோ'],
    kg: ['kg', 'கிலோ'],
    save: ['SAVE', 'சேமிக்க'],
    cancel: ['Cancel', 'வேண்டாம்'],
    edit: ['Edit', 'திருத்து'],
    yes: ['Yes', 'ஆம்'], no: ['No', 'இல்லை'], ok: ['OK', 'சரி'],
    name: ['Name', 'பெயர்'], place: ['Place / Village', 'ஊர்'],
    phone: ['Phone (optional)', 'தொலைபேசி (விருப்பம்)'],
    balance: ['Balance', 'பாக்கி'],
    prevBalance: ['Previous balance', 'முந்தைய பாக்கி'],
    received: ['Amount Received', 'பெற்ற தொகை'],
    total: ['Total', 'மொத்தம்'],
    today: ['Today', 'இன்று'], yesterday: ['Yesterday', 'நேற்று'],
    thisWeek: ['This week', 'இந்த வாரம்'], thisMonth: ['This month', 'இந்த மாதம்'],
    custom: ['Pick dates', 'தேதி தேர்வு'],
    from: ['From', 'முதல்'], to: ['To', 'வரை'],
    date: ['Date', 'தேதி'], time: ['Time', 'நேரம்'],
    search: ['Search', 'தேடு'],
    cash: ['Cash', 'ரொக்கம்'], upi: ['UPI', 'UPI'], other: ['Other', 'மற்றவை'],
    advance: ['Advance', 'முன்பணம்'],
    sale: ['Sale', 'விற்பனை'], payment: ['Payment', 'பணம்'],
    notes: ['Note (optional)', 'குறிப்பு (விருப்பம்)'],
    cancelled: ['Cancelled', 'ரத்து செய்யப்பட்டது'],
    offline: ['No internet – app works offline', 'இணையம் இல்லை – ஆப் வேலை செய்யும்'],
    close: ['Close', 'மூடு'],
    price: ['Price', 'விலை'],
    weight: ['Weight (kg)', 'எடை (கிலோ)'],
    noResult: ['Nothing found', 'எதுவும் இல்லை'],
    soldKg: ['Kg sold', 'விற்ற கிலோ'],
    sales: ['Sales', 'விற்பனை'],
    outstanding: ['Total Pending', 'மொத்த பாக்கி']
  };
  GFB.L = L;
  GFB.bi = bi;
  /** Bilingual node by dictionary key. */
  GFB.t = function (key, cls) {
    var p = L[key]; if (!p) { console.warn('missing label', key); return bi(key, key, cls); }
    return bi(p[0], p[1], cls);
  };
  /** Plain text "Tamil / English" (for places where nodes are not possible, e.g. <option>, <title>). */
  GFB.tp = function (key) { var p = L[key]; return p ? p[1] + ' / ' + p[0] : key; };
  GFB.plain = function (en, ta) { return ta + ' / ' + en; };

  /** Bilingual date line: "திங்கள் / Monday". */
  GFB.weekdayBi = function (dateStr) {
    var w = GFB.Core.weekday(dateStr);
    return bi(w.en, w.ta);
  };

  GFB.METHODS = [
    { id: 'cash', key: 'cash', icon: '💵' },
    { id: 'upi', key: 'upi', icon: '📱' },
    { id: 'other', key: 'other', icon: '🔁' }
  ];
  GFB.methodBi = function (id) { return GFB.t(id === 'upi' ? 'upi' : id === 'other' ? 'other' : 'cash'); };
  GFB.methodText = function (id) { return GFB.tp(id === 'upi' ? 'upi' : id === 'other' ? 'other' : 'cash'); };
  GFB.typeBi = function (type) { return GFB.t(type === 'red' ? 'red' : 'white'); };
  GFB.typeText = function (type) { return type === 'red' ? 'Red guava / சிவப்பு கொய்யா' : 'White guava / வெள்ளை கொய்யா'; };

  // Language mode: 'both' | 'ta' | 'en'
  GFB.applyLanguageMode = function (mode) {
    document.body.classList.remove('lang-both', 'lang-ta', 'lang-en');
    document.body.classList.add('lang-' + (mode || 'both'));
  };
})();
