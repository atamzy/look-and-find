/* ==========================================================================
   LOOK & FIND  |  js/admin.js
   --------------------------------------------------------------------------
   PURPOSE : The administrator area (pages inside /admin):
               admin-dashboard.html  statistics, status monitor, recent activity
               manage-users.html     view users, suspend or reactivate accounts
               manage-reports.html   reported content + all posts (delete, monitor)
               manage-claims.html    every claim request and its outcome
   ACCESS  : Only the administrator account. Anyone else is sent away.
   NOTE    : Demonstration only: access control here runs in the browser, so
             it is not real security (see README).
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  /* Admin pages live in /admin, so links back to the main app start with "../". */
  var APP = '../';
  var PAGE = document.body.dataset.page || '';

  var NAV = [
    { id: 'admin-dashboard', label: 'Dashboard',       icon: 'layout-dashboard', url: 'admin-dashboard.html' },
    { id: 'admin-users',     label: 'Users',           icon: 'users',            url: 'manage-users.html' },
    { id: 'admin-reports',   label: 'Reports & posts', icon: 'flag',             url: 'manage-reports.html' },
    { id: 'admin-claims',    label: 'Claims',          icon: 'hand',             url: 'manage-claims.html' }
  ];


  /* ======================= DATA HELPERS ===================================== */
  var users = function () { return S.get('users', []); };
  var posts = function () { return S.get('posts', []); };
  var claims = function () { return S.get('claims', []); };
  var reports = function () { return S.get('reports', []); };
  var byId = function (list, id) { return list.find(function (x) { return x.id === id; }) || null; };
  var nameOf = function (id) { var u = byId(users(), id); return u ? u.fullName : 'Deleted user'; };
  var newestFirst = function (a, b) { return b.createdAt.localeCompare(a.createdAt); };
  var shortDate = function (iso) { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

  /* "Recovered": a lost item whose owner got it back (Claimed) or a found
     item that was handed over to its owner (Handed Over). */
  function isRecovered(p) { return (p.type === 'lost' && p.status === 'Claimed') || (p.type === 'found' && p.status === 'Handed Over'); }

  function stats() {
    var all = posts();
    return {
      users: users().filter(function (u) { return u.role === 'user'; }).length,
      lost: all.filter(function (p) { return p.type === 'lost'; }).length,
      found: all.filter(function (p) { return p.type === 'found'; }).length,
      recovered: all.filter(isRecovered).length,
      pendingClaims: claims().filter(function (c) { return c.status === 'Pending'; }).length,
      openReports: reports().filter(function (r) { return r.status === 'Open'; }).length
    };
  }


  /* ======================= SHELL: access check, header, navigation =========== */
  function mount() {
    var me = U.currentUser();
    if (!me) { location.replace(APP + 'login.html'); return false; }
    if (me.role !== 'admin') {                                   // logged in, but not the administrator
      U.ui.flash('That area is for administrators only.');
      location.replace(APP + 'index.html');
      return false;
    }

    document.getElementById('page-content').classList.add('admin-main');

    var themeButton = el('button', { class: 'icon-btn theme-btn', type: 'button', 'aria-label': 'Switch light or dark mode',
      onclick: function () { U.theme.toggle(); } },
      el('span', { class: 'i-moon' }, icon('moon')), el('span', { class: 'i-sun' }, icon('sun')));

    document.body.prepend(el('header', { class: 'admin-header' },
      el('div', { class: 'admin-bar' },
        el('a', { class: 'logo', href: 'admin-dashboard.html' },
          el('span', { class: 'logo-mark' }, icon('shield-check')), el('span', { class: 'logo-text' }, 'Look & Find'), el('span', { class: 'chip' }, 'Admin')),
        el('nav', { class: 'admin-nav', 'aria-label': 'Admin' }, NAV.map(function (n) {
          return el('a', { href: n.url, 'aria-current': n.id === PAGE ? 'page' : null }, icon(n.icon), n.label);
        })),
        el('div', { class: 'admin-tools' },
          el('a', { class: 'btn btn-ghost btn-sm', href: APP + 'index.html' }, icon('house'), 'View app'),
          themeButton,
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Log out', onclick: function () { U.auth.logout(); } }, icon('log-out'))))));
    return true;
  }


  /* ======================= SMALL BUILDING BLOCKS ============================= */

  /* A table inside a horizontally scrollable box. rows = arrays of cell contents. */
  function table(headers, rows, emptyText) {
    if (!rows.length) {
      return el('div', { class: 'empty' }, el('span', { class: 'ring' }, icon('inbox')), el('p', null, emptyText || 'Nothing to show.'));
    }
    return el('div', { class: 'table-wrap' }, el('table', { class: 'data' },
      el('thead', null, el('tr', null, headers.map(function (h) { return el('th', null, h); }))),
      el('tbody', null, rows.map(function (r) { return el('tr', null, r.map(function (cell) { return el('td', null, cell); })); }))));
  }

  var chip = function (text, cls) { return el('span', { class: 'chip ' + (cls || '') }, text); };
  var typeChip = function (p) { return chip(p.type === 'lost' ? 'Looking For' : 'Found Item', p.type === 'lost' ? 'warn' : ''); };

  /* A person: picture + name + @username. */
  function person(user) {
    if (!user) return el('span', { class: 'muted-text' }, 'Deleted user');
    return el('span', { class: 'cell-user' }, U.ui.avatar(user),
      el('span', { class: 'cell-user-text' }, el('strong', null, user.fullName), el('span', { class: 'muted-text' }, '@' + user.username)));
  }

  function tabsRow(items, current, onPick) {
    return el('div', { class: 'tabs', role: 'tablist' }, items.map(function (t) {
      return el('button', { class: 'tab', role: 'tab', 'aria-selected': String(current === t[0]), onclick: function () { onPick(t[0]); } }, t[1]);
    }));
  }

  /* Delete a post as administrator: confirm, remove, tell the owner. */
  async function deletePost(post, done) {
    var yes = await U.ui.confirm({ title: 'Delete this post?', danger: true, confirmLabel: 'Delete post',
      message: '"' + post.itemName + '" and everything attached to it (likes, comments, claims, reports) will be removed. The owner will be told.' });
    if (!yes) return;
    var owner = post.userId, name = post.itemName, me = U.currentUser();
    var result = U.posts.remove(post.id);                                  // admins are allowed to delete any post
    if (!result.ok) return U.ui.toast(result.error, 'error');
    U.notifications.notify({ userId: owner, type: 'admin_removed', actorId: me.id, note: name });
    U.ui.toast('Post deleted.');
    if (done) done();
  }


  /* ======================= DASHBOARD ========================================= */

  /* The latest things that happened on the platform, newest first. */
  function recentActivity() {
    var events = [], P = posts(), now;
    function add(at, iconName, text) { if (at) events.push({ at: at, icon: iconName, text: text }); }
    function title(id) { var p = byId(P, id); return p ? p.itemName : null; }

    users().forEach(function (u) { if (u.role === 'user') add(u.createdAt, 'user-plus', u.fullName + ' joined Look & Find'); });
    P.forEach(function (p) { add(p.createdAt, p.type === 'lost' ? 'package-search' : 'package-check',
      nameOf(p.userId) + ' reported a ' + p.type + ' item: ' + p.itemName); });
    claims().forEach(function (c) {
      var t = title(c.postId); if (!t) return;
      add(c.createdAt, 'hand', c.claimantName + ' claimed "' + t + '"');
      if (c.decidedAt) add(c.decidedAt, c.status === 'Accepted' ? 'badge-check' : 'circle-x', 'Claim on "' + t + '" was ' + c.status.toLowerCase());
    });
    reports().forEach(function (r) { var t = title(r.postId); if (t) add(r.createdAt, 'flag', nameOf(r.reporterId) + ' reported "' + t + '" (' + r.reason + ')'); });
    S.get('status_history', []).forEach(function (h) {
      var t = title(h.postId); if (t && h.from) add(h.at, 'refresh-cw', '"' + t + '" changed from ' + h.from + ' to ' + h.to);
    });
    return events.sort(function (a, b) { return b.at.localeCompare(a.at); }).slice(0, 10);
  }

  /* Bars showing how many posts sit in each status. */
  function statusMonitor(title, type, statuses) {
    var list = posts().filter(function (p) { return p.type === type; });
    var total = list.length || 1;
    return el('section', { class: 'panel' }, el('h2', null, title + ' (' + list.length + ')'),
      statuses.map(function (s) {
        var n = list.filter(function (p) { return p.status === s; }).length;
        return el('div', { class: 'bar-row' }, el('span', null, s),
          el('span', { class: 'bar' }, el('span', { style: 'width:' + Math.round(n / total * 100) + '%' })), el('strong', null, String(n)));
      }));
  }

  function initDashboard() {
    var host = document.getElementById('admin-root'), s = stats();

    function card(iconName, number, label, href) {
      return el('a', { class: 'stat-card panel', href: href || '#', 'aria-label': label + ': ' + number },
        el('span', { class: 'stat-icon' }, icon(iconName)), el('span', { class: 'num' }, String(number)), el('span', { class: 'label' }, label));
    }

    var feed = recentActivity();
    host.replaceChildren(
      el('h1', null, 'Dashboard'),
      el('div', { class: 'stat-grid' },
        card('users', s.users, 'Registered users', 'manage-users.html'),
        card('package-search', s.lost, 'Lost-item posts', 'manage-reports.html#posts'),
        card('package-check', s.found, 'Found-item posts', 'manage-reports.html#posts'),
        card('badge-check', s.recovered, 'Recovered items', 'manage-reports.html#posts'),
        card('hand', s.pendingClaims, 'Pending claims', 'manage-claims.html'),
        card('flag', s.openReports, 'Open reports', 'manage-reports.html')),
      el('div', { class: 'admin-cols' },
        el('div', { class: 'admin-stack' },
          statusMonitor('Lost items by status', 'lost', U.status.LOST),
          statusMonitor('Found items by status', 'found', U.status.FOUND)),
        el('section', { class: 'panel' }, el('h2', null, 'Recent activity'),
          feed.length ? el('ul', { class: 'activity-feed' }, feed.map(function (e) {
            return el('li', null, el('span', { class: 'note-icon' }, icon(e.icon)),
              el('span', { class: 'note-text' }, el('span', null, e.text), el('span', { class: 'note-time' }, U.ui.timeAgo(e.at))));
          })) : el('p', { class: 'field-help' }, 'Nothing has happened yet.'))));
    U.ui.refreshIcons();
  }


  /* ======================= USERS ============================================= */
  function initUsers() {
    var host = document.getElementById('admin-root'), me = U.currentUser();
    var term = '';

    var search = el('input', { class: 'input', type: 'search', placeholder: 'Search name, username or email', 'aria-label': 'Search users' });
    var area = el('div');

    function toggleSuspend(user) {
      var suspend = user.status !== 'banned';
      U.ui.confirm({ title: suspend ? 'Suspend this account?' : 'Reactivate this account?', danger: suspend,
        confirmLabel: suspend ? 'Suspend' : 'Reactivate',
        message: suspend ? user.fullName + ' will be logged out and will not be able to log in until reactivated. Their posts stay visible.'
                         : user.fullName + ' will be able to log in again.' })
        .then(function (yes) {
          if (!yes) return;
          var list = users(), target = byId(list, user.id);
          target.status = suspend ? 'banned' : 'active';
          S.set('users', list);
          U.ui.toast(suspend ? 'Account suspended.' : 'Account reactivated.');
          draw();
        });
    }

    function draw() {
      var q = term.trim().toLowerCase();
      var list = users().filter(function (u) { return !q || [u.fullName, u.username, u.email].join(' ').toLowerCase().indexOf(q) !== -1; })
        .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
      var P = posts(), C = claims();

      area.replaceChildren(table(['User', 'Email', 'Joined', 'Posts', 'Claims', 'Status', 'Actions'],
        list.map(function (u) {
          var isAdmin = u.role === 'admin', suspended = u.status === 'banned';
          var actions = el('span', { class: 'cell-actions' },
            el('a', { class: 'btn btn-ghost btn-sm', href: APP + 'profile.html?u=' + encodeURIComponent(u.username) }, 'View'));
          if (!isAdmin) {
            actions.append(el('button', { class: 'btn btn-ghost btn-sm' + (suspended ? '' : ' danger-text'), type: 'button',
              onclick: function () { toggleSuspend(u); } }, suspended ? 'Reactivate' : 'Suspend'));
          }
          return [person(u), u.email, shortDate(u.createdAt),
            String(P.filter(function (p) { return p.userId === u.id; }).length),
            String(C.filter(function (c) { return c.claimantId === u.id; }).length),
            isAdmin ? chip('Administrator') : suspended ? chip('Suspended', 'warn') : chip('Active', 'ok'), actions];
        }), 'No users match your search.'));
      U.ui.refreshIcons();
    }

    var timer;
    search.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { term = search.value; draw(); }, 150); });
    host.replaceChildren(el('h1', null, 'Users'), el('div', { class: 'filters' }, search), area);
    draw();
  }


  /* ======================= REPORTS AND POSTS ================================= */
  function initReports() {
    var host = document.getElementById('admin-root');
    var tab = location.hash === '#posts' ? 'posts' : 'reports';
    var filter = { type: '', status: '', q: '' };

    /* --- Reported content --- */
    function reportsView() {
      var list = reports().slice().sort(function (a, b) {
        if ((a.status === 'Open') !== (b.status === 'Open')) return a.status === 'Open' ? -1 : 1;     // open ones first
        return newestFirst(a, b);
      });
      if (!list.length) return el('div', { class: 'empty' }, el('span', { class: 'ring' }, icon('shield-check')),
        el('h2', null, 'No reports'), el('p', null, 'When someone reports a post it will appear here for review.'));

      return el('div', { class: 'claim-list' }, list.map(function (r) {
        var post = byId(posts(), r.postId);
        var actions = el('div', { class: 'row' });
        if (r.status === 'Open') {
          if (post) actions.append(el('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: function () { deletePost(post, draw); } }, icon('trash-2'), 'Delete post'));
          actions.append(
            el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { U.reports.setStatus(r.id, 'Dismissed'); U.ui.toast('Report dismissed.'); draw(); } }, 'Dismiss'),
            el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { U.reports.setStatus(r.id, 'Resolved'); U.ui.toast('Report marked as resolved.'); draw(); } }, 'Mark resolved'));
        }
        return el('article', { class: 'panel claim-card' },
          el('div', { class: 'post-head' }, el('div', { class: 'post-meta' },
            el('h3', null, post ? el('a', { class: 'user-link', href: APP + 'item-details.html?id=' + encodeURIComponent(post.id) }, post.itemName) : 'Post removed'),
            el('span', { class: 'where' }, 'Reported by ' + nameOf(r.reporterId) + ' · ' + U.ui.timeAgo(r.createdAt))),
            chip(r.status, r.status === 'Open' ? 'warn' : 'muted')),
          el('div', { class: 'claim-text' }, el('strong', null, r.reason), r.note ? el('p', { class: 'pre' }, r.note) : null),
          post ? el('p', { class: 'claim-item' }, typeChip(post), 'Posted by ' + nameOf(post.userId)) : null,
          actions);
      }));
    }

    /* --- All posts (monitor statuses, delete inappropriate posts) --- */
    function postsView() {
      var reportCount = {};
      reports().forEach(function (r) { reportCount[r.postId] = (reportCount[r.postId] || 0) + 1; });

      var q = filter.q.trim().toLowerCase();
      var list = posts().filter(function (p) {
        return (!filter.type || p.type === filter.type) && (!filter.status || p.status === filter.status) &&
               (!q || [p.itemName, p.location, nameOf(p.userId)].join(' ').toLowerCase().indexOf(q) !== -1);
      }).sort(newestFirst);

      var allStatuses = U.status.LOST.concat(U.status.FOUND.filter(function (s) { return U.status.LOST.indexOf(s) === -1; }));
      var typeSel = el('select', { class: 'input', 'aria-label': 'Post type' }, el('option', { value: '' }, 'All types'),
        el('option', { value: 'lost', selected: filter.type === 'lost' }, 'Looking For'), el('option', { value: 'found', selected: filter.type === 'found' }, 'Found Items'));
      var statusSel = el('select', { class: 'input', 'aria-label': 'Status' }, el('option', { value: '' }, 'Any status'),
        allStatuses.map(function (s) { return el('option', { value: s, selected: filter.status === s }, s); }));
      var qBox = el('input', { class: 'input', type: 'search', value: filter.q, placeholder: 'Search item, place or person', 'aria-label': 'Search posts' });
      typeSel.addEventListener('change', function () { filter.type = typeSel.value; draw(); });
      statusSel.addEventListener('change', function () { filter.status = statusSel.value; draw(); });
      var timer; qBox.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { filter.q = qBox.value; draw(true); }, 150); });

      return el('div', { class: 'admin-stack' }, el('div', { class: 'filters' }, qBox, typeSel, statusSel),
        table(['Item', 'Type', 'Posted by', 'Status', 'Posted', 'Reports', 'Actions'],
          list.map(function (p) {
            return [el('a', { class: 'user-link', href: APP + 'item-details.html?id=' + encodeURIComponent(p.id) }, el('strong', null, p.itemName)),
              typeChip(p), person(byId(users(), p.userId)), chip(p.status, U.status.chipClass(p.status)), shortDate(p.createdAt),
              String(reportCount[p.id] || 0),
              el('span', { class: 'cell-actions' },
                el('a', { class: 'btn btn-ghost btn-sm', href: APP + 'item-details.html?id=' + encodeURIComponent(p.id) }, 'View'),
                el('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: function () { deletePost(p, draw); } }, 'Delete'))];
          }), 'No posts match.'));
    }

    function draw(keepFocus) {
      var open = reports().filter(function (r) { return r.status === 'Open'; }).length;
      host.replaceChildren(el('h1', null, 'Reports & posts'),
        tabsRow([['reports', 'Reported content' + (open ? ' (' + open + ')' : '')], ['posts', 'All posts (' + posts().length + ')']], tab,
          function (t) { tab = t; draw(); }),
        tab === 'reports' ? reportsView() : postsView());
      U.ui.refreshIcons();
      if (keepFocus) { var box = host.querySelector('input[type="search"]'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } }
    }
    draw();
  }


  /* ======================= CLAIMS ============================================ */
  function initClaims() {
    var host = document.getElementById('admin-root');
    var tab = 'all';

    function view(c) {                                    // full text of a claim (admins may read it)
      var post = byId(posts(), c.postId);
      U.ui.modal({ title: 'Claim details',
        body: el('div', { class: 'modal-form' },
          el('p', { class: 'modal-text' }, el('strong', null, c.claimantName), ' claimed ', el('strong', null, post ? post.itemName : 'a removed post')),
          el('div', { class: 'claim-text' }, el('strong', null, 'Ownership explanation'), el('p', { class: 'pre' }, c.ownershipExplanation)),
          c.identifyingDetails ? el('div', { class: 'claim-text' }, el('strong', null, 'Identifying details'), el('p', { class: 'pre' }, c.identifyingDetails)) : null),
        actions: [{ label: 'Close', kind: 'ghost', onClick: function (close) { close(); } }] });
    }

    function draw() {
      var all = claims().slice().sort(newestFirst);
      var n = function (s) { return all.filter(function (c) { return c.status === s; }).length; };
      var shown = all.filter(function (c) { return tab === 'all' || c.status === tab; });
      var CHIP = { Pending: 'warn', Accepted: 'ok', Rejected: 'muted' };

      host.replaceChildren(el('h1', null, 'Claims'),
        tabsRow([['all', 'All (' + all.length + ')'], ['Pending', 'Pending (' + n('Pending') + ')'], ['Accepted', 'Accepted (' + n('Accepted') + ')'], ['Rejected', 'Rejected (' + n('Rejected') + ')']], tab,
          function (t) { tab = t; draw(); }),
        table(['Item', 'Claimant', 'Finder', 'Status', 'Submitted', 'Decided', 'Actions'], shown.map(function (c) {
          var post = byId(posts(), c.postId);
          return [post ? el('a', { class: 'user-link', href: APP + 'item-details.html?id=' + encodeURIComponent(post.id) }, el('strong', null, post.itemName)) : 'Removed post',
            person(byId(users(), c.claimantId)), post ? person(byId(users(), post.userId)) : '-', chip(c.status, CHIP[c.status]),
            shortDate(c.createdAt), c.decidedAt ? shortDate(c.decidedAt) : '-',
            el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { view(c); } }, 'View')];
        }), 'No claims here.'));
      U.ui.refreshIcons();
    }
    draw();
  }

  U.admin = { mount: mount, stats: stats, initDashboard: initDashboard, initUsers: initUsers, initReports: initReports, initClaims: initClaims };
})(window.UCLF);
