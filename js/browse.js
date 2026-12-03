/* ==========================================================================
   LOOK & FIND  |  js/browse.js
   --------------------------------------------------------------------------
   PURPOSE : Browse all lost and found posts without typing: pick Looking For /
             Found Items, tap a category chip, choose how to sort.
             (Search with filters is on search.html.)
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon;

  var SORTS = [['new', 'Newest first'], ['liked', 'Most liked'], ['reposted', 'Most reposted'], ['commented', 'Most commented']];

  function init() {
    var host = document.getElementById('browse-root');
    if (!host || !U.currentUser()) return;

    var state = { type: '', category: '', sort: 'new' };

    var results = el('section', { class: 'feed' });
    var meta = el('p', { class: 'results-meta', 'aria-live': 'polite' });

    // Underline tabs: All / Looking For / Found Items
    var tabs = el('div', { class: 'tabs', role: 'tablist' }, [['', 'All'], ['lost', 'Looking For'], ['found', 'Found Items']].map(function (t) {
      return el('button', { class: 'tab', role: 'tab', 'data-value': t[0], 'aria-selected': String(state.type === t[0]),
        onclick: function () { state.type = t[0]; draw(); } }, t[1]);
    }));

    // Category chips (a row you can swipe sideways)
    var chips = el('div', { class: 'chip-row', role: 'group', 'aria-label': 'Categories' },
      [{ name: '', icon: 'layout-grid', label: 'All' }].concat(U.posts.CATEGORIES.map(function (c) { return { name: c.name, icon: c.icon, label: c.name }; }))
        .map(function (c) {
          return el('button', { class: 'chip-btn', type: 'button', 'data-category': c.name, 'aria-pressed': String(state.category === c.name),
            onclick: function () { state.category = c.name; draw(); } }, icon(c.icon), c.label);
        }));

    var sortSelect = el('select', { class: 'input', 'aria-label': 'Sort posts' }, SORTS.map(function (s) { return el('option', { value: s[0] }, s[1]); }));
    sortSelect.addEventListener('change', function () { state.sort = sortSelect.value; draw(); });

    function draw() {
      tabs.querySelectorAll('[role="tab"]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.value === state.type)); });
      chips.querySelectorAll('.chip-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.category === state.category)); });

      var list = U.posts.withMeta().filter(function (p) {
        return (!state.type || p.type === state.type) && (!state.category || p.category === state.category);
      });
      var key = { new: null, liked: 'likes', reposted: 'reposts', commented: 'comments' }[state.sort];
      if (key) list.sort(function (a, b) { return b[key] - a[key] || b.createdAt.localeCompare(a.createdAt); });

      meta.textContent = list.length + (list.length === 1 ? ' post' : ' posts');
      var nodes = list.length ? list.map(function (p) { return U.feed.postCard(p); }) : [el('div', { class: 'empty' },
        el('span', { class: 'ring' }, icon('layout-grid')), el('h2', null, 'Nothing in this category yet'),
        el('p', null, 'Try another category, or be the first to report something here.'),
        el('div', { class: 'row' }, el('a', { class: 'btn btn-ghost', href: 'report-lost.html' }, 'Report lost'), el('a', { class: 'btn', href: 'report-found.html' }, 'Report found')))];
      results.replaceChildren.apply(results, nodes);
      U.ui.refreshIcons();
    }

    results.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      U.interactions.handle(button.dataset.action, button.closest('[data-post-id]').dataset.postId, draw);
    });

    host.replaceChildren(
      el('div', { class: 'section-head' }, el('h1', null, 'Browse'),
        el('a', { class: 'btn btn-ghost btn-sm', href: 'search.html' }, icon('search'), 'Search')),
      tabs, chips, el('div', { class: 'filter-bar' }, meta, sortSelect), results);
    draw();
  }

  U.browse = { init: init };
})(window.UCLF);
