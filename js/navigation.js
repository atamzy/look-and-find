/* ==========================================================================
   LOOK & FIND  |  js/navigation.js
   --------------------------------------------------------------------------
   PURPOSE : Builds the navigation shared by every page, so no page repeats it.
             DESKTOP : left sidebar + right discovery panel
             MOBILE  : top bar (profile picture, logo, search), slide-in drawer,
                       bottom nav (Home / Search / Notifications)
             ALL     : floating + create button, dark-mode switch, auth guard
   HOW     : Each page has <main id="page-content">. mount() wraps it in the
             three-column layout and adds everything else around it.
             <body data-page="home"> tells us which link is the current page.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, avatar = U.ui.avatar;

  var root = document.body.dataset.root || '';   // "../" for pages inside /admin
  var page = document.body.dataset.page || '';   // which page we are on
  var href = function (path) { return root + path; };


  /* ---------- MENU DEFINITIONS ---------------------------------------------- */
  var MAIN_LINKS = [
    { id: 'home',          label: 'Home',          icon: 'house',  url: 'index.html' },
    { id: 'search',        label: 'Search',        icon: 'search', url: 'search.html' },
    { id: 'notifications', label: 'Notifications', icon: 'bell',   url: 'notifications.html', badge: true },
    { id: 'profile',       label: 'Profile',       icon: 'user',   url: 'profile.html' }
  ];
  var ITEM_LINKS = [
    { id: 'my-lost',  label: 'Lost',  icon: 'package-search', url: 'my-lost-items.html' },
    { id: 'my-found', label: 'Found', icon: 'package-check',  url: 'my-found-items.html' }
  ];
  var BOTTOM_LINKS = MAIN_LINKS.slice(0, 3);     // mobile bottom bar: exactly three


  /* ---------- SMALL BUILDING BLOCKS ----------------------------------------- */

  /* Unread notification count (the notification system arrives in Phase 6). */
  function unreadCount(user) {
    return user && U.notifications && U.notifications.unreadCount ? U.notifications.unreadCount(user.id) : 0;
  }

  /* One menu link: icon + label (+ unread badge for notifications). */
  function navLink(item, user) {
    var a = el('a', { class: 'nav-link', href: href(item.url), 'aria-current': item.id === page ? 'page' : null },
      icon(item.icon), el('span', { class: 'label' }, item.label));
    if (item.badge) {
      a.append(el('span', { class: 'badge', 'data-unread': '', hidden: !unreadCount(user) }, String(unreadCount(user))));
    }
    return a;
  }

  function logo() {
    return el('a', { class: 'logo', href: href('index.html'), 'aria-label': 'Look & Find home' },
      el('span', { class: 'logo-mark' }, icon('map-pin')),
      el('span', { class: 'logo-text' }, 'Look & Find'));
  }

  function logoutButton() {
    return el('button', { class: 'nav-link', type: 'button', onclick: function () { U.auth.logout(); } },
      icon('log-out'), el('span', { class: 'label' }, 'Logout'));
  }

  /* The dark-mode row: moon/sun icon, label and a switch. */
  function themeRow() {
    return el('button', {
      class: 'nav-link theme-row', type: 'button', role: 'switch', 'aria-label': 'Dark mode',
      'aria-checked': String(U.theme.get() === 'dark'),
      onclick: function () {
        U.theme.toggle();
        document.querySelectorAll('.theme-row').forEach(function (row) {
          row.setAttribute('aria-checked', String(U.theme.get() === 'dark'));
        });
      }
    },
      el('span', { class: 'i-moon' }, icon('moon')),
      el('span', { class: 'i-sun' }, icon('sun')),
      el('span', { class: 'label' }, 'Dark mode'),
      el('span', { class: 'switch' }));
  }

  /* The list used by BOTH the sidebar and the mobile drawer.
     includeMain = true for the sidebar (adds Home/Search/Notifications/Profile). */
  function menuList(user, includeMain) {
    var rows = [];

    if (includeMain) MAIN_LINKS.forEach(function (i) { rows.push(el('li', null, navLink(i, user))); });

    rows.push(el('li', { class: 'nav-group' }, 'Items'));
    ITEM_LINKS.forEach(function (i) { rows.push(el('li', null, navLink(i, user))); });

    rows.push(el('li', { class: 'nav-divider', role: 'separator' }));
    rows.push(el('li', null, themeRow()));
    rows.push(el('li', null, navLink({ id: 'settings', label: 'Settings', icon: 'settings', url: 'settings.html' }, user)));
    if (user && user.role === 'admin') {
      rows.push(el('li', null, navLink({ id: 'admin', label: 'Admin', icon: 'layout-dashboard', url: 'admin/admin-dashboard.html' }, user)));
    }
    rows.push(el('li', null, logoutButton()));

    return el('ul', { class: 'nav-list' }, rows);
  }


  /* ---------- DESKTOP: SIDEBAR AND DISCOVERY PANEL --------------------------- */
  function buildSidebar(user) {
    return el('aside', { class: 'col-left', 'aria-label': 'Main navigation' },
      logo(), el('nav', null, menuList(user, true)));
  }

  /* Right column. feed.js (renderDiscovery) fills each [data-slot] with real data on every page. */
  function buildDiscoveryPanel() {
    function section(title, slot) {
      return el('section', { class: 'panel' }, el('h2', null, title), el('div', { 'data-slot': slot }));
    }
    return el('aside', { class: 'col-right', 'aria-label': 'Discover' },
      section('Trending lost items', 'trending-lost'),
      section('Trending found items', 'trending-found'),
      section('Most liked', 'liked'),
      section('Recently published', 'recent'),
      section('Popular categories', 'categories'));
  }


  /* ---------- MOBILE: TOP BAR, BOTTOM NAV, DRAWER ---------------------------- */

  /* Profile picture (opens drawer) | logo | search button on the right. */
  function buildTopBar(user, openDrawer) {
    var profileButton = el('button', { class: 'avatar', type: 'button', 'aria-label': 'Open menu',
                                       'aria-controls': 'drawer', onclick: openDrawer });
    if (user && user.avatar) profileButton.append(el('img', { src: user.avatar, alt: '' }));
    else profileButton.append(user ? (user.fullName || user.username).slice(0, 1).toUpperCase() : 'G');

    return el('header', { class: 'topbar' },
      profileButton,
      logo(),
      el('a', { class: 'icon-btn', href: href('search.html'), 'aria-label': 'Search' }, icon('search')));
  }

  /* Fixed bottom bar with exactly three buttons. */
  function buildBottomNav(user) {
    return el('nav', { class: 'bottom-nav', 'aria-label': 'Primary' }, BOTTOM_LINKS.map(function (item) {
      var a = el('a', { href: href(item.url), 'aria-current': item.id === page ? 'page' : null },
        icon(item.icon), el('span', null, item.label));
      if (item.badge) a.append(el('span', { class: 'badge', 'data-unread': '', hidden: !unreadCount(user) }, String(unreadCount(user))));
      return a;
    }));
  }

  /* The slide-in drawer and its dimmed backdrop. */
  function buildDrawer(user) {
    var backdrop = el('div', { class: 'backdrop' });
    var closeButton = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close menu' }, icon('x'));

    var drawer = el('aside', { class: 'drawer', id: 'drawer', 'aria-label': 'Menu', 'aria-hidden': 'true' },
      el('div', { class: 'drawer-top' }, avatar(user, 'avatar-lg'), closeButton),
      el('a', { class: 'drawer-user', href: href('profile.html') },
        el('h2', null, user ? user.fullName : 'Guest'),
        el('span', { class: 'handle' }, user ? '@' + user.username : '')),
      el('nav', null, menuList(user, false)));

    return { backdrop: backdrop, drawer: drawer, closeButton: closeButton };
  }


  /* ---------- FLOATING CREATE (+) BUTTON ------------------------------------- */
  function buildFab() {
    var scrim = el('div', { class: 'fab-scrim' });          // click outside to close
    var button = el('button', { class: 'fab', type: 'button', 'aria-label': 'Create post',
                                'aria-expanded': 'false', 'aria-haspopup': 'menu' }, icon('plus'));
    var menu = el('div', { class: 'fab-menu', role: 'menu' },
      el('a', { href: href('report-lost.html'),  role: 'menuitem' }, icon('package-search'), 'Report a Lost Item'),
      el('a', { href: href('report-found.html'), role: 'menuitem' }, icon('package-check'),  'Report a Found Item'));

    return { scrim: scrim, button: button, menu: menu, wrap: el('div', { class: 'fab-wrap' }, menu, button) };
  }


  /* ---------- MOUNT: assemble everything ------------------------------------- */
  function mount() {
    var main = document.getElementById('page-content');
    if (!main) return;                                      // login/register have no shell

    // Auth guard: send logged-out visitors to the login page.
    var user = U.currentUser();
    if (U.config.requireAuth && !user) { location.replace(href('login.html')); return; }

    var drawerParts = buildDrawer(user);
    var fab = buildFab();

    // Drawer open / close (also locks page scrolling while open)
    function openDrawer() {
      drawerParts.drawer.classList.add('is-open');
      drawerParts.backdrop.classList.add('is-open');
      drawerParts.drawer.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      drawerParts.closeButton.focus();
    }
    function closeDrawer() {
      drawerParts.drawer.classList.remove('is-open');
      drawerParts.backdrop.classList.remove('is-open');
      drawerParts.drawer.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('no-scroll');
    }
    drawerParts.closeButton.addEventListener('click', closeDrawer);
    drawerParts.backdrop.addEventListener('click', closeDrawer);   // click outside closes

    // Wrap the page's <main> in the centre column of the three-column layout
    var centre = el('div', { class: 'col-center' });
    main.before(centre);
    centre.append(main);
    document.body.prepend(el('div', { class: 'app-shell' }, buildSidebar(user), centre, buildDiscoveryPanel()));
    document.body.append(buildTopBar(user, openDrawer), buildBottomNav(user),
      drawerParts.backdrop, drawerParts.drawer, fab.scrim, fab.wrap);

    /* Floating + button behaviour:
       - visible when the page is at the top,
       - hidden as soon as the user scrolls down,
       - visible again when they scroll back to the top,
       - visible on every freshly opened page (this code runs on each page load). */
    function setMenuOpen(open) {
      fab.menu.classList.toggle('is-open', open);
      fab.scrim.classList.toggle('is-open', open);
      fab.button.setAttribute('aria-expanded', String(open));
    }
    fab.button.addEventListener('click', function () { setMenuOpen(!fab.menu.classList.contains('is-open')); });
    fab.scrim.addEventListener('click', function () { setMenuOpen(false); });

    var waiting = false;
    function syncFab() {
      var scrolledAway = window.scrollY > 8;
      fab.wrap.classList.toggle('is-hidden', scrolledAway);
      if (scrolledAway) setMenuOpen(false);
      waiting = false;
    }
    window.addEventListener('scroll', function () {            // throttled with requestAnimationFrame
      if (!waiting) { waiting = true; requestAnimationFrame(syncFab); }
    }, { passive: true });
    syncFab();

    // Another browser tab changed stored data (e.g. a new notification): refresh the badges
    window.addEventListener('storage', function () { updateBadges(); });

    // Escape closes the drawer and the + menu
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { closeDrawer(); setMenuOpen(false); }
    });
  }

  /* Refresh every unread badge (used by the notification system in Phase 6). */
  function updateBadges() {
    var count = unreadCount(U.currentUser());
    document.querySelectorAll('[data-unread]').forEach(function (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = !count;
    });
  }

  U.nav = { mount: mount, updateBadges: updateBadges };
})(window.UCLF);
