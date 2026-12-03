/* ==========================================================================
   LOOK & FIND  |  js/settings.js
   --------------------------------------------------------------------------
   PURPOSE : The settings page (settings.html): appearance, change email,
             change password, remove demo data, delete your account.
   ALSO    : purge(userIds) - removes accounts and everything connected to
             them. Used by "Remove demo data" and "Delete my account".
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;


  /* ---------- PURGE: remove accounts and all their data -------------------------
     Takes a list of user ids. Removes the accounts, their posts, and every like,
     comment, repost, claim, notification and report that involved them. */
  function purge(userIds) {
    var has = function (id) { return userIds.indexOf(id) !== -1; };

    var posts = S.get('posts', []);
    var goneIds = posts.filter(function (p) { return has(p.userId); }).map(function (p) { return p.id; });
    var postGone = function (id) { return goneIds.indexOf(id) !== -1; };

    // Comments: theirs, on removed posts, and replies to removed comments
    var comments = S.get('comments', []);
    var goneComments = comments.filter(function (c) { return has(c.userId) || postGone(c.postId); }).map(function (c) { return c.id; });
    comments.forEach(function (c) { if (c.parentId && goneComments.indexOf(c.parentId) !== -1 && goneComments.indexOf(c.id) === -1) goneComments.push(c.id); });

    S.set('posts', posts.filter(function (p) { return !postGone(p.id); }));
    S.set('comments', comments.filter(function (c) { return goneComments.indexOf(c.id) === -1; }));
    S.set('comment_likes', S.get('comment_likes', []).filter(function (l) { return !has(l.userId) && goneComments.indexOf(l.commentId) === -1; }));
    S.set('likes', S.get('likes', []).filter(function (l) { return !has(l.userId) && !postGone(l.postId); }));
    S.set('reposts', S.get('reposts', []).filter(function (r) { return !has(r.userId) && !postGone(r.originalPostId); }));
    S.set('claims', S.get('claims', []).filter(function (c) { return !has(c.claimantId) && !postGone(c.postId); }));
    S.set('reports', S.get('reports', []).filter(function (r) { return !has(r.reporterId) && !postGone(r.postId); }));
    S.set('status_history', S.get('status_history', []).filter(function (h) { return !postGone(h.postId); }));
    S.set('notifications', S.get('notifications', []).filter(function (n) { return !has(n.userId) && !has(n.actorId) && !postGone(n.postId); }));
    S.set('users', S.get('users', []).filter(function (u) { return !has(u.id); }));

    // A found item whose only waiting claim vanished is available again
    var claims = S.get('claims', []);
    S.get('posts', []).forEach(function (p) {
      if (p.type === 'found' && p.status === 'Claim Requested' &&
          !claims.some(function (c) { return c.postId === p.id && c.status === 'Pending'; })) {
        U.status.write(p.id, 'Available', null);
      }
    });
  }


  /* ---------- PAGE ------------------------------------------------------------- */
  function field(label, name, type, autocomplete) {
    return el('div', { class: 'field' }, el('label', { for: name }, label),
      el('div', { class: 'input-wrap' }, el('input', { class: 'input', id: name, name: name, type: type, autocomplete: autocomplete, required: true })),
      el('p', { class: 'field-error', 'data-error-for': name, role: 'alert' }));
  }

  /* A form that calls an async action, shows errors, and says "Saved" on success. */
  function accountForm(title, help, fields, buttonLabel, action, successMessage) {
    var form = el('form', { class: 'panel', novalidate: true },
      el('h2', null, title), help ? el('p', { class: 'field-help' }, help) : null,
      el('p', { class: 'form-alert', 'data-error-for': 'form', role: 'alert' }), fields,
      el('div', { class: 'row' }, el('button', { class: 'btn', type: 'submit' }, buttonLabel)));

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        var result = await action(U.auth.values(form));
        if (!result.ok) return U.auth.showErrors(form, result.errors);
        U.ui.flash(successMessage);
        location.reload();
      } finally { button.disabled = false; }
    });
    return form;
  }

  function init() {
    var host = document.getElementById('settings-root'), me = U.currentUser();
    if (!host || !me) return;

    // Appearance: the same switch as the menu
    var themeRow = el('button', { class: 'setting-row', type: 'button', role: 'switch', 'aria-checked': String(U.theme.get() === 'dark'),
      onclick: function () { U.theme.toggle(); themeRow.setAttribute('aria-checked', String(U.theme.get() === 'dark')); } },
      el('span', null, el('strong', null, 'Dark mode'), el('span', { class: 'muted-text' }, 'Charcoal black theme, easier on the eyes at night')),
      el('span', { class: 'switch', style: 'margin-left:auto' }));

    var emailForm = accountForm('Change email', 'Signed in as ' + me.email + '.',
      [field('New email address', 'email', 'email', 'email'), field('Current password', 'current', 'password', 'current-password')],
      'Update email', U.auth.changeEmail, 'Email updated.');
    var passwordForm = accountForm('Change password', null,
      [field('Current password', 'current', 'password', 'current-password'), field('New password', 'password', 'password', 'new-password'),
       field('Confirm new password', 'confirm', 'password', 'new-password')],
      'Update password', U.auth.changePassword, 'Password updated.');
    // The two forms share field names ("current"), so give each its own input ids
    [emailForm, passwordForm].forEach(function (f, i) {
      f.querySelectorAll('input').forEach(function (input) {
        var id = input.id + '-' + i; f.querySelector('label[for="' + input.id + '"]').setAttribute('for', id); input.id = id;
      });
    });

    // Data: demo data and account deletion
    var danger = el('section', { class: 'panel' }, el('h2', null, 'Data and account'),
      el('p', { class: 'field-help' }, 'Everything is stored in this browser only.'),
      el('div', { class: 'row' },
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async function () {
          var yes = await U.ui.confirm({ title: 'Remove the demo data?', confirmLabel: 'Remove', danger: true,
            message: 'This deletes the sample users and everything connected to them: their posts, comments, likes, claims and notifications. Your own data stays.' });
          if (!yes) return;
          var demoIds = S.get('users', []).filter(function (u) { return u.id.indexOf('u_demo_') === 0; }).map(function (u) { return u.id; });
          purge(demoIds);
          S.set('seeded', true);                                  // do not recreate it
          U.ui.flash(demoIds.length ? 'Demo data removed.' : 'There was no demo data left.');
          location.href = 'index.html';
        } }, icon('trash-2'), 'Remove demo data'),
        me.role === 'admin' ? null : el('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: async function () {
          var yes = await U.ui.confirm({ title: 'Delete your account?', confirmLabel: 'Delete my account', danger: true,
            message: 'Your account, posts, comments, claims and notifications will be removed. This cannot be undone.' });
          if (!yes) return;
          purge([me.id]);
          S.remove('session');
          U.ui.flash('Your account was deleted.');
          location.href = 'login.html';
        } }, icon('user-x'), 'Delete my account')));

    host.replaceChildren(
      el('div', { class: 'section-head' }, el('h1', null, 'Settings'),
        el('a', { class: 'btn btn-ghost btn-sm', href: 'profile.html' }, icon('user'), 'Profile')),
      el('section', { class: 'panel' }, el('h2', null, 'Appearance'), themeRow),
      emailForm, passwordForm, danger);
    U.ui.refreshIcons();
  }

  U.settings = { init: init, purge: purge };
})(window.UCLF);
