/* GUAVA FARM - ui.js
 * Tiny DOM helpers: element builder, modal, confirm, toast, numeric input.
 * No user text is ever inserted as HTML (always textContent) -> no injection.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function $(sel, root) { return (root || document).querySelector(sel); }

  // ------------------------------------------------------------------ toast
  var toastTimer = null;
  function toast(node, kind) {
    var root = $('#toast-root');
    clear(root);
    var el = h('div', { class: 'toast ' + (kind || 'ok'), role: 'status' }, node);
    root.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { clear(root); }, 3200);
  }

  // ------------------------------------------------------------------ modal
  var openModals = 0;
  /**
   * opts: {title: node, body: node, actions: [{label, cls, onClick}], full: bool, closable: bool}
   * action.onClick may return false (or a promise resolving false) to keep the modal open.
   */
  function modal(opts) {
    var root = $('#modal-root');
    var overlay = h('div', { class: 'overlay' });
    var box = h('div', { class: 'sheet' + (opts.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true' });
    var closed = false;
    function close(result) {
      if (closed) return;
      closed = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      openModals--;
      if (openModals <= 0) { document.body.classList.remove('modal-open'); openModals = 0; }
      if (opts.onClose) opts.onClose(result);
    }
    var head = h('div', { class: 'sheet-head' },
      h('div', { class: 'sheet-title' }, opts.title || ''),
      opts.closable === false ? null :
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: function () { close(null); } }, '✕'));
    var body = h('div', { class: 'sheet-body' }, opts.body);
    var foot = null;
    if (opts.actions && opts.actions.length) {
      foot = h('div', { class: 'sheet-foot' }, opts.actions.map(function (a) {
        var b = h('button', { type: 'button', class: 'btn ' + (a.cls || 'btn-ghost') }, a.label);
        b.addEventListener('click', function () {
          if (b.dataset.busy) return;
          b.dataset.busy = '1';
          Promise.resolve().then(function () { return a.onClick ? a.onClick(close, b) : undefined; })
            .then(function (r) { if (r === false) delete b.dataset.busy; else if (!closed && a.keepOpen !== true) close(a.result); })
            .catch(function (e) { delete b.dataset.busy; console.error(e); GFB.UI.errorToast(e); });
        });
        return b;
      }));
    }
    box.appendChild(head); box.appendChild(body); if (foot) box.appendChild(foot);
    overlay.appendChild(box);
    root.appendChild(overlay);
    openModals++;
    document.body.classList.add('modal-open');
    return { close: close, el: box, body: body };
  }

  /** Yes/No dialog -> Promise<boolean>. */
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      modal({
        title: o.title, body: o.body || o.message, closable: false,
        onClose: function () { fin(false); },
        actions: [
          { label: o.noLabel || GFB.t('no'), cls: 'btn-ghost', onClick: function () { fin(false); } },
          { label: o.yesLabel || GFB.t('yes'), cls: o.danger ? 'btn-danger' : 'btn-primary', onClick: function () { fin(true); } }
        ]
      });
    });
  }
  function alertDialog(title, body) {
    return new Promise(function (resolve) {
      modal({ title: title, body: body, closable: false, onClose: resolve,
        actions: [{ label: GFB.t('ok'), cls: 'btn-primary' }] });
    });
  }

  function errorToast(e) {
    var msg = e && e.message ? e.message : String(e);
    toast(h('div', null, GFB.bi('Something went wrong', 'ஏதோ பிழை ஏற்பட்டது'), h('small', { class: 'tech' }, msg)), 'bad');
  }

  // ----------------------------------------------------------- numeric input
  /**
   * Large numeric text input with Android decimal keyboard.
   * kind: 'money' (max 2 decimals) | 'weight' (max 3 decimals)
   */
  function numInput(o) {
    var dec = o.kind === 'weight' ? 3 : 2;
    var el = h('input', {
      type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done',
      class: 'num ' + (o.cls || ''), placeholder: o.placeholder || '0', value: o.value || '', 'aria-label': o.label || '',
      id: o.id
    });
    el.addEventListener('input', function () {
      var v = el.value.replace(/[^\d.]/g, '');
      var i = v.indexOf('.');
      if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '').slice(0, dec);
      if (v !== el.value) el.value = v;
      if (o.onInput) o.onInput(el.value);
    });
    el.addEventListener('focus', function () { setTimeout(function () { try { el.select(); } catch (e) { /* ignore */ } }, 0); });
    return el;
  }

  /** Show a list of {en,ta} errors inside `box`. Empty list hides the box. */
  function showErrors(box, errors) {
    clear(box);
    if (!errors || !errors.length) { box.hidden = true; return; }
    box.hidden = false;
    errors.forEach(function (e) { box.appendChild(h('div', { class: 'err-line' }, '⚠ ', GFB.bi(e.en, e.ta))); });
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  GFB.h = h;
  GFB.$ = $;
  GFB.clear = clear;
  GFB.UI = {
    toast: toast, modal: modal, confirm: confirmDialog, alert: alertDialog, errorToast: errorToast,
    numInput: numInput, showErrors: showErrors
  };
})();
