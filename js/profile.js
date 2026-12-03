/* ==========================================================================
   LOOK & FIND  |  js/profile.js
   --------------------------------------------------------------------------
   PURPOSE : The profile page: details, post statistics, recent activity and
             the "Edit profile" form. With ?u=username it shows another person's
             public profile instead (name, join date, stats and their posts).
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  /* One labelled text input with an error line under it. */
  function field(label, name, value) {
    return el('div', { class: 'field' },
      el('label', { for: name }, label),
      el('div', { class: 'input-wrap' },
        el('input', { class: 'input', id: name, name: name, value: value || '', autocomplete: 'off', required: true })),
      el('p', { class: 'field-error', 'data-error-for': name, role: 'alert' }));
  }

  /* Three number tiles: total posts, lost reports, found reports. */
  function statTiles(posts) {
    function tile(number, label) {
      return el('div', { class: 'stat' }, el('strong', null, String(number)), el('span', null, label));
    }
    return el('div', { class: 'stats' },
      tile(posts.length, 'Posts'),
      tile(posts.filter(function (p) { return p.type === 'lost'; }).length, 'Lost reports'),
      tile(posts.filter(function (p) { return p.type === 'found'; }).length, 'Found reports'));
  }

  /* The five most recent posts, or an empty state with a call to action. */
  function recentActivity(posts) {
    if (!posts.length) {
      return el('div', { class: 'empty' },
        el('span', { class: 'ring' }, icon('activity')),
        el('h3', null, 'No activity yet'),
        el('p', null, 'Report a lost or found item and it will show up here.'),
        el('a', { class: 'btn', href: 'report-lost.html' }, 'Create a report'));
    }
    var latest = posts.slice().sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 5);
    return el('ul', { class: 'activity' }, latest.map(function (p) {
      return el('li', null,
        icon(p.type === 'lost' ? 'package-search' : 'package-check'),
        el('span', null, (p.type === 'lost' ? 'Reported lost: ' : 'Reported found: ') + p.itemName),
        el('time', null, U.ui.timeAgo(p.createdAt)));
    }));
  }

  /* The edit form: change name, username and picture. */
  function editForm(user, close) {
    var preview = el('span', { class: 'avatar avatar-lg', 'data-avatar-preview': '' });
    preview.append(user.avatar ? el('img', { src: user.avatar, alt: '' }) : user.fullName.slice(0, 1).toUpperCase());

    var form = el('form', { class: 'panel edit-form', novalidate: true },
      el('h2', null, 'Edit profile'),
      el('div', { class: 'avatar-pick' }, preview,
        el('label', { class: 'btn btn-ghost' }, 'Change picture',
          el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'sr-only' }))),
      field('Full name', 'fullName', user.fullName),
      field('Username', 'username', user.username),
      el('div', { class: 'row' },
        el('button', { class: 'btn', type: 'submit' }, 'Save changes'),
        el('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, 'Cancel')));

    U.auth.bindAvatarPicker(form);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var v = U.auth.values(form);
      var errors = U.auth.validateProfile(v, user.id);
      if (Object.keys(errors).length) return U.auth.showErrors(form, errors);

      // Save the changes to this user's record only
      var users = S.get('users', []);
      var me = users.find(function (u) { return u.id === user.id; });
      me.fullName = v.fullName.trim();
      me.username = v.username.trim().toLowerCase();
      if (form._avatar) me.avatar = form._avatar;

      if (S.set('users', users)) {
        U.ui.flash('Profile updated.');
        location.reload();             // reload so the new picture shows everywhere
      }
    });
    return form;
  }

  /* Another person's public profile (profile.html?u=username).
     Shows their name, username, join date, post counts and their posts.
     Their email address is private and is never shown. */
  function publicProfile(host, username) {
    var target = S.get('users', []).find(function (u) { return u.username === username; });

    if (!target) {
      host.replaceChildren(el('div', { class: 'empty' },
        el('span', { class: 'ring' }, icon('user-x')),
        el('h2', null, 'Profile not found'),
        el('p', null, 'This account does not exist or has been removed.'),
        el('a', { class: 'btn', href: 'index.html' }, 'Back to the feed')));
      U.ui.refreshIcons();
      return;
    }

    var tab = 'lost';                                       // which of their posts to list

    function render() {
      var posts = U.posts.withMeta().filter(function (p) { return p.userId === target.id; });
      var shown = posts.filter(function (p) { return p.type === tab; });
      var count = function (type) { return posts.filter(function (p) { return p.type === type; }).length; };

      var tabs = el('div', { class: 'tabs', role: 'tablist' },
        [['lost', 'Looking For'], ['found', 'Found Items']].map(function (t) {
          return el('button', { class: 'tab', role: 'tab', 'aria-selected': String(tab === t[0]),
            onclick: function () { tab = t[0]; render(); } }, t[1] + ' (' + count(t[0]) + ')');
        }));

      var list = shown.length
        ? el('section', { class: 'feed' }, shown.map(function (p) { return U.feed.postCard(p); }))
        : el('div', { class: 'empty' },
            el('span', { class: 'ring' }, icon(tab === 'lost' ? 'package-search' : 'package-check')),
            el('h3', null, 'No posts here yet'),
            el('p', null, target.fullName.split(' ')[0] + ' has not posted any ' + (tab === 'lost' ? 'lost-item' : 'found-item') + ' reports.'));

      host.replaceChildren(
        el('section', { class: 'panel profile-head public' }, U.ui.avatar(target, 'avatar-lg'),
          el('div', null, el('h1', null, target.fullName), el('p', null, '@' + target.username + ' · Joined ' +
            new Date(target.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })))),
        statTiles(posts), tabs, list);
      U.ui.refreshIcons();
    }

    // Like / comment / repost / share on their posts
    host.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      U.interactions.handle(button.dataset.action, button.closest('[data-post-id]').dataset.postId, render);
    });

    render();
  }

  /* Build the whole profile page: your own, or another person's when ?u= is given. */
  function init() {
    var host = document.getElementById('profile-root');
    var user = U.currentUser();
    if (!host || !user) return;

    var wanted = new URLSearchParams(location.search).get('u');
    if (wanted && wanted !== user.username) return publicProfile(host, wanted);

    var myPosts = S.get('posts', []).filter(function (p) { return p.userId === user.id; });
    var editHost = el('div');      // the edit form appears here when opened

    var editButton = el('button', { class: 'btn btn-ghost', type: 'button',
      onclick: function () { editHost.replaceChildren(editForm(user, function () { editHost.replaceChildren(); })); } },
      icon('pencil'), 'Edit profile');

    host.replaceChildren(
      el('section', { class: 'panel profile-head' },
        U.ui.avatar(user, 'avatar-lg'),
        el('div', null, el('h1', null, user.fullName), el('p', null, '@' + user.username)),
        editButton),
      editHost,
      el('section', { class: 'panel' },
        el('dl', { class: 'details' },
          el('div', null, el('dt', null, 'Email'), el('dd', null, user.email)),
          el('div', null, el('dt', null, 'Joined'),
            el('dd', null, new Date(user.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))))),
      statTiles(myPosts),
      el('div', { class: 'row' },
        el('a', { class: 'btn btn-ghost', href: 'my-lost-items.html' }, icon('package-search'), 'My lost items'),
        el('a', { class: 'btn btn-ghost', href: 'my-found-items.html' }, icon('package-check'), 'My found items'),
        el('a', { class: 'btn btn-ghost', href: 'claims.html' }, icon('hand'), 'My claims'),
        el('a', { class: 'btn btn-ghost', href: 'user-dashboard.html' }, icon('layout-dashboard'), 'Dashboard')),
      el('h2', { class: 'section-title' }, 'Recent activity'),
      recentActivity(myPosts));

    U.ui.refreshIcons();
  }

  U.profile = { init: init };
})(window.UCLF);
