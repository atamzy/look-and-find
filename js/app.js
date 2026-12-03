/* ==========================================================================
   LOOK & FIND  |  js/app.js
   --------------------------------------------------------------------------
   PURPOSE : Start-up script. Loaded LAST on every page; decides what to run
             for the page being opened (from <body data-page="...">).
   ORDER   : 1. make sure the demo admin and demo data exist
             2. page-specific setup (login / register / home / profile / report forms / my items / post details / notifications / search)
             3. build the shared navigation
             4. icons and any "flash" message from a previous page
   ========================================================================== */
(function (U) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    var page = document.body.dataset.page;

    // 1. Demo administrator and sample data (each only created once)
    await U.auth.ensureAdmin();
    await U.seed.run();

    // 2. Page-specific setup
    if (page === 'login')    U.auth.initLogin();
    if (page === 'register') U.auth.initRegister();

    // 3. Navigation and access checks (nothing to build on login/register).
    //    Admin pages get the admin shell (administrators only); all others the social shell.
    if (/^admin-/.test(page)) { if (!U.admin.mount()) return; }
    else U.nav.mount();

    // 4. Fill the desktop discovery panel (it appears on every page inside the shell)
    U.feed.renderDiscovery();

    // 5. Content for pages that sit inside the app shell
    if (page === 'home')    U.feed.init();
    if (page === 'profile') U.profile.init();
    if (page === 'report-lost' || page === 'report-found') U.postForm.init();
    if (page === 'my-lost' || page === 'my-found')         U.myItems.init();
    if (page === 'details') U.itemDetails.init();
    if (page === 'notifications') U.notifications.initPage();
    if (page === 'search') U.search.init();
    if (page === 'claims') U.claims.initPage();
    if (page === 'settings') U.settings.init();
    if (page === 'browse') U.browse.init();
    if (page === 'dashboard') U.dashboard.init();
    if (page === 'admin-dashboard') U.admin.initDashboard();
    if (page === 'admin-users')     U.admin.initUsers();
    if (page === 'admin-reports')   U.admin.initReports();
    if (page === 'admin-claims')    U.admin.initClaims();

    U.ui.initTabs();
    U.ui.refreshIcons();
    U.ui.showFlash();
  });
})(window.UCLF);
