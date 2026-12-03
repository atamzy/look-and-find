/* ==========================================================================
   LOOK & FIND  |  js/feed.js
   --------------------------------------------------------------------------
   PURPOSE : The home page: the social feed, post cards, reposts, feed
             filtering and the desktop discovery panel.
   FEED    : Shows original posts AND reposts, newest first. A repost appears
             as a small header ("Name reposted"), an optional message, then the
             original post with its original author.
   BUTTONS : Like / comment / repost / share are handled by
             js/interactions.js (data-action attributes).
   SHARED  : postCard() is also used by the item details page.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  /* What the feed is currently showing. */
  var state = { tab: 'lost', category: '' };


  /* Turn "2026-12-01" into "1 Dec 2026". */
  function formatDate(dateString) {
    var d = new Date(dateString + 'T00:00:00');
    if (isNaN(d)) return dateString || '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }


  /* Small flag button for reporting someone else's post to the administrators. */
  function reportButton(post) {
    var me = U.currentUser();
    if (!me || post.userId === me.id) return null;
    return el('button', { type: 'button', class: 'action-report', 'data-action': 'report', 'aria-label': 'Report this post' }, icon('flag'));
  }

  /* "Claim this item" button: only on found items that this person can claim. */
  function claimButton(post) {
    if (!U.claims.canClaim(post, U.currentUser()).ok) return null;
    return el('a', { class: 'btn btn-sm', href: 'item-details.html?id=' + encodeURIComponent(post.id) + '&claim=1' }, 'Claim this item');
  }

  /* The #tag chips under a post. Each links to the search page filtered by that tag. */
  function tagRow(post) {
    if (!post.tags || !post.tags.length) return null;
    return el('div', { class: 'post-tags' }, post.tags.map(function (t) {
      return el('a', { class: 'tag', href: 'search.html?tag=' + encodeURIComponent(t) }, '#' + t);
    }));
  }


  /* ---------- ONE POST CARD -------------------------------------------------
     options.full = true on the details page: full description, no title link. */
  function postCard(post, options) {
    var full = options && options.full;
    var isLost = post.type === 'lost';
    var author = post.author || { fullName: 'Deleted user', username: 'unknown' };

    // Photo, or a plain placeholder showing the category icon
    var media = el('div', { class: 'post-media' });
    if (post.image) media.append(el('img', { src: post.image, alt: post.itemName, loading: 'lazy' }));
    else media.append(icon(U.posts.categoryIcon(post.category)));

    // A small button for one interaction (like / comment / repost / share)
    function action(name, iconName, label, count, stateClass) {
      return el('button', { type: 'button', 'data-action': name, 'aria-label': label, class: stateClass || '' },
        icon(iconName), count === null ? null : String(count));
    }

    var title = full ? el('h3', { class: 'post-title' }, post.itemName)
                     : el('h3', { class: 'post-title' }, el('a', { href: 'item-details.html?id=' + encodeURIComponent(post.id) }, post.itemName));

    return el('article', { class: 'post-card', 'data-post-id': post.id },
      // Top row: who posted, when, and which category of post
      el('div', { class: 'post-head' },
        U.ui.userLink(post.author, 'avatar-link', U.ui.avatar(author)),
        el('div', { class: 'post-meta' },
          el('h3', null, U.ui.userLink(post.author, 'user-link', author.fullName)),
          el('span', { class: 'where' }, '@' + author.username + ' · ' + U.ui.timeAgo(post.createdAt))),
        el('span', { class: 'chip' + (isLost ? ' warn' : '') }, isLost ? 'Looking For' : 'Found Item')),

      media,

      // Item name, description and key facts
      el('div', null, title, el('p', { class: 'post-desc' + (full ? ' full' : '') }, post.description)),
      el('div', { class: 'post-facts' },
        el('span', null, icon('map-pin'), post.location),
        el('span', null, icon('calendar'), (isLost ? 'Lost ' : 'Found ') + formatDate(post.date))),

      // Tags: click one to find similar posts
      tagRow(post),

      // Current status, plus a Claim button on found items the viewer is allowed to claim
      el('div', { class: 'status-row' },
        el('span', { class: 'chip ' + U.status.chipClass(post.status) }, post.status),
        claimButton(post)),

      // Interaction buttons with counts
      el('div', { class: 'post-actions' },
        action('like', 'heart', 'Like', post.likes, post.likedByMe ? 'is-on' : ''),
        action('comment', 'message-circle', 'Comment', post.comments, ''),
        action('repost', 'repeat-2', 'Repost', post.reposts, post.repostedByMe ? 'is-reposted' : ''),
        action('share', 'share-2', 'Share', null, ''),
        reportButton(post)));
  }


  /* ---------- A REPOST: header + message + the original post ------------------- */
  function repostBlock(entry, me) {
    var reposter = entry.reposter || { fullName: 'Someone' };
    var head = el('div', { class: 'repost-head' }, icon('repeat-2'),
      el('span', null, U.ui.userLink(entry.reposter, 'user-link', reposter.fullName), ' reposted · ' + U.ui.timeAgo(entry.repost.createdAt)));

    // The person who reposted can undo it
    if (me && entry.repost.userId === me.id) {
      head.append(el('button', { class: 'link-btn', type: 'button', 'data-action': 'unrepost',
                                 'data-repost-id': entry.repost.id }, 'Undo'));
    }
    return el('div', { class: 'repost-wrap' },
      head,
      entry.repost.message ? el('p', { class: 'repost-msg' }, entry.repost.message) : null,
      postCard(entry.post));
  }


  /* ---------- EMPTY STATE ------------------------------------------------------ */
  function emptyState() {
    var isLost = state.tab === 'lost';
    return el('div', { class: 'empty' },
      el('span', { class: 'ring' }, icon(isLost ? 'package-search' : 'package-check')),
      el('h3', null, isLost ? 'Nobody is looking for anything yet' : 'No found items yet'),
      el('p', null, isLost ? 'Lost something? Be the first to post and let the campus help.'
                           : 'Found something? Post it and give the owner some hope.'),
      el('a', { class: 'btn', href: isLost ? 'report-lost.html' : 'report-found.html' },
        isLost ? 'Report a lost item' : 'Report a found item'));
  }


  /* ---------- THE FEED --------------------------------------------------------- */

  /* Posts and reposts that match the chosen tab and category, newest first. */
  function feedEntries() {
    var posts = U.posts.withMeta();
    var users = S.get('users', []);
    var byId = {};
    posts.forEach(function (p) { byId[p.id] = p; });

    function matches(p) { return p.type === state.tab && (!state.category || p.category === state.category); }

    var entries = posts.filter(matches).map(function (p) { return { kind: 'post', post: p, at: p.createdAt }; });

    S.get('reposts', []).forEach(function (r) {
      var original = byId[r.originalPostId];                  // skip reposts whose post was deleted
      if (original && matches(original)) {
        entries.push({ kind: 'repost', repost: r, post: original, at: r.createdAt,
                       reposter: users.find(function (u) { return u.id === r.userId; }) });
      }
    });
    return entries.sort(function (a, b) { return b.at.localeCompare(a.at); });
  }

  function render() {
    var feed = document.getElementById('feed');
    var me = U.currentUser();
    var entries = feedEntries();

    var nodes = entries.length
      ? entries.map(function (e) { return e.kind === 'post' ? postCard(e.post) : repostBlock(e, me); })
      : [emptyState()];

    feed.replaceChildren.apply(feed, nodes);
    U.ui.refreshIcons();
    renderDiscovery();                                          // counts may have changed
  }


  /* ---------- DISCOVERY PANEL (desktop right column) --------------------------- */
  function miniRow(title, meta, post) {
    return el('a', { class: 'mini-row', href: 'item-details.html?id=' + encodeURIComponent(post.id) },
      el('span', { class: 'mini-title' }, title), el('span', { class: 'mini-meta' }, meta));
  }

  function fillSlot(name, rows, emptyText) {
    var slot = document.querySelector('[data-slot="' + name + '"]');
    if (!slot) return;
    slot.replaceChildren(rows.length ? el('div', { class: 'mini-list' }, rows) : el('p', null, emptyText));
  }

  /* A row for the Popular categories list: opens the search page filtered by that category. */
  function categoryRow(name, count) {
    return el('a', { class: 'mini-row', href: 'search.html?category=' + encodeURIComponent(name) },
      el('span', { class: 'mini-title' }, name), el('span', { class: 'mini-meta' }, String(count)));
  }

  /* Fill every section of the right-hand panel from stored data. Called on every
     page that has the panel. "Trending" is ranked by likes plus reposts. */
  function renderDiscovery() {
    var posts = U.posts.withMeta();

    function trendingOf(type) {
      return posts.filter(function (p) { return p.type === type && p.score > 0; })
        .sort(function (a, b) { return b.score - a.score; }).slice(0, 3)
        .map(function (p) { return miniRow(p.itemName, p.likes + ' likes · ' + p.reposts + ' reposts', p); });
    }

    fillSlot('trending-lost', trendingOf('lost'), 'Lost-item posts with the most activity will show up here.');
    fillSlot('trending-found', trendingOf('found'), 'Found-item posts with the most activity will show up here.');

    // Most liked posts overall
    var liked = posts.filter(function (p) { return p.likes > 0; })
      .sort(function (a, b) { return b.likes - a.likes; }).slice(0, 4)
      .map(function (p) { return miniRow(p.itemName, p.likes + ' likes', p); });
    fillSlot('liked', liked, 'The most liked posts will show up here.');

    // Recently published (withMeta is already newest first)
    var recent = posts.slice(0, 4).map(function (p) { return miniRow(p.itemName, U.ui.timeAgo(p.createdAt), p); });
    fillSlot('recent', recent, 'New reports will show up here.');

    // Popular categories: how many posts each category has
    var counts = {};
    posts.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    var categories = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 5)
      .map(function (name) { return categoryRow(name, counts[name]); });
    fillSlot('categories', categories, 'The item types people report most.');
  }


  /* ---------- PAGE SETUP ------------------------------------------------------- */
  function init() {
    var me = U.currentUser();

    // Desktop composer strip: quick access to create a post
    var composer = document.getElementById('composer');
    if (composer && me) {
      composer.replaceChildren(
        U.ui.avatar(me),
        el('p', null, 'Lost or found something on campus?'),
        el('a', { class: 'btn btn-ghost', href: 'report-lost.html' }, 'Lost'),
        el('a', { class: 'btn', href: 'report-found.html' }, 'Found'));
    }

    // Category filter dropdown
    var select = document.getElementById('category-filter');
    select.append(el('option', { value: '' }, 'All categories'));
    U.posts.CATEGORIES.forEach(function (c) { select.append(el('option', { value: c.name }, c.name)); });
    select.addEventListener('change', function () { state.category = select.value; render(); });

    // Arriving from a new found-item report (index.html#found): start on the Found tab
    if (location.hash === '#found') {
      state.tab = 'found';
      document.querySelectorAll('#feed-tabs [role="tab"]').forEach(function (t) {
        t.setAttribute('aria-selected', String(t.dataset.value === 'found'));
      });
    }

    // Tabs: Looking For / Found Items
    document.getElementById('feed-tabs').addEventListener('tabchange', function (event) {
      state.tab = event.detail.value;
      render();
    });

    // Interaction buttons: like, comment, repost, share, undo repost
    document.getElementById('feed').addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      var id = button.dataset.repostId || button.closest('[data-post-id]').dataset.postId;
      U.interactions.handle(button.dataset.action, id, render);
    });

    render();
  }

  U.feed = { init: init, postCard: postCard, renderDiscovery: renderDiscovery };
})(window.UCLF);
