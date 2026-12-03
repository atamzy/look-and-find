/* ==========================================================================
   LOOK & FIND  |  js/auth.js
   --------------------------------------------------------------------------
   PURPOSE : Registration, login, logout and sessions, plus the form helpers
             shared with the profile page.
   WARNING : DEMONSTRATION ONLY. Local Storage authentication is NOT secure
             enough for a real website. Anyone with access to the browser can
             read or change this data.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, S = U.storage;

  var USERNAME_RULE = /^[a-z0-9_.]{3,20}$/;
  var EMAIL_RULE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var allUsers = function () { return S.get('users', []); };
  var rootPath = function () { return document.body.dataset.root || ''; };


  /* ---------- PASSWORD HASHING ---------------------------------------------
     Passwords are never stored as typed. We store a SHA-256 hash using the
     browser's built-in crypto API. A simple fallback is used where that API
     is unavailable (some browsers when opening files directly). */
  async function hash(password) {
    var text = 'lf::' + password;
    if (window.crypto && crypto.subtle) {
      var buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buffer)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return 'x' + (h >>> 0).toString(16);
  }


  /* ---------- DEFAULT ADMINISTRATOR ----------------------------------------
     Created once so the admin dashboard can be demonstrated.
     Username: admin    Password: Admin@123   (documented in README.md) */
  async function ensureAdmin() {
    var users = allUsers();
    if (users.some(function (u) { return u.role === 'admin'; })) return;

    users.push({
      id: S.uid('u'), fullName: 'Site Administrator', username: 'admin',
      email: 'admin@lookandfind.demo', passwordHash: await hash('Admin@123'),
      avatar: '', role: 'admin', status: 'active', createdAt: new Date().toISOString()
    });
    S.set('users', users);
  }


  /* ---------- VALIDATION ----------------------------------------------------
     Returns an object of error messages keyed by field name; empty = valid.
     selfId lets a user keep their own username when editing their profile. */
  function validateProfile(values, selfId) {
    var errors = {};
    var username = (values.username || '').trim().toLowerCase();

    if ((values.fullName || '').trim().length < 2) {
      errors.fullName = 'Enter your full name.';
    }
    if (!USERNAME_RULE.test(username)) {
      errors.username = 'Use 3 to 20 letters, numbers, dots or underscores.';
    } else if (allUsers().some(function (u) { return u.id !== selfId && u.username === username; })) {
      errors.username = 'That username is already taken.';
    }
    return errors;
  }


  /* ---------- REGISTER ------------------------------------------------------ */
  async function register(values) {
    var errors = validateProfile(values, null);
    var email = (values.email || '').trim().toLowerCase();

    if (!EMAIL_RULE.test(email)) {
      errors.email = 'Enter a valid email address.';
    } else if (allUsers().some(function (u) { return u.email === email; })) {
      errors.email = 'An account with this email already exists.';
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(values.password || '')) {
      errors.password = 'Use at least 8 characters with a letter and a number.';
    }
    if (values.password !== values.confirm) {
      errors.confirm = 'Passwords do not match.';
    }
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var user = {
      id: S.uid('u'), fullName: values.fullName.trim(), username: values.username.trim().toLowerCase(),
      email: email, passwordHash: await hash(values.password), avatar: values.avatar || '',
      role: 'user', status: 'active', createdAt: new Date().toISOString()
    };
    var users = allUsers();
    users.push(user);

    if (!S.set('users', users)) return { ok: false, errors: { form: 'Could not save your account.' } };
    S.set('session', { userId: user.id, loggedInAt: new Date().toISOString() });   // log in straight away
    return { ok: true, user: user };
  }


  /* ---------- LOGIN --------------------------------------------------------- */
  async function login(identifier, password) {
    var id = (identifier || '').trim().toLowerCase();
    if (!id || !password) return { ok: false, errors: { form: 'Enter your email or username and password.' } };

    var user = allUsers().find(function (u) { return u.username === id || u.email === id; });
    // Same message for "no such user" and "wrong password" so neither is revealed.
    if (!user || user.passwordHash !== await hash(password)) {
      return { ok: false, errors: { form: 'Incorrect email/username or password.' } };
    }
    if (user.status === 'banned') return { ok: false, errors: { form: 'This account has been suspended.' } };

    S.set('session', { userId: user.id, loggedInAt: new Date().toISOString() });
    return { ok: true, user: user };
  }


  /* ---------- ACCOUNT SETTINGS: change password / email ----------------------
     Both ask for the current password first, so someone who finds a logged-in
     browser cannot quietly take over the account. */
  async function changePassword(values) {
    var me = U.currentUser(), errors = {};
    if (!me) return { ok: false, errors: { form: 'Please log in again.' } };

    if (me.passwordHash !== await hash(values.current || '')) errors.current = 'Your current password is not correct.';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(values.password || '')) errors.password = 'Use at least 8 characters with a letter and a number.';
    if (values.password !== values.confirm) errors.confirm = 'Passwords do not match.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var users = allUsers();
    users.find(function (u) { return u.id === me.id; }).passwordHash = await hash(values.password);
    return S.set('users', users) ? { ok: true } : { ok: false, errors: { form: 'Could not save the change.' } };
  }

  async function changeEmail(values) {
    var me = U.currentUser(), errors = {};
    var email = (values.email || '').trim().toLowerCase();
    if (!me) return { ok: false, errors: { form: 'Please log in again.' } };

    if (!EMAIL_RULE.test(email)) errors.email = 'Enter a valid email address.';
    else if (allUsers().some(function (u) { return u.id !== me.id && u.email === email; })) errors.email = 'Another account already uses this email.';
    if (me.passwordHash !== await hash(values.current || '')) errors.current = 'Your current password is not correct.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var users = allUsers();
    users.find(function (u) { return u.id === me.id; }).email = email;
    return S.set('users', users) ? { ok: true } : { ok: false, errors: { form: 'Could not save the change.' } };
  }


  /* ---------- LOGOUT -------------------------------------------------------- */
  function logout() {
    S.remove('session');
    U.ui.flash('You have been logged out.');
    location.href = rootPath() + 'login.html';
  }


  /* ---------- FORM HELPERS (also used by profile.js) ------------------------ */

  /* Put each error message under its field and outline the bad inputs. */
  function showErrors(form, errors) {
    form.querySelectorAll('[data-error-for]').forEach(function (p) {
      p.textContent = errors[p.dataset.errorFor] || '';
    });
    form.querySelectorAll('.input').forEach(function (input) {
      input.classList.toggle('invalid', !!errors[input.name]);
    });
    var firstBad = form.querySelector('.input.invalid');
    if (firstBad) firstBad.focus();
  }

  /* Read all text fields of a form into a plain object. */
  function values(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) { if (typeof v === 'string') out[k] = v; });
    return out;
  }

  /* Profile picture chooser: validates, shrinks and previews the chosen image. */
  function bindAvatarPicker(form) {
    var input = form.querySelector('input[type="file"]');
    var preview = form.querySelector('[data-avatar-preview]');
    if (!input) return;

    input.addEventListener('change', async function () {
      var file = input.files[0];
      if (!file) return;
      try {
        form._avatar = await U.ui.readImage(file, { max: 256 });
        preview.replaceChildren(el('img', { src: form._avatar, alt: 'Profile picture preview' }));
      } catch (err) {
        input.value = '';
        U.ui.toast(err.message, 'error');
      }
    });
  }

  /* Eye button inside a password field: show or hide the password. */
  function bindPasswordToggles(form) {
    form.querySelectorAll('[data-toggle-pw]').forEach(function (button) {
      button.addEventListener('click', function () {
        var input = button.closest('.input-wrap').querySelector('input');
        var willShow = input.type === 'password';
        input.type = willShow ? 'text' : 'password';
        button.classList.toggle('is-visible', willShow);      // swaps eye / eye-off icon
        button.setAttribute('aria-label', willShow ? 'Hide password' : 'Show password');
      });
    });
  }

  /* Run an async action while the submit button is disabled (prevents double
     submits), and display any errors it returns. */
  async function submit(form, work) {
    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      var result = await work();
      if (!result.ok) showErrors(form, result.errors);
      return result;
    } finally {
      button.disabled = false;
    }
  }


  /* ---------- PAGE SETUP: login.html and register.html ----------------------- */
  function initLogin() {
    if (U.currentUser()) return location.replace('index.html');   // already logged in

    var form = document.getElementById('login-form');
    bindPasswordToggles(form);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var v = values(form);
      var result = await submit(form, function () { return login(v.identifier, v.password); });
      if (result.ok) {
        U.ui.flash('Welcome back, ' + result.user.fullName.split(' ')[0] + '!');
        location.href = result.user.role === 'admin' ? 'admin/admin-dashboard.html' : 'index.html';
      }
    });
  }

  function initRegister() {
    if (U.currentUser()) return location.replace('index.html');

    var form = document.getElementById('register-form');
    bindPasswordToggles(form);
    bindAvatarPicker(form);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var v = values(form);
      v.avatar = form._avatar || '';
      var result = await submit(form, function () { return register(v); });
      if (result.ok) {
        U.ui.flash('Account created. Welcome to Look & Find!');
        location.href = 'index.html';
      }
    });
  }

  U.auth = { hash: hash, register: register, login: login, logout: logout, ensureAdmin: ensureAdmin,
             changePassword: changePassword, changeEmail: changeEmail,
             validateProfile: validateProfile, showErrors: showErrors, values: values,
             bindAvatarPicker: bindAvatarPicker, initLogin: initLogin, initRegister: initRegister };
})(window.UCLF);
