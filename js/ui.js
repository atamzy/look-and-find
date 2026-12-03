/* ==========================================================================
   LOOK & FIND  |  js/ui.js
   --------------------------------------------------------------------------
   PURPOSE : Small helpers used by every page.
   SECURITY: el() always inserts text as TEXT (never HTML), so user-written
             content cannot inject scripts into the page.
   API     : el(tag, attrs, ...children)   build a DOM element safely
             icon(name)                    placeholder for a Lucide icon
             refreshIcons()                turn placeholders into SVG icons
             avatar(user, extraClass)      profile picture or initial
             userLink(user, class, ...kids) link to a person's profile page
             toast(message, type)          short pop-up message
             timeAgo(isoString)            "5m ago", "2h ago", ...
             initTabs()                    wire up [data-tabs] groups
             readImage(file, options)      validate + shrink an uploaded image
             flash(msg) / showFlash()      show a toast after a page redirect
             modal(options)                open a dialog (title, body, buttons)
             confirm(options)              yes/no dialog, resolves true or false
   ========================================================================== */
(function (U) {
  'use strict';

  /* el('div', { class: 'card', onclick: fn }, 'text', childElement)
     - attrs: "class" sets the class, "on..." adds an event listener,
              false/null values are skipped, true makes a bare attribute.
     - children: strings become text nodes; elements are appended; arrays flatten. */
  function el(tag, attrs) {
    var node = document.createElement(tag);
    var children = Array.prototype.slice.call(arguments, 2);

    Object.entries(attrs || {}).forEach(function (pair) {
      var key = pair[0], value = pair[1];
      if (value === false || value == null) return;
      if (key === 'class') node.className = value;
      else if (key.indexOf('on') === 0 && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    });

    children.flat().forEach(function (child) {
      if (child == null || child === false) return;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  /* A Lucide icon placeholder: <i data-lucide="heart">. refreshIcons() swaps
     every placeholder for the real SVG. */
  function icon(name) {
    return el('i', { 'data-lucide': name, 'aria-hidden': 'true' });
  }
  function refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
  }

  /* Round profile picture; falls back to the first letter of the name. */
  function avatar(user, extraClass) {
    var wrap = el('span', { class: 'avatar ' + (extraClass || '') });
    if (user && user.avatar) {
      wrap.append(el('img', { src: user.avatar, alt: '' }));
    } else {
      var name = (user && (user.fullName || user.username)) || 'U';
      wrap.append(name.trim().slice(0, 1).toUpperCase());
    }
    return wrap;
  }

  /* Wrap something (a picture, a name) in a link to that person's profile page.
     If the account no longer exists it is just plain, unlinked text. */
  function userLink(user, className) {
    var kids = Array.prototype.slice.call(arguments, 2);
    if (user && user.username) {
      return el('a', { class: className, href: 'profile.html?u=' + encodeURIComponent(user.username) }, kids);
    }
    return el('span', { class: className }, kids);
  }

  /* Short message at the bottom of the screen. type: "" or "error". */
  function toast(message, type) {
    var host = document.querySelector('.toast-host');
    if (!host) {
      host = el('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' });
      document.body.append(host);
    }
    var note = el('div', { class: 'toast ' + (type || '') }, message);
    host.append(note);
    setTimeout(function () { note.remove(); }, 3200);
  }

  /* "just now", "5m ago", "3h ago", "2d ago", or a date for older items. */
  function timeAgo(iso) {
    var seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (isNaN(seconds)) return '';
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
    if (seconds < 604800) return Math.floor(seconds / 86400) + 'd ago';
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* Tab groups: <div data-tabs> containing buttons with role="tab".
     Clicking one marks it selected and fires a "tabchange" event whose
     detail.value is the button's data-value. */
  function initTabs() {
    document.querySelectorAll('[data-tabs]').forEach(function (group) {
      group.addEventListener('click', function (event) {
        var tab = event.target.closest('[role="tab"]');
        if (!tab) return;
        group.querySelectorAll('[role="tab"]').forEach(function (t) {
          t.setAttribute('aria-selected', String(t === tab));
        });
        group.dispatchEvent(new CustomEvent('tabchange', { detail: { value: tab.dataset.value }, bubbles: true }));
      });
    });
  }

  /* Check an uploaded picture (JPG/PNG/WebP, under 5 MB) and shrink it with a
     canvas so Local Storage is not filled up. Resolves to a JPEG data URL. */
  function readImage(file, options) {
    var maxSide = (options && options.max) || 256;

    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Use a JPG, PNG or WebP image.'));
      if (file.size > 5 * 1024 * 1024) return reject(new Error('Image must be under 5 MB.'));

      var reader = new FileReader();                       // FileReader API
      reader.onerror = function () { reject(new Error('Could not read that image.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('That file is not a valid image.')); };
        img.onload = function () {
          var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* flash() remembers a message; showFlash() displays it on the next page.
     Used after redirects, e.g. "You have been logged out." */
  function flash(message) {
    try { sessionStorage.setItem('lf_flash', message); } catch (e) { /* ignore */ }
  }
  function showFlash() {
    try {
      var message = sessionStorage.getItem('lf_flash');
      if (message) { sessionStorage.removeItem('lf_flash'); toast(message); }
    } catch (e) { /* ignore */ }
  }

  /* ---------- DIALOGS ---------------------------------------------------------
     modal({ title, body, actions: [{ label, kind, onClick(close) }], onClose })
       - kind: "" (lime), "ghost" (outlined) or "danger" (red)
       - closes on Escape or a click on the dark backdrop
       - returns { close } so the caller can close it too */
  function modal(options) {
    var previousFocus = document.activeElement;
    var backdrop = el('div', { class: 'modal-backdrop' });
    var finished = false;

    function close() {
      if (finished) return;
      finished = true;
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      if (previousFocus && previousFocus.focus) previousFocus.focus();
      if (options.onClose) options.onClose();
    }
    function onKey(event) { if (event.key === 'Escape') close(); }

    var buttons = (options.actions || []).map(function (a) {
      return el('button', { class: 'btn ' + (a.kind === 'ghost' ? 'btn-ghost' : a.kind === 'danger' ? 'btn-danger' : ''), type: 'button',
                            onclick: function () { a.onClick(close); } }, a.label);
    });

    backdrop.append(el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': options.title },
      el('h2', null, options.title), options.body, el('div', { class: 'modal-actions' }, buttons)));
    backdrop.addEventListener('click', function (event) { if (event.target === backdrop) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(backdrop);
    if (buttons.length) buttons[buttons.length - 1].focus();
    return { close: close };
  }

  /* Yes/no question. confirm({ title, message, confirmLabel, danger }) -> Promise<boolean> */
  function confirm(options) {
    return new Promise(function (resolve) {
      var answered = false;
      modal({
        title: options.title,
        body: el('p', { class: 'modal-text' }, options.message),
        onClose: function () { if (!answered) resolve(false); },
        actions: [
          { label: 'Cancel', kind: 'ghost', onClick: function (close) { close(); } },
          { label: options.confirmLabel || 'Confirm', kind: options.danger ? 'danger' : '',
            onClick: function (close) { answered = true; resolve(true); close(); } }
        ]
      });
    });
  }

  U.ui = { el: el, icon: icon, refreshIcons: refreshIcons, avatar: avatar, userLink: userLink, toast: toast, timeAgo: timeAgo,
           initTabs: initTabs, readImage: readImage, flash: flash, showFlash: showFlash, modal: modal, confirm: confirm };
})(window.UCLF);
