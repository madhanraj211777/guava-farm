/* GUAVA FARM - app.js
 * Router with a FIXED back map (BACK always goes to the screen it came from in the app's own
 * order, never unexpectedly to Home), "leave without saving?" guard, offline bar, service worker.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, DB = GFB.DB, UI = GFB.UI;

  GFB.VERSION = '4.0.0';

  // ------------------------------------------------------------------ routes
  var TITLES = {
    customers: ['Customers', 'வாடிக்கையாளர்கள்'],
    customer: ['Customer', 'வாடிக்கையாளர்'],
    buy: ['Add Guava', 'கொய்யா சேர்'],
    pay: ['Money', 'பணம்'],
    history: ['Full History', 'முழு கணக்கு'],
    voice: ['Speak', 'பேசி போடுங்க'],
    rates: ["Today's Rate", 'இன்றைய விலை'],
    settings: ['Backup & More', 'காப்பு & மற்றவை'],
    pending: ['Who owes money', 'பாக்கி பணம்'],
    notebook: ['Daily Notebook', 'தினசரி கணக்கு'],
    reports: ['Reports', 'அறிக்கைகள்'],
    chat: ['Help & Ask', 'உதவி & கேள்வி'],
    help: ['How to use', 'எப்படி பயன்படுத்துவது'],
    guava: ['About guava', 'கொய்யா பற்றி'],
    market: ['Market price', 'சந்தை விலை']
  };
  var DO_TITLES = { sale: ['Guava sold', 'கொய்யா கொடுத்தேன்'], pay: ['Money received', 'பணம் வாங்கினேன்'], fix: ['Correct a mistake', 'தவறு திருத்து'],
    ask: ['Ask', 'கேள்வி கேள்'], new: ['New person', 'புதிய ஆள்'] };
  // old names still work (bookmarks, old links)
  var ALIAS = { sale: 'customers', payment: 'pay', prices: 'rates' };

  function parseHash() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var q = {}, path = raw;
    var i = raw.indexOf('?');
    if (i >= 0) {
      path = raw.slice(0, i);
      raw.slice(i + 1).split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    var segs = path.split('/').filter(Boolean);
    var name = segs[0] || 'home';
    return { name: ALIAS[name] || name, id: segs[1] ? decodeURIComponent(segs[1]) : null, q: q };
  }

  /** The screen BACK leads to. Fixed, so it can never surprise him. */
  function parentOf(route) {
    var c = route.q.c || route.id;
    switch (route.name) {
      case 'customers': return 'home';
      case 'customer': return 'customers';
      case 'buy': case 'pay': return c ? 'customer/' + c : 'customers';
      case 'history': return route.id ? 'customer/' + route.id : 'customers';
      case 'voice': return route.q.c ? 'customer/' + route.q.c : 'home';
      case 'do': return 'home';
      case 'help': return route.id ? 'help' : 'home';
      case 'chat': return 'home';
      case 'market': return 'home';
      case 'guava': return 'home';
      case 'pending': case 'notebook': case 'reports': return 'settings';
      default: return 'home';
    }
  }
  GFB.parentOf = parentOf;

  // ------------------------------------------------------------------ history
  var trail = [];      // trail[i] = hash of history entry i
  var idx = 0;
  var ignorePop = false;

  function currentHash() { return location.hash || '#/home'; }

  GFB.go = function (path, query, opts) {
    var qs = '';
    if (query) qs = '?' + Object.keys(query).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]); }).join('&');
    var target = '#/' + path + qs;
    if (opts && opts.replace) { history.replaceState({ i: idx }, '', target); trail[idx] = target; render(); return; }
    if (currentHash() === target) { render(); return; }
    idx++; trail.length = idx; trail[idx] = target;
    history.pushState({ i: idx }, '', target);
    render();
  };
  GFB.refresh = function () { return render(); };
  /** Change the address shown (e.g. after SAVE) without redrawing the screen. */
  GFB.setUrl = function (path) {
    var target = '#/' + path;
    history.replaceState({ i: idx }, '', target); trail[idx] = target;
  };

  /** A screen can set GFB.guard = {dirty: fn} so that leaving asks first. */
  GFB.guard = null;
  GFB.confirmLeave = function () {
    if (!GFB.guard || !GFB.guard.dirty()) return Promise.resolve(true);
    var msg = GFB.guard.message || bi('Your work is not saved yet.', 'நீங்கள் உள்ளிட்டது இன்னும் சேமிக்கப்படவில்லை.');
    return UI.confirm({
      title: bi('LEAVE WITHOUT SAVING?', 'சேமிக்காமல் வெளியேறவா?'),
      body: h('p', { class: 'lead' }, msg),
      noLabel: bi('STAY', 'இங்கேயே இரு'), yesLabel: bi('LEAVE', 'வெளியேறு'), danger: true
    }).then(function (ok) { if (ok) GFB.guard = null; return ok; });
  };

  GFB.back = function () {
    if (GFB.stepBack && GFB.stepBack()) return;          // inside a step-by-step screen: one step back
    GFB.confirmLeave().then(function (ok) {
      if (!ok) return;
      var parent = parentOf(parseHash());
      var target = '#/' + parent;
      if (idx > 0 && trail[idx - 1] === target) history.back();       // came from there: really step back
      else GFB.go(parent, null, { replace: true });                    // otherwise replace, never pile up screens
    });
  };
  GFB.home = function () {
    GFB.confirmLeave().then(function (ok) { if (ok) GFB.go('home'); });
  };

  function onPop(e) {
    var st = e.state;
    if (ignorePop) { ignorePop = false; if (st && typeof st.i === 'number') idx = st.i; return; }
    if (!st || typeof st.i !== 'number') {                     // address changed by hand: treat as a new step
      idx++; trail.length = idx; trail[idx] = currentHash();
      history.replaceState({ i: idx }, '', currentHash());
      render(); return;
    }
    if (GFB.guard && GFB.guard.dirty()) {                      // phone's own Back gesture: undo it, then ask
      var delta = st.i - idx;
      if (delta !== 0) {
        ignorePop = true; history.go(-delta);
        GFB.confirmLeave().then(function (ok) { if (ok) history.go(delta); });
        return;
      }
    }
    idx = st.i; render();
  }

  function $(s) { return document.querySelector(s); }

  function setHeader(route) {
    var t = route.name === 'do' ? DO_TITLES[route.id] || DO_TITLES.sale : TITLES[route.name];
    var title = $('#hdr-title');
    GFB.clear(title);
    if (t) title.appendChild(bi(t[0], t[1]));
    var isHome = route.name === 'home' || !t;
    $('#app-header').hidden = isHome;
    $('#hdr-back').hidden = isHome;
    $('#hdr-home').hidden = isHome;
  }

  var renderToken = 0;
  function render() {
    var route = parseHash();
    var token = ++renderToken;
    GFB.guard = null;
    if (GFB.cleanup) { try { GFB.cleanup(); } catch (e) { /* ignore */ } GFB.cleanup = null; }
    var view = $('#view');
    GFB.clear(view);
    GFB.clear($('#modal-root')); document.body.classList.remove('modal-open');
    setHeader(route);
    window.scrollTo(0, 0);
    var fn;
    switch (route.name) {
      case 'customers': fn = GFB.Customers.viewList; break;
      case 'customer': fn = GFB.Customers.viewAccount; break;
      case 'buy': fn = GFB.Flow.buyView; break;
      case 'pay': fn = GFB.Flow.payView; break;
      case 'history': fn = GFB.History.view; break;
      case 'voice': fn = GFB.Voice.view; break;
      case 'do': fn = GFB.Wizard.view; break;
      case 'chat': fn = GFB.Chat.view; break;
      case 'help': fn = GFB.Help.view; break;
      case 'guava': fn = GFB.Guava.viewInfo; break;
      case 'market': fn = GFB.Guava.viewMarket; break;
      case 'rates': fn = GFB.Prices.view; break;
      case 'settings': fn = GFB.Settings.view; break;
      case 'pending': fn = GFB.Pending.view; break;
      case 'notebook': fn = GFB.Notebook.view; break;
      case 'reports': fn = GFB.Reports.view; break;
      default: fn = GFB.Home.view;
    }
    var holder = h('div', { class: 'view-in' });
    view.appendChild(holder);
    return Promise.resolve().then(function () { return fn(holder, Object.assign({ id: route.id }, route.q)); })
      .catch(function (e) { console.error(e); if (token === renderToken) UI.errorToast(e); });
  }

  // ------------------------------------------------------------ app plumbing
  function updateOnline() {
    $('#offline-bar').hidden = navigator.onLine !== false;
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // New version took over. Never reload by force (the farmer may be in the middle of a sale).
      if (hadController) UI.toast(bi('App updated. Close and open the app once to use the new version.', 'ஆப் புதுப்பிக்கப்பட்டது. புதிய பதிப்புக்கு ஆப்பை ஒருமுறை மூடி திறக்கவும்.'));
    });
    navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then(function (reg) {
      GFB.swReg = reg;
    }).catch(function (e) { console.warn('SW registration failed', e); });
  }

  function fatal(e) {
    var v = $('#view');
    GFB.clear(v);
    v.appendChild(h('div', { class: 'screen' }, h('div', { class: 'card' },
      h('h2', null, '⚠ ', bi('Cannot open the database', 'தரவுத்தளத்தை திறக்க முடியவில்லை')),
      h('p', null, bi('Please use Chrome on Android and do not use Private/Incognito mode.', 'Android-இல் Chrome பயன்படுத்தவும்; Private/Incognito வேண்டாம்.')),
      h('small', { class: 'tech' }, e && e.message))));
  }

  function boot() {
    idx = 0; trail[0] = currentHash();
    history.replaceState({ i: 0 }, '', currentHash());
    $('#hdr-back').addEventListener('click', GFB.back);
    $('#hdr-home').addEventListener('click', GFB.home);
    window.addEventListener('popstate', onPop);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); GFB.installPrompt = e; });
    window.addEventListener('error', function (e) { console.error(e.error || e.message); });
    window.addEventListener('unhandledrejection', function (e) { console.error(e.reason); });
    updateOnline();
    GFB.applyLanguageMode('both');
    GFB.Data.init().then(function () {
      return DB.getSetting('languageMode', 'both');
    }).then(function (mode) {
      GFB.applyLanguageMode(mode);
      registerSW();
      if (GFB.Cloud) GFB.Cloud.start();          // ☁ automatic cloud copy (only when connected)
      return render();
    }).catch(fatal);
  }

  GFB.boot = boot;
  document.addEventListener('DOMContentLoaded', boot);
})();
