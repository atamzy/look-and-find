/* ==========================================================================
   LOOK & FIND  |  js/search.js
   --------------------------------------------------------------------------
   PURPOSE : The search and discovery page (search.html).
   SEARCH  : The text box matches item name, category, location and
             description and tags. Filters narrow the results by post type,
             category, status, location, tag and date. Results use the same post cards as
             the home feed, and like / repost / share work in them.
   LINKS   : The page reads URL parameters, so other pages can link to it,
             e.g. search.html?category=Keys
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon;

  /* Every status a post can have (lost and found lists combined, no repeats). */
  var ALL_STATUSES = U.status.LOST.concat(U.status.FOUND.filter(function (s) { return U.status.LOST.indexOf(s) === -1; }));

  function init() {
    var host = document.getElementById('search-root');
    if (!host || !U.currentUser()) return;

    // Start from the URL (e.g. ?category=Keys) so links from other pages work
    var params = new URLSearchParams(location.search);
    var state = {
      q: params.get('q') || '', type: params.get('type') || '', category: params.get('category') || '',
      status: params.get('status') || '', location: params.get('location') || '',
      from: params.get('from') || '', to: params.get('to') || '', tag: params.get('tag') || ''
    };


    /* ---------- CONTROLS (built once) ---------------------------------------- */

    // Search box with a magnifier icon
    var searchInput = el('input', { class: 'input', type: 'search', id: 'q', value: state.q,
      placeholder: 'Search item, category or location', autocomplete: 'off', 'aria-label': 'Search' });
    var searchBox = el('div', { class: 'search-box' }, icon('search'), searchInput);

    // Underline tabs: All / Looking For / Found Items
    var typeTabs = el('div', { class: 'tabs', role: 'tablist' }, [['', 'All'], ['lost', 'Looking For'], ['found', 'Found Items']].map(function (t) {
      return el('button', { class: 'tab', role: 'tab', 'data-value': t[0], 'aria-selected': String(state.type === t[0]),
        onclick: function () { state.type = t[0]; syncTabs(); refresh(); } }, t[1]);
    }));
    function syncTabs() {
      typeTabs.querySelectorAll('[role="tab"]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.value === state.type)); });
    }

    // Filter dropdowns and inputs
    var categorySelect = el('select', { class: 'input', id: 'f-category', 'aria-label': 'Category' },
      el('option', { value: '' }, 'All categories'),
      U.posts.CATEGORIES.map(function (c) { return el('option', { value: c.name, selected: state.category === c.name }, c.name); }));
    var statusSelect = el('select', { class: 'input', id: 'f-status', 'aria-label': 'Status' },
      el('option', { value: '' }, 'Any status'),
      ALL_STATUSES.map(function (s) { return el('option', { value: s, selected: state.status === s }, s); }));
    var locationInput = el('input', { class: 'input', id: 'f-location', value: state.location, placeholder: 'e.g. Library', autocomplete: 'off' });
    var tagInput = el('input', { class: 'input', id: 'f-tag', value: state.tag, placeholder: 'e.g. keys', autocomplete: 'off' });
    var fromInput = el('input', { class: 'input', id: 'f-from', type: 'date', value: state.from, max: U.posts.today() });
    var toInput = el('input', { class: 'input', id: 'f-to', type: 'date', value: state.to, max: U.posts.today() });

    function labelled(text, id, control) { return el('div', { class: 'field' }, el('label', { for: id }, text), control); }

    var clearButton = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () {
      state = { q: '', type: '', category: '', status: '', location: '', from: '', to: '', tag: '' };
      searchInput.value = ''; categorySelect.value = ''; statusSelect.value = '';
      locationInput.value = ''; tagInput.value = ''; fromInput.value = ''; toInput.value = '';
      syncTabs(); refresh();
    } }, 'Clear all');

    var filterPanel = el('div', { class: 'filter-panel panel', id: 'filter-panel' },
      el('div', { class: 'filter-grid' },
        labelled('Category', 'f-category', categorySelect),
        labelled('Status', 'f-status', statusSelect),
        labelled('Location', 'f-location', locationInput),
        labelled('Tag', 'f-tag', tagInput),
        labelled('Date from', 'f-from', fromInput),
        labelled('Date to', 'f-to', toInput)),
      el('div', { class: 'row' }, clearButton));

    var filterButton = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-controls': 'filter-panel',
      onclick: function () { setPanel(filterPanel.hidden); } });
    function setPanel(open) { filterPanel.hidden = !open; filterButton.setAttribute('aria-expanded', String(open)); }

    var meta = el('p', { class: 'results-meta', 'aria-live': 'polite' });
    var results = el('section', { class: 'feed', id: 'results' });


    /* ---------- FILTERING ------------------------------------------------------- */

    function matches(p) {
      var q = state.q.trim().toLowerCase();
      var tag = state.tag.trim().replace(/^#+/, '').toLowerCase();
      if (q && [p.itemName, p.category, p.location, p.description, p.tags.join(' ')].join(' ').toLowerCase().indexOf(q) === -1) return false;
      if (tag && p.tags.indexOf(tag) === -1) return false;
      if (state.type && p.type !== state.type) return false;
      if (state.category && p.category !== state.category) return false;
      if (state.status && p.status !== state.status) return false;
      if (state.location && p.location.toLowerCase().indexOf(state.location.trim().toLowerCase()) === -1) return false;
      if (state.from && p.date < state.from) return false;          // p.date is the date lost or found
      if (state.to && p.date > state.to) return false;
      return true;
    }

    /* How many filters (besides the text box and tabs) are switched on. */
    function activeFilters() {
      return ['category', 'status', 'location', 'tag', 'from', 'to'].filter(function (k) { return state[k]; }).length;
    }

    /* Redraw the results. */
    function refresh() {
      var posts = U.posts.withMeta().filter(matches);
      var n = activeFilters();

      filterButton.replaceChildren(icon('sliders-horizontal'), n ? 'Filters (' + n + ')' : 'Filters');
      meta.textContent = posts.length + (posts.length === 1 ? ' result' : ' results');

      var nodes = posts.length ? posts.map(function (p) { return U.feed.postCard(p); }) : [el('div', { class: 'empty' },
        el('span', { class: 'ring' }, icon('search-x')),
        el('h2', null, 'No matches found'),
        el('p', null, 'Try different words or fewer filters. You can also report it so others can help.'),
        el('div', { class: 'row' },
          el('a', { class: 'btn btn-ghost', href: 'report-lost.html' }, 'Report lost'),
          el('a', { class: 'btn', href: 'report-found.html' }, 'Report found')))];

      results.replaceChildren.apply(results, nodes);
      U.ui.refreshIcons();
    }


    /* ---------- EVENTS ---------------------------------------------------------- */
    var timer;
    function onType(key, input) {                                    // wait a moment after typing stops
      input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { state[key] = input.value; refresh(); }, 150); });
    }
    onType('q', searchInput); onType('location', locationInput); onType('tag', tagInput);
    [['category', categorySelect], ['status', statusSelect], ['from', fromInput], ['to', toInput]].forEach(function (pair) {
      pair[1].addEventListener('change', function () { state[pair[0]] = pair[1].value; refresh(); });
    });

    // Like / comment / repost / share inside the results
    results.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      U.interactions.handle(button.dataset.action, button.closest('[data-post-id]').dataset.postId, refresh);
    });


    /* ---------- PAGE ------------------------------------------------------------ */
    host.replaceChildren(
      el('div', { class: 'section-head' }, el('h1', null, 'Search'),
        el('a', { class: 'btn btn-ghost btn-sm', href: 'browse.html' }, icon('layout-grid'), 'Browse')),
      searchBox, typeTabs,
      el('div', { class: 'filter-bar' }, filterButton, meta),
      filterPanel, results);

    setPanel(activeFilters() > 0);                                   // open if arriving with a filter
    refresh();
  }

  U.search = { init: init };
})(window.UCLF);
