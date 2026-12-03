/* ==========================================================================
   LOOK & FIND  |  js/status.js
   --------------------------------------------------------------------------
   PURPOSE : Post statuses: the allowed lists, which changes are permitted,
             the "Update status" dialog and the status history log.
   HISTORY : Every change writes a row to lf_status_history:
             { id, postId, from, to, byUserId, at }
   RULES   : - Only the post's owner can change its status by hand.
             - By hand, a status can only move to the options in NEXT below.
             - "Claim Requested" and (for found items) "Claimed" are set by the
               claim system (js/claims.js) through write(), never by hand.
               That is why a claim alone never marks an item as Handed Over:
               after a claim is accepted the finder must separately mark the
               item Handed Over once it has really been collected.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, S = U.storage;

  /* Every status a post of each type can have. */
  var LOST_STATUSES  = ['Not Found', 'Found', 'Claimed', 'Closed'];
  var FOUND_STATUSES = ['Available', 'Claim Requested', 'Claimed', 'Handed Over', 'Closed'];

  /* Statuses the owner may choose by hand, from each current status. */
  var NEXT = {
    lost: {
      'Not Found': ['Found', 'Closed'],
      'Found':     ['Claimed', 'Closed'],
      'Claimed':   ['Closed'],
      'Closed':    []
    },
    found: {
      'Available':       ['Closed'],
      'Claim Requested': ['Closed'],
      'Claimed':         ['Handed Over', 'Closed'],
      'Handed Over':     ['Closed'],
      'Closed':          []
    }
  };

  /* Chip colour for each status (see .chip in components.css). */
  var CHIP_CLASS = {
    'Not Found': 'warn', 'Found': 'ok', 'Available': '', 'Claim Requested': 'warn',
    'Claimed': 'ok', 'Handed Over': 'ok', 'Closed': 'muted'
  };

  function allowedNext(post) {
    return (NEXT[post.type] && NEXT[post.type][post.status]) || [];
  }

  /* Low-level change: set a post's status and record it in the history.
     No permission checks, so only trusted code (this file and claims.js) uses it.
     Returns the updated post, or null if it could not be saved. */
  function write(postId, newStatus, byUserId) {
    var posts = S.get('posts', []);
    var post = posts.find(function (p) { return p.id === postId; });
    if (!post) return null;

    var now = new Date().toISOString();
    var history = S.get('status_history', []);
    history.push({ id: S.uid('hist'), postId: post.id, from: post.status, to: newStatus, byUserId: byUserId, at: now });

    post.status = newStatus;
    post.updatedAt = now;
    return (S.set('posts', posts) && S.set('status_history', history)) ? post : null;
  }

  /* The owner changes a status by hand. Returns { ok: true } or { ok: false, error }. */
  function update(postId, newStatus) {
    var me = U.currentUser();
    var post = S.get('posts', []).find(function (p) { return p.id === postId; });

    if (!me || !post || post.userId !== me.id) return { ok: false, error: 'You can only update your own posts.' };
    if (allowedNext(post).indexOf(newStatus) === -1) return { ok: false, error: 'That status change is not allowed.' };
    if (!write(postId, newStatus, me.id)) return { ok: false, error: 'Could not save the change.' };

    // Closing a found item declines any claims still waiting for an answer
    if (newStatus === 'Closed' && U.claims) U.claims.declinePending(postId, me.id);

    // Tell the people whose claims are still in play that the status changed
    S.get('claims', []).forEach(function (c) {
      if (c.postId === postId && (c.status === 'Pending' || c.status === 'Accepted') && c.claimantId !== me.id) {
        U.notifications.notify({ userId: c.claimantId, type: 'status', actorId: me.id, postId: postId });
      }
    });
    return { ok: true };
  }

  /* Every recorded change for one post, oldest first. */
  function history(postId) {
    return S.get('status_history', [])
      .filter(function (h) { return h.postId === postId; })
      .sort(function (a, b) { return a.at.localeCompare(b.at); });
  }

  /* The "Update status" dialog. onDone() runs after a successful change. */
  function openUpdateDialog(post, onDone) {
    var options = allowedNext(post);
    var select = el('select', { class: 'input', 'aria-label': 'New status' },
      options.map(function (s) { return el('option', { value: s }, s); }));

    var body = el('div', { class: 'modal-form' },
      el('p', { class: 'modal-text' }, 'Current status: ', el('span', { class: 'chip ' + CHIP_CLASS[post.status] }, post.status)),
      options.length ? select : el('p', { class: 'modal-text' }, 'This report is closed, so there are no further updates.'));

    var actions = [{ label: options.length ? 'Cancel' : 'Close', kind: 'ghost', onClick: function (close) { close(); } }];
    if (options.length) {
      actions.push({ label: 'Update status', onClick: function (close) {
        var result = update(post.id, select.value);
        if (!result.ok) return U.ui.toast(result.error, 'error');
        close();
        U.ui.toast('Status updated to ' + select.value + '.');
        if (onDone) onDone();
      } });
    }
    U.ui.modal({ title: 'Update status', body: body, actions: actions });
  }

  U.status = {
    LOST: LOST_STATUSES, FOUND: FOUND_STATUSES,
    forType: function (type) { return type === 'lost' ? LOST_STATUSES : FOUND_STATUSES; },
    chipClass: function (status) { return CHIP_CLASS[status] || ''; },
    allowedNext: allowedNext, write: write, update: update, history: history, openUpdateDialog: openUpdateDialog
  };
})(window.UCLF);
