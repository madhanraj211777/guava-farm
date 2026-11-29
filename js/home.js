/* GUAVA FARM - home.js
 * Home: a greeting and the big jobs, in the order he does them:
 *   1 new person  2 guava sold  3 money received  4 correct a mistake  5 help & ask (chat)  6 accounts
 * Every job works by voice, tapping or typing. AI voice ON/OFF is right here too.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core;
  var money = Core.formatMoney;

  function job(n, id, cls, icon, en, ta, subEn, subTa, go) {
    return h('button', { type: 'button', class: 'job-btn v2 ' + cls, id: id, onclick: go },
      h('span', { class: 'job-no' }, String(n)),
      h('span', { class: 'job-icon' }, icon),
      h('span', { class: 'job-text' }, h('span', { class: 'job-ta', lang: 'ta' }, ta), h('span', { class: 'job-en', lang: 'en' }, en),
        subTa ? h('span', { class: 'job-sub' }, bi(subEn, subTa)) : null),
      h('span', { class: 'job-go', 'aria-hidden': 'true' }, '›'));
  }
  function greeting() {
    var hr = new Date().getHours();
    if (hr < 12) return ['Good morning', 'காலை வணக்கம்'];
    if (hr < 17) return ['Good afternoon', 'மதிய வணக்கம்'];
    return ['Good evening', 'மாலை வணக்கம்'];
  }

  function view(root) {
    var cfg = window.GFB_CONFIG || {};
    var g = greeting();
    var rateLine = h('div', { class: 'hb-rates', id: 'home-rates' });
    var alerts = h('div', { class: 'alerts' });
    var today = h('div', { class: 'today-strip', id: 'today-strip' });
    var vt = h('button', { type: 'button', class: 'voice-toggle big', id: 'home-voice' });
    var voiceOn = true;
    var status = h('div', { class: 'status-row', id: 'home-status' });
    function paintVt() {
      GFB.clear(vt);
      vt.className = 'voice-toggle big' + (voiceOn ? ' on' : '');
      vt.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
      vt.appendChild(h('span', { class: 'vt-knob' }, voiceOn ? '🔊' : '🔇'));
      vt.appendChild(voiceOn ? bi('AI VOICE ON – tap to turn off', 'AI குரல் ON – நிறுத்த தொடுங்க') : bi('AI VOICE OFF – tap to turn on', 'AI குரல் OFF – போட தொடுங்க'));
    }
    vt.addEventListener('click', function () {
      voiceOn = !voiceOn; GFB.AI.setVoiceOn(voiceOn); paintVt();
      if (voiceOn) GFB.AI.speak('AI குரல் போட்டாச்சு.'); else GFB.AI.stopSpeaking();
    });

    root.appendChild(h('div', { class: 'screen home-screen v2' },
      h('div', { class: 'hero' },
        h('img', { class: 'hero-img', src: 'assets/img/farm-hero.svg', alt: '' }),
        h('div', { class: 'hero-text' },
          h('div', { class: 'hello-hi', lang: 'ta' }, g[1] + ' 🙏'),
          h('div', { class: 'hello-name', lang: 'ta' }, cfg.ownerNameTa || ''),
          h('div', { class: 'hello-en', lang: 'en' }, g[0] + ' ' + (cfg.ownerNameEn || '')),
          h('div', { class: 'hello-app' }, '🌳 ', bi('Guava Farm', 'என் கொய்யா தோட்டம்')))),
      today,
      alerts,
      status,
      vt,
      h('div', { class: 'jobs' },
        job(1, 'job-new', 'new', '➕', 'NEW PERSON', 'புதிய ஆள் சேர்', 'Name → village → old balance', 'பேரு → ஊர் → பழைய பாக்கி', function () { GFB.go('do/new'); }),
        job(2, 'job-sale', 'sale', '🛒', 'GUAVA SOLD', 'கொய்யா கொடுத்தேன்', 'Name → day → red / white kg → money', 'பேரு → நாள் → கிலோ → பணம்', function () { GFB.go('do/sale'); }),
        job(3, 'job-pay', 'pay', '💰', 'MONEY RECEIVED', 'பணம் வாங்கினேன்', 'Name → day → amount', 'பேரு → நாள் → எவ்வளவு', function () { GFB.go('do/pay'); }),
        job(4, 'job-fix', 'fix', '✏', 'CORRECT A MISTAKE', 'தவறு திருத்து', 'Say what is wrong', 'என்ன தவறுன்னு சொல்லுங்க', function () { GFB.go('do/fix'); }),
        job(5, 'job-ask', 'ask', '💬', 'HELP & ASK', 'உதவி & கேள்வி', 'Balances, totals, how to use – like a chat', 'பாக்கி, மொத்தம், எப்படி செய்வது – கேளுங்க', function () { GFB.go('chat'); }),
        job(6, 'job-cust', 'cust', '👥', 'ACCOUNTS', 'கணக்கு பார்', 'Each person: when, how much, balance', 'ஒவ்வொருவரின் முழு விவரம்', function () { GFB.go('customers'); })),
      h('div', { class: 'home-row' },
        h('button', { type: 'button', class: 'home-small', id: 'btn-todays-rate', onclick: function () { GFB.go('rates'); } }, h('span', { class: 'hs-icon' }, '🏷'), bi("TODAY'S RATE", 'இன்றைய விலை'), rateLine),
        h('button', { type: 'button', class: 'home-small help', id: 'btn-help', onclick: function () { GFB.go('help'); } }, h('span', { class: 'hs-icon' }, '📺'), bi('HOW TO USE', 'எப்படி பயன்படுத்துவது?'))),
      h('div', { class: 'home-row' },
        h('button', { type: 'button', class: 'home-small guava', id: 'btn-guava', onclick: function () { GFB.go('guava'); } }, h('span', { class: 'hs-icon' }, '🌳'), bi('ABOUT GUAVA', 'கொய்யா பற்றி')),
        h('button', { type: 'button', class: 'home-small market', id: 'btn-market', onclick: function () { GFB.go('market'); } }, h('span', { class: 'hs-icon' }, '📈'), bi('MARKET PRICE', 'சந்தை விலை'))),
      h('button', { type: 'button', class: 'home-small wide log', id: 'btn-today-log', onclick: function () { GFB.go('notebook'); } }, h('span', { class: 'hs-icon' }, '📒'), bi("TODAY'S LOG – who bought, who paid", 'இன்றைய பதிவு – யார் வாங்கினாங்க, யார் கொடுத்தாங்க')),
      h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'btn-more', onclick: function () { GFB.go('settings'); } },
        '💾 ', bi('BACKUP & MORE', 'காப்புப் பிரதி & மற்றவை'))));

    return Promise.all([GFB.Data.load(), GFB.Backup.lastBackup(), GFB.Demo.count(), GFB.AI.getVoiceOn()]).then(function (r) {
      var d = r[0], last = r[1], demo = r[2];
      voiceOn = r[3] !== false; paintVt();
      rateLine.appendChild(h('span', { class: 'hb-rate red' }, h('span', { class: 'dot red' }), h('b', null, money(d.price.red))));
      rateLine.appendChild(h('span', { class: 'hb-rate white' }, h('span', { class: 'dot white' }), h('b', null, money(d.price.white))));
      // today at a glance
      var S = Core.summarize(d.snap, Core.today(), Core.today());
      today.appendChild(h('div', { class: 'ts-item' }, h('span', { class: 'ts-ic' }, '🔴'), h('b', null, Core.formatKg(S.redGrams)), h('small', null, 'KG')));
      today.appendChild(h('div', { class: 'ts-item' }, h('span', { class: 'ts-ic' }, '⚪'), h('b', null, Core.formatKg(S.whiteGrams)), h('small', null, 'KG')));
      today.appendChild(h('div', { class: 'ts-item' }, h('span', { class: 'ts-ic' }, '💰'), h('b', null, money(S.collected)), h('small', null, GFB.plain('received', 'வந்தது'))));
      today.appendChild(h('div', { class: 'ts-item owe' }, h('span', { class: 'ts-ic' }, '🧾'), h('b', null, money(d.ledger.totals.outstanding)), h('small', null, GFB.plain('all balance', 'மொத்த பாக்கி'))));
      today.insertBefore(h('div', { class: 'ts-title' }, bi('Today', 'இன்று')), today.firstChild);
      // ☁ backup status, always visible (backup is the most important thing)
      GFB.Cloud.status().then(function (cs) {
        var ok = cs.auth && cs.lastAt && Date.now() - cs.lastAt < 2 * 86400000;
        status.appendChild(h('button', { type: 'button', class: 'st-chip ' + (ok ? 'ok' : 'bad'), id: 'home-cloud', onclick: function () { GFB.go('settings'); } },
          ok ? '☁✔ ' : '☁✖ ', ok ? bi('Backup: ' + Core.formatDate(Core.localDate(cs.lastAt)), 'காப்பு: ' + (Core.localDate(cs.lastAt) === Core.today() ? 'இன்று' : Core.formatDate(Core.localDate(cs.lastAt))))
            : cs.ready && cs.auth ? bi('Backup waiting for internet', 'காப்பு – இணையம் வேண்டும்') : bi('Cloud backup is OFF – tap', 'மேக காப்பு இல்லை – தொடுங்க')));
        if (!d.snap.customers.length && cs.ready) {
          alerts.appendChild(h('button', { type: 'button', class: 'alert info big', id: 'cloud-bringback', onclick: function () { GFB.go('settings'); } }, '♻ ',
            bi('Records gone? Bring them back from the cloud backup', 'கணக்கு அழிஞ்சு போச்சா? மேக காப்பிலிருந்து திரும்ப கொண்டு வாங்க')));
        }
      });
      if (GFB.AI.noVoice) status.appendChild(h('button', { type: 'button', class: 'st-chip bad', id: 'home-novoice', onclick: function () { GFB.go('settings'); } }, '🔇 ', bi('No Tamil voice – tap to fix', 'தமிழ் குரல் இல்லை – தொடுங்க')));
      var daysSince = last ? Math.floor((Date.now() - last) / 86400000) : null;
      if (d.snap.customers.length && (last === null || daysSince >= 7) && !GFB.Cloud.ready()) {
        alerts.appendChild(h('button', { type: 'button', class: 'alert bad', id: 'backup-reminder', onclick: function () { GFB.go('settings'); } }, '💾 ',
          last === null ? bi('Please take a backup', 'காப்பு எடுக்கவும்') : bi('Last backup ' + daysSince + ' days ago. Please take a backup.', 'கடைசி காப்பு ' + daysSince + ' நாள் முன். காப்பு எடுக்கவும்.')));
      }
      if (demo > 0) {
        alerts.appendChild(h('button', { type: 'button', class: 'alert info', id: 'demo-banner', onclick: function () { GFB.go('settings'); } }, '🧪 ',
          bi('Sample customers are shown. Remove them before real use.', 'மாதிரி வாடிக்கையாளர்கள் உள்ளனர். உண்மை பயன்பாட்டிற்கு முன் நீக்கவும்.')));
      }
      if (!d.snap.customers.length) {
        alerts.appendChild(h('button', { type: 'button', class: 'alert info', id: 'first-help', onclick: function () { GFB.go('help'); } }, '📺 ',
          bi('New here? Tap to watch how to use the app.', 'புதுசா? ஆப் எப்படி பயன்படுத்துவது — தொட்டு பாருங்க.')));
      }
    });
  }

  GFB.Home = { view: view };
})();
