/* ==========================================================================
   LOOK & FIND  |  js/my-items.js
   --------------------------------------------------------------------------
   PURPOSE : "My Lost Items" and "My Found Items" pages
             (<body data-type="lost|found">). Lists the logged-in user's own
             posts with View, Edit, Update status and Delete, or a friendly
             empty state when they have none.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon;

  /* Page wording, including the required empty-state messages. */
  var COPY = {
    lost: {
      title: 'My Lost Items', newLabel: 'New report', form: 'report-lost.html',
      emptyTitle: 'Lost something? Find it now.',
      emptyText: 'Post a report with a description and photo so the campus can help you look for it.',
      emptyButton: 'Report a lost item', emptyIcon: 'package-search', place: 'Lost at', date: 'Lost on'
    },
    found: {
      title: 'My Found Items', newLabel: 'New report', form: 'report-found.html',
      emptyTitle: 'Found something? Give the owner some hope.',
      emptyText: 'Publish what you found so its owner has a chance to see it and claim it.',
      emptyButton: 'Report a found item', emptyIcon: 'package-check', place: 'Found at', date: 'Found on'
    }
  };

  function formatDate(dateString) {
    var d = new Date(dateString + 'T00:00:00');
    return isNaN(d) ? dateString : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* A small stat: icon + number. */
  function stat(iconName, number, label) {
    return el('span', { title: label }, icon(iconName), String(number), el('span', { class: 'sr-only' }, ' ' + label));
  }

  /* Found items get a "Claims (n)" button showing how many requests are waiting. */
  function claimsLink(post) {
    if (post.type !== 'found') return null;
    var waiting = U.claims.forPost(post.id).filter(function (c) { return c.status === 'Pending'; }).length;
    return el('a', { class: 'btn btn-ghost btn-sm', href: 'claims.html?post=' + encodeURIComponent(post.id) },
      icon('hand'), 'Claims' + (waiting ? ' (' + waiting + ')' : ''));
  }

  function emptyState(copy) {
    return el('div', { class: 'empty' },
      el('span', { class: 'ring' }, icon(copy.emptyIcon)),
      el('h2', null, copy.emptyTitle),
      el('p', null, copy.emptyText),
      el('a', { class: 'btn', href: copy.form }, copy.emptyButton));
  }

  function init() {
    var host = document.getElementById('items-root');
    var type = document.body.dataset.type;
    var copy = COPY[type];
    var me = U.currentUser();
    if (!host || !me || !copy) return;

    /* One row: photo, details, engagement, and the four actions. */
    function itemRow(post) {
      var thumb = el('div', { class: 'item-thumb' });
      if (post.image) thumb.append(el('img', { src: post.image, alt: post.itemName, loading: 'lazy' }));
      else thumb.append(icon(U.posts.categoryIcon(post.category)));

      var deleteButton = el('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button',
        onclick: async function () {
          var yes = await U.ui.confirm({ title: 'Delete this report?',
            message: 'This removes "' + post.itemName + '" together with its likes, comments and claims. It cannot be undone.',
            confirmLabel: 'Delete', danger: true });
          if (!yes) return;
          var result = U.posts.remove(post.id);
          U.ui.toast(result.ok ? 'Report deleted.' : result.error, result.ok ? '' : 'error');
          render();
        } }, icon('trash-2'), 'Delete');

      return el('article', { class: 'item-row', 'data-post-id': post.id },
        thumb,
        el('div', { class: 'item-body' },
          el('h3', null, post.itemName),
          el('p', { class: 'item-line' }, icon('map-pin'), copy.place + ' ' + post.location),
          el('p', { class: 'item-line' }, icon('calendar'), copy.date + ' ' + formatDate(post.date)),
          el('div', null, el('span', { class: 'chip ' + U.status.chipClass(post.status) }, post.status)),
          el('div', { class: 'item-stats' },
            stat('heart', post.likes, 'likes'), stat('message-circle', post.comments, 'comments'), stat('repeat-2', post.reposts, 'reposts'))),
        el('div', { class: 'item-actions' },
          el('a', { class: 'btn btn-ghost btn-sm', href: 'item-details.html?id=' + encodeURIComponent(post.id) }, icon('eye'), 'View'),
          el('a', { class: 'btn btn-ghost btn-sm', href: copy.form + '?edit=' + encodeURIComponent(post.id) }, icon('pencil'), 'Edit'),
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button',
            onclick: function () { U.status.openUpdateDialog(post, render); } }, icon('refresh-cw'), 'Update status'),
          claimsLink(post),
          deleteButton));
    }

    /* Redraw the page from the latest stored data. */
    function render() {
      var posts = U.posts.withMeta().filter(function (p) { return p.userId === me.id && p.type === type; });
      host.replaceChildren(
        el('div', { class: 'section-head' },
          el('h1', null, copy.title),
          el('a', { class: 'btn btn-sm', href: copy.form }, icon('plus'), copy.newLabel)),
        posts.length ? el('div', { class: 'items-list' }, posts.map(itemRow)) : emptyState(copy));
      U.ui.refreshIcons();
    }

    render();
  }

  U.myItems = { init: init };
})(window.UCLF);
