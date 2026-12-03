/* ==========================================================================
   LOOK & FIND  |  js/dashboard.js
   --------------------------------------------------------------------------
   PURPOSE : The user's overview page (user-dashboard.html): key numbers,
             quick actions, recent posts with their recovery status and the
             latest notifications.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  function init() {
    var host = document.getElementById('dashboard-root'), me = U.currentUser();
    if (!host || !me) return;

    var mine = U.posts.withMeta().filter(function (p) { return p.userId === me.id; });
    var recovered = mine.filter(function (p) { return (p.type === 'lost' && p.status === 'Claimed') || (p.type === 'found' && p.status === 'Handed Over'); });
    var toReview = U.claims.incoming(me.id).filter(function (c) { return c.status === 'Pending'; }).length;
    var myOpenClaims = U.claims.outgoing(me.id).filter(function (c) { return c.status === 'Pending'; }).length;
    var unread = U.notifications.unreadCount(me.id);

    function card(iconName, number, label, href) {
      return el('a', { class: 'stat-card panel', href: href, 'aria-label': label + ': ' + number },
        el('span', { class: 'stat-icon' }, icon(iconName)), el('span', { class: 'num' }, String(number)), el('span', { class: 'label' }, label));
    }

    // Recent posts with their current status
    var recent = mine.slice(0, 4);
    var recentList = recent.length
      ? el('ul', { class: 'activity' }, recent.map(function (p) {
          return el('li', null, icon(p.type === 'lost' ? 'package-search' : 'package-check'),
            el('a', { class: 'user-link', href: 'item-details.html?id=' + encodeURIComponent(p.id) }, p.itemName),
            el('span', { class: 'chip ' + U.status.chipClass(p.status) }, p.status));
        }))
      : el('div', { class: 'empty' }, el('span', { class: 'ring' }, icon('package-search')), el('h3', null, 'No reports yet'),
          el('p', null, 'Lost or found something? Your reports and their progress will show here.'),
          el('a', { class: 'btn', href: 'report-lost.html' }, 'Create a report'));

    // Latest notifications
    var users = S.get('users', []);
    var latest = U.notifications.list(me.id).slice(0, 3);
    var noteList = latest.length
      ? el('ul', { class: 'activity' }, latest.map(function (n) {
          var actor = users.find(function (u) { return u.id === n.actorId; });
          var words = { like: 'liked your post', comment: 'commented on your post', repost: 'reposted your post', reply: 'replied to your comment',
            comment_like: 'liked your comment', mention: 'mentioned you', claim_submitted: 'sent a claim request', claim_accepted: 'accepted your claim',
            claim_rejected: 'rejected your claim', status: 'updated an item status', admin_removed: 'removed your post' }[n.type] || 'did something';
          return el('li', { class: n.read ? '' : 'is-unread' }, icon('bell'), el('span', null, (actor ? actor.fullName : 'Someone') + ' ' + words),
            el('time', null, U.ui.timeAgo(n.createdAt)));
        }))
      : el('p', { class: 'field-help' }, 'No notifications yet.');

    host.replaceChildren(
      el('div', { class: 'section-head' }, el('h1', null, 'Hi, ' + me.fullName.split(' ')[0])),
      el('div', { class: 'stat-grid' },
        card('files', mine.length, 'My posts', 'profile.html'),
        card('package-search', mine.filter(function (p) { return p.type === 'lost'; }).length, 'Lost reports', 'my-lost-items.html'),
        card('package-check', mine.filter(function (p) { return p.type === 'found'; }).length, 'Found reports', 'my-found-items.html'),
        card('badge-check', recovered.length, 'Recovered', 'profile.html'),
        card('hand', toReview, 'Claims to review', 'claims.html'),
        card('bell', unread, 'Unread notifications', 'notifications.html')),
      el('div', { class: 'row' },
        el('a', { class: 'btn', href: 'report-lost.html' }, icon('package-search'), 'Report lost'),
        el('a', { class: 'btn', href: 'report-found.html' }, icon('package-check'), 'Report found'),
        el('a', { class: 'btn btn-ghost', href: 'browse.html' }, icon('layout-grid'), 'Browse'),
        el('a', { class: 'btn btn-ghost', href: 'claims.html' }, icon('hand'), myOpenClaims ? 'My claims (' + myOpenClaims + ' waiting)' : 'My claims')),
      el('h2', { class: 'section-title' }, 'My recent reports'), recentList,
      el('h2', { class: 'section-title' }, 'Latest notifications'), noteList);
    U.ui.refreshIcons();
  }

  U.dashboard = { init: init };
})(window.UCLF);
