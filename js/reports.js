/* ==========================================================================
   LOOK & FIND  |  js/reports.js
   --------------------------------------------------------------------------
   PURPOSE : Lets people report a post that breaks the rules. Administrators
             review reports on the admin "Reports & posts" page.
   REPORT  : { id, postId, reporterId, reason, note, status, createdAt,
               resolvedAt }  status: "Open" | "Resolved" | "Dismissed"
   RULES   : - You cannot report your own post.
             - One report per person per post.
             - Deleting a post also deletes the reports about it.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, S = U.storage;

  var REASONS = ['Spam or scam', 'Inappropriate content', 'Fake or misleading',
                 'Contains private information', 'Other'];

  var all = function () { return S.get('reports', []); };

  /* Send a report. Returns { ok: true } or { ok: false, error }. */
  function submit(postId, reason, note) {
    var me = U.currentUser();
    var post = S.get('posts', []).find(function (p) { return p.id === postId; });
    var text = (note || '').trim();

    if (!me || !post) return { ok: false, error: 'This post is no longer available.' };
    if (post.userId === me.id) return { ok: false, error: 'You cannot report your own post.' };
    if (REASONS.indexOf(reason) === -1) return { ok: false, error: 'Choose a reason.' };
    if (text.length > 300) return { ok: false, error: 'Keep the note under 300 characters.' };
    if (all().some(function (r) { return r.postId === postId && r.reporterId === me.id; })) {
      return { ok: false, error: 'You have already reported this post.' };
    }

    var list = all();
    list.push({ id: S.uid('report'), postId: postId, reporterId: me.id, reason: reason, note: text,
                status: 'Open', createdAt: new Date().toISOString(), resolvedAt: null });
    return S.set('reports', list) ? { ok: true } : { ok: false, error: 'Could not save your report.' };
  }

  /* Administrator action: mark a report Resolved or Dismissed. */
  function setStatus(reportId, status) {
    var me = U.currentUser();
    if (!me || me.role !== 'admin') return { ok: false, error: 'Administrators only.' };
    var list = all();
    var report = list.find(function (r) { return r.id === reportId; });
    if (!report) return { ok: false, error: 'Report not found.' };
    report.status = status;
    report.resolvedAt = new Date().toISOString();
    S.set('reports', list);
    return { ok: true };
  }

  /* The "Report this post" dialog. */
  function openDialog(postId) {
    var select = el('select', { class: 'input', 'aria-label': 'Reason' },
      el('option', { value: '' }, 'Choose a reason'),
      REASONS.map(function (r) { return el('option', { value: r }, r); }));
    var note = el('textarea', { class: 'input short', maxlength: 300, 'aria-label': 'Extra details', placeholder: 'Extra details (optional)' });
    var alert = el('p', { class: 'form-alert', role: 'alert' });

    U.ui.modal({
      title: 'Report this post',
      body: el('div', { class: 'modal-form' },
        el('p', { class: 'modal-text' }, 'Tell the administrators what is wrong. They will review it.'), alert, select, note),
      actions: [
        { label: 'Cancel', kind: 'ghost', onClick: function (close) { close(); } },
        { label: 'Send report', onClick: function (close) {
          var result = submit(postId, select.value, note.value);
          if (!result.ok) { alert.textContent = result.error; return; }
          close();
          U.ui.toast('Thanks. The administrators will review this post.');
        } }
      ]
    });
  }

  U.reports = { REASONS: REASONS, all: all, submit: submit, setStatus: setStatus, openDialog: openDialog };
})(window.UCLF);
