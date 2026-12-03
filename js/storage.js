/* ==========================================================================
   LOOK & FIND  |  js/storage.js
   --------------------------------------------------------------------------
   PURPOSE : One safe place for all Local Storage reading and writing.
             Every key is prefixed with "lf_" so the app never clashes with
             other sites. Data is stored as JSON.
   KEYS    : lf_users, lf_session, lf_posts, lf_likes, lf_comments,
             lf_reposts, lf_notifications, lf_claims, lf_status_history,
             lf_reports, lf_theme, lf_seeded
   API     : UCLF.storage.get(key, fallback)
             UCLF.storage.set(key, value)   -> true / false
             UCLF.storage.remove(key)
             UCLF.storage.uid('prefix')     -> unique id
             UCLF.currentUser()             -> logged-in user or null
   ========================================================================== */
window.UCLF = window.UCLF || {};

(function (U) {
  'use strict';

  var PREFIX = 'lf_';

  var storage = {
    /* Read a value. If it is missing or corrupted, return the fallback
       instead of crashing (requirement: handle bad stored data gracefully). */
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(PREFIX + key);
        if (raw === null) return fallback;
        var value = JSON.parse(raw);

        // Wrong kind of data (e.g. text where a list is expected): ignore it
        if (Array.isArray(fallback) && !Array.isArray(value)) return fallback;
        if (fallback && typeof fallback === 'object' && !Array.isArray(fallback) &&
            (value === null || typeof value !== 'object' || Array.isArray(value))) return fallback;
        return value;
      } catch (e) {
        return fallback;                     // not valid JSON at all
      }
    },

    /* Save a value. Returns false (and warns the user) if storage is full. */
    set: function (key, value) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        if (U.ui) U.ui.toast('Storage is full. Remove some posts or images.', 'error');
        return false;
      }
    },

    remove: function (key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    },

    /* Build a reasonably unique id, e.g. uid('post') -> "post_lq3k9x2ab" */
    uid: function (prefix) {
      return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }
  };

  U.storage = storage;

  /* App-wide settings. */
  U.config = {
    appName: 'Look & Find',
    requireAuth: true      // pages (except login/register) need a logged-in user
  };

  /* The user who is currently logged in, or null. */
  U.currentUser = function () {
    var session = storage.get('session', null);
    if (!session) return null;
    var users = storage.get('users', []);
    var user = users.find(function (u) { return u.id === session.userId; }) || null;

    // A suspended account is treated as logged out straight away
    if (user && user.status === 'banned') { storage.remove('session'); return null; }
    return user;
  };
})(window.UCLF);
