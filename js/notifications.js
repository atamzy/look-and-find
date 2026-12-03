/* ==========================================================================
   LOOK & FIND  |  js/notifications.js
   --------------------------------------------------------------------------
   PURPOSE : In-app notifications: the records (other modules call notify())
             and the notifications page (notifications.html).
   RECORD  : { id, userId (who receives it), type, actorId (who caused it),
               postId, claimId, note (extra text), read, createdAt }
   TYPES   : like | comment | repost | reply | comment_like | mention |
             claim_submitted | claim_accepted | claim_rejected | status |
             admin_removed
   SCOPE   : Each notification belongs to ONE user and is only ever shown to
             that user. They persist between logins in the same browser.
   NOTE    : No browser push, email or SMS is used. Everything is in-app.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;


  /* ======================= DATA LAYER ======================================= */

  /* Create a notification for n.userId. Nothing is created when someone acts
     on their own post. Repeats are filtered out: one "like" per person per
     post, and any identical event within 30 seconds counts once. */
  function notify(n) {
    if (!n.userId || n.userId === n.actorId) return;

    var all = S.get('notifications', []);

    // Likes: one notification per person per post, ever.
    if (n.type === 'like' && all.some(function (x) {
      return x.type === 'like' && x.userId === n.userId && x.actorId === n.actorId && x.postId === n.postId;
    })) return;

    // Everything else: the same event repeated within 30 seconds is one notification.
    if (all.some(function (x) {
      return x.userId === n.userId && x.type === n.type && x.actorId === (n.actorId || null) &&
             x.postId === (n.postId || null) && x.claimId === (n.claimId || null) &&
             Date.now() - new Date(x.createdAt).getTime() < 30000;
    })) return;

    all.push({ id: S.uid('note'), userId: n.userId, type: n.type, actorId: n.actorId || null,
               postId: n.postId || null, claimId: n.claimId || null, note: n.note || null, read: false,
               createdAt: new Date().toISOString() });
    S.set('notifications', all);
  }

  /* One user's notifications, newest first. */
  function list(userId) {
    return S.get('notifications', [])
      .filter(function (n) { return n.userId === userId; })
      .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
  }

  function unreadCount(userId) {
    return list(userId).filter(function (n) { return !n.read; }).length;
  }

  /* Only the notification's own recipient can mark it read. */
  function markRead(id, userId) {
    var all = S.get('notifications', []);
    all.forEach(function (n) { if (n.id === id && n.userId === userId) n.read = true; });
    S.set('notifications', all);
  }

  function markAllRead(userId) {
    var all = S.get('notifications', []);
    all.forEach(function (n) { if (n.userId === userId) n.read = true; });
    S.set('notifications', all);
  }


  /* ======================= NOTIFICATION PAGE ================================= */

  /* Icon for each type. */
  var TYPE_ICON = {
    like: 'heart', comment: 'message-circle', repost: 'repeat-2', reply: 'corner-down-right',
    comment_like: 'heart', mention: 'at-sign', admin_removed: 'shield-alert',
    claim_submitted: 'hand', claim_accepted: 'badge-check', claim_rejected: 'circle-x', status: 'refresh-cw'
  };

  /* Work out the wording and the page to open for one notification.
     Returns { nodes: [...text pieces], href }. */
  function describe(n, users, posts) {
    var actor = users.find(function (u) { return u.id === n.actorId; });
    var post = posts.find(function (p) { return p.id === n.postId; });
    var who = el('strong', null, actor ? actor.fullName : 'Someone');
    var item = el('strong', null, post ? post.itemName : 'a post');

    var postLink = post ? 'item-details.html?id=' + encodeURIComponent(post.id) : null;
    var nodes, href = postLink;

    switch (n.type) {
      case 'like':            nodes = [who, ' liked your post ', item]; break;
      case 'comment':         nodes = [who, ' commented on your post ', item]; href = postLink && postLink + '#comments'; break;
      case 'repost':          nodes = [who, ' reposted your post ', item]; break;
      case 'reply':           nodes = [who, ' replied to your comment on ', item]; href = postLink && postLink + '#comments'; break;
      case 'comment_like':    nodes = [who, ' liked your comment on ', item]; href = postLink && postLink + '#comments'; break;
      case 'mention':         nodes = [who, ' mentioned you in a comment on ', item]; href = postLink && postLink + '#comments'; break;
      case 'claim_submitted': nodes = [who, ' submitted a claim request for ', item]; break;
      case 'claim_accepted':  nodes = ['Your claim request for ', item, ' was accepted']; break;
      case 'claim_rejected':  nodes = ['Your claim request for ', item, ' was rejected']; break;
      case 'status':          nodes = ['The status of ', item, ' was updated']; break;
      case 'admin_removed':   nodes = ['An administrator removed your post ', el('strong', null, n.note || 'a post'), ' for breaking the rules']; href = null; break;
      default:                nodes = ['New activity on ', item];
    }
    // Claim notifications open the claim record once the claim pages exist (Phase 8)
    if (n.claimId && n.type.indexOf('claim_') === 0) href = 'claims.html?id=' + encodeURIComponent(n.claimId);
    return { nodes: nodes, href: href };
  }

  /* Build the notifications page. */
  function initPage() {
    var host = document.getElementById('notes-root');
    var me = U.currentUser();
    if (!host || !me) return;

    var filter = 'all';                                     // "all" or "unread"

    function render() {
      var users = S.get('users', []), posts = S.get('posts', []);
      var items = list(me.id);
      var unread = items.filter(function (n) { return !n.read; });
      var shown = filter === 'unread' ? unread : items;

      // Header with "Mark all as read"
      var markAll = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: !unread.length,
        onclick: function () { markAllRead(me.id); U.nav.updateBadges(); render(); U.ui.toast('All notifications marked as read.'); } },
        icon('check-check'), 'Mark all as read');

      // All / Unread tabs (underline style)
      var tabs = el('div', { class: 'tabs', role: 'tablist' },
        el('button', { class: 'tab', role: 'tab', 'aria-selected': String(filter === 'all'),
          onclick: function () { filter = 'all'; render(); } }, 'All'),
        el('button', { class: 'tab', role: 'tab', 'aria-selected': String(filter === 'unread'),
          onclick: function () { filter = 'unread'; render(); } }, 'Unread' + (unread.length ? ' (' + unread.length + ')' : '')));

      var body;
      if (!shown.length) {
        body = el('div', { class: 'empty' },
          el('span', { class: 'ring' }, icon('bell')),
          el('h2', null, filter === 'unread' ? 'You are all caught up' : 'No notifications yet'),
          el('p', null, filter === 'unread' ? 'Nothing unread right now.'
                                            : 'When people like, comment on or repost your posts, you will see it here.'));
      } else {
        body = el('ul', { class: 'note-list' }, shown.map(function (n) {
          var info = describe(n, users, posts);

          // The main part: opens the related post, and marks the notification as read
          var content = [
            el('span', { class: 'note-icon' }, icon(TYPE_ICON[n.type] || 'bell')),
            el('span', { class: 'note-text' },
              el('span', null, info.nodes),
              el('span', { class: 'note-time' }, U.ui.timeAgo(n.createdAt)))
          ];
          var link = info.href
            ? el('a', { class: 'note-link', href: info.href, onclick: function () { markRead(n.id, me.id); } }, content)
            : el('span', { class: 'note-link' }, content);

          var row = el('li', { class: 'note' + (n.read ? '' : ' is-unread') }, link);

          // Tick button: mark just this one as read
          if (!n.read) {
            row.append(el('button', { class: 'icon-btn note-mark', type: 'button', 'aria-label': 'Mark as read',
              onclick: function () { markRead(n.id, me.id); U.nav.updateBadges(); render(); } }, icon('check')));
          }
          return row;
        }));
      }

      host.replaceChildren(el('div', { class: 'section-head' }, el('h1', null, 'Notifications'), markAll), tabs, body);
      U.ui.refreshIcons();
    }

    render();
  }

  U.notifications = { notify: notify, list: list, unreadCount: unreadCount, markRead: markRead,
                      markAllRead: markAllRead, initPage: initPage };
})(window.UCLF);
