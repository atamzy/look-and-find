/* ==========================================================================
   LOOK & FIND  |  js/claims.js
   --------------------------------------------------------------------------
   PURPOSE : Ownership claims on FOUND items, from request to handover.
   CLAIM   : { id, postId, claimantId, claimantName, ownershipExplanation,
               identifyingDetails, status: "Pending"|"Accepted"|"Rejected",
               createdAt, decidedAt }
   FLOW    : 1. Someone submits a claim            -> post becomes "Claim Requested"
             2. The finder reviews the explanation -> Accept or Reject
             3. Accepted                            -> post becomes "Claimed"
                (other waiting claims are declined)
             4. The finder separately marks "Handed Over" once the item has
                really been collected. Accepting a claim never does this.
             Rejecting the last waiting claim puts the post back to "Available".
   RULES   : - You cannot claim your own post, or a lost-item post.
             - One live (Pending or Accepted) claim per person per item.
             - Only the finder can accept or reject.
             - Claim text is only shown to the finder and the claimant.
   NOTIFY  : finder is told of new claims; claimant is told of the decision.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  var CLAIMABLE = ['Available', 'Claim Requested'];       // post statuses that accept new claims
  var CHIP = { Pending: 'warn', Accepted: 'ok', Rejected: 'muted' };

  var allClaims = function () { return S.get('claims', []); };
  var findPost = function (id) { return S.get('posts', []).find(function (p) { return p.id === id; }) || null; };
  var findUser = function (id) { return S.get('users', []).find(function (u) { return u.id === id; }) || null; };
  var newestFirst = function (a, b) { return b.createdAt.localeCompare(a.createdAt); };


  /* ======================= DATA AND RULES ==================================== */

  function forPost(postId) { return allClaims().filter(function (c) { return c.postId === postId; }).sort(newestFirst); }
  function incoming(userId) {          // claims on found items that this user posted
    var mine = S.get('posts', []).filter(function (p) { return p.userId === userId && p.type === 'found'; }).map(function (p) { return p.id; });
    return allClaims().filter(function (c) { return mine.indexOf(c.postId) !== -1; }).sort(newestFirst);
  }
  function outgoing(userId) { return allClaims().filter(function (c) { return c.claimantId === userId; }).sort(newestFirst); }

  /* Can this person claim this post right now? Returns { ok, reason }.
     An empty reason means "just don't show anything" (e.g. it is your own post). */
  function canClaim(post, me) {
    if (!me || post.type !== 'found' || post.userId === me.id) return { ok: false, reason: '' };

    var mine = forPost(post.id).filter(function (c) { return c.claimantId === me.id; });
    if (mine.some(function (c) { return c.status === 'Pending'; })) return { ok: false, reason: 'Your claim is waiting for the finder to review it.' };
    if (mine.some(function (c) { return c.status === 'Accepted'; })) return { ok: false, reason: '' };
    if (CLAIMABLE.indexOf(post.status) === -1) return { ok: false, reason: 'This item can no longer be claimed.' };
    return { ok: true, reason: '' };
  }

  function validate(values) {
    var errors = {};
    if ((values.claimantName || '').trim().length < 2) errors.claimantName = 'Enter your full name.';
    var why = (values.ownershipExplanation || '').trim();
    if (why.length < 15 || why.length > 800) errors.ownershipExplanation = 'Explain why it is yours (15 to 800 characters).';
    if ((values.identifyingDetails || '').trim().length > 500) errors.identifyingDetails = 'Keep this under 500 characters.';
    return errors;
  }

  /* Send a claim request. Returns { ok: true } or { ok: false, errors }. */
  function submit(postId, values) {
    var me = U.currentUser(), post = findPost(postId);
    if (!me || !post) return { ok: false, errors: { form: 'This item is no longer available.' } };

    var gate = canClaim(post, me);
    if (!gate.ok) return { ok: false, errors: { form: gate.reason || 'You cannot claim this item.' } };

    var errors = validate(values);
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var claim = { id: S.uid('claim'), postId: postId, claimantId: me.id, claimantName: values.claimantName.trim(),
                  ownershipExplanation: values.ownershipExplanation.trim(),
                  identifyingDetails: (values.identifyingDetails || '').trim(),
                  status: 'Pending', createdAt: new Date().toISOString(), decidedAt: null };
    var list = allClaims(); list.push(claim);
    if (!S.set('claims', list)) return { ok: false, errors: { form: 'Could not save your claim.' } };

    if (post.status === 'Available') U.status.write(postId, 'Claim Requested', me.id);
    U.notifications.notify({ userId: post.userId, type: 'claim_submitted', actorId: me.id, postId: postId, claimId: claim.id });
    return { ok: true };
  }

  /* The finder accepts or rejects a Pending claim. decision: "accept" | "reject". */
  function decide(claimId, decision) {
    var me = U.currentUser();
    var list = allClaims();
    var claim = list.find(function (c) { return c.id === claimId; });
    var post = claim && findPost(claim.postId);

    if (!me || !claim || !post || post.userId !== me.id) return { ok: false, error: 'Only the finder can review this claim.' };
    if (claim.status !== 'Pending') return { ok: false, error: 'This claim has already been decided.' };

    var now = new Date().toISOString();

    if (decision === 'accept') {
      if (CLAIMABLE.indexOf(post.status) === -1) return { ok: false, error: 'This item can no longer be claimed.' };
      claim.status = 'Accepted'; claim.decidedAt = now;

      // Everyone else still waiting is declined: the item now has an owner
      list.forEach(function (c) {
        if (c.postId === post.id && c.id !== claim.id && c.status === 'Pending') {
          c.status = 'Rejected'; c.decidedAt = now;
          U.notifications.notify({ userId: c.claimantId, type: 'claim_rejected', actorId: me.id, postId: post.id, claimId: c.id });
        }
      });
      if (!S.set('claims', list)) return { ok: false, error: 'Could not save the decision.' };
      U.status.write(post.id, 'Claimed', me.id);          // Claimed, NOT Handed Over
      U.notifications.notify({ userId: claim.claimantId, type: 'claim_accepted', actorId: me.id, postId: post.id, claimId: claim.id });
    } else {
      claim.status = 'Rejected'; claim.decidedAt = now;
      if (!S.set('claims', list)) return { ok: false, error: 'Could not save the decision.' };
      U.notifications.notify({ userId: claim.claimantId, type: 'claim_rejected', actorId: me.id, postId: post.id, claimId: claim.id });

      // Nobody left waiting? The item is available again.
      var stillWaiting = list.some(function (c) { return c.postId === post.id && c.status === 'Pending'; });
      if (!stillWaiting && post.status === 'Claim Requested') U.status.write(post.id, 'Available', me.id);
    }
    return { ok: true };
  }

  /* Decline every Pending claim on a post (used when the finder closes the report). */
  function declinePending(postId, byUserId) {
    var list = allClaims(), now = new Date().toISOString();
    list.forEach(function (c) {
      if (c.postId === postId && c.status === 'Pending') {
        c.status = 'Rejected'; c.decidedAt = now;
        U.notifications.notify({ userId: c.claimantId, type: 'claim_rejected', actorId: byUserId, postId: postId, claimId: c.id });
      }
    });
    S.set('claims', list);
  }


  /* ======================= SCREENS =========================================== */

  var formatDate = function (iso) { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

  function labelled(label, control, errorName) {
    return el('div', { class: 'field' }, el('label', null, label), control,
      el('p', { class: 'field-error', 'data-error-for': errorName, role: 'alert' }));
  }

  /* The claim form (a dialog): name, item, ownership explanation, identifying details. */
  function openClaimDialog(post, onDone) {
    var me = U.currentUser();
    var nameInput = el('input', { class: 'input', name: 'claimantName', value: me.fullName, maxlength: 80 });
    var itemInput = el('input', { class: 'input', value: post.itemName, disabled: true, 'aria-label': 'Item being claimed' });
    var why = el('textarea', { class: 'input', name: 'ownershipExplanation', maxlength: 800,
      placeholder: 'How do you know it is yours? Describe something only the owner would know.' });
    var details = el('textarea', { class: 'input short', name: 'identifyingDetails', maxlength: 500,
      placeholder: 'Serial number, marks, contents, lock screen... (optional)' });
    var alert = el('p', { class: 'form-alert', role: 'alert' });

    var body = el('div', { class: 'modal-form' },
      el('p', { class: 'modal-text' }, 'The finder will read this to check you are the real owner. Be specific.'),
      alert,
      labelled('Your name', nameInput, 'claimantName'),
      labelled('Item being claimed', itemInput, 'item'),
      labelled('Why is it yours?', why, 'ownershipExplanation'),
      labelled('Additional identifying details', details, 'identifyingDetails'));

    U.ui.modal({ title: 'Claim this item', body: body, actions: [
      { label: 'Cancel', kind: 'ghost', onClick: function (close) { close(); } },
      { label: 'Send claim', onClick: function (close) {
        var result = submit(post.id, { claimantName: nameInput.value, ownershipExplanation: why.value, identifyingDetails: details.value });
        if (!result.ok) {
          alert.textContent = result.errors.form || '';
          body.querySelectorAll('[data-error-for]').forEach(function (p) { p.textContent = result.errors[p.dataset.errorFor] || ''; });
          return;
        }
        close();
        U.ui.toast('Claim request sent. The finder has been notified.');
        if (onDone) onDone();
      } }
    ] });
  }

  /* One claim as a card. viewerRole: "finder" (can decide) or "claimant" (read only).
     refresh() redraws the page after a decision. */
  function card(claim, viewerRole, refresh) {
    var post = findPost(claim.postId);
    var claimant = findUser(claim.claimantId), finder = post && findUser(post.userId);
    var other = viewerRole === 'finder' ? claimant : finder;             // the person shown at the top
    var otherName = viewerRole === 'finder' ? claim.claimantName : (finder ? finder.fullName : 'the finder');

    var head = el('div', { class: 'post-head' },
      U.ui.userLink(other, 'avatar-link', U.ui.avatar(other)),
      el('div', { class: 'post-meta' },
        el('h3', null, U.ui.userLink(other, 'user-link', otherName)),
        el('span', { class: 'where' }, (viewerRole === 'finder' ? 'Claimed ' : 'Finder · you claimed ') + U.ui.timeAgo(claim.createdAt))),
      el('span', { class: 'chip ' + CHIP[claim.status] }, claim.status));

    var children = [head];
    if (post) {
      children.push(el('p', { class: 'claim-item' }, icon('package-check'), 'Item: ',
        el('a', { class: 'user-link', href: 'item-details.html?id=' + encodeURIComponent(post.id) }, post.itemName),
        el('span', { class: 'chip ' + U.status.chipClass(post.status) }, post.status)));
    }
    children.push(el('div', { class: 'claim-text' },
      el('strong', null, viewerRole === 'finder' ? 'Why it is theirs' : 'Why it is yours'),
      el('p', { class: 'pre' }, claim.ownershipExplanation)));
    if (claim.identifyingDetails) {
      children.push(el('div', { class: 'claim-text' }, el('strong', null, 'Identifying details'), el('p', { class: 'pre' }, claim.identifyingDetails)));
    }

    var actions = el('div', { class: 'row' });

    if (viewerRole === 'finder') {
      if (claim.status === 'Pending') {
        actions.append(
          el('button', { class: 'btn btn-sm', type: 'button', onclick: async function () {
            var yes = await U.ui.confirm({ title: 'Accept this claim?', confirmLabel: 'Accept',
              message: 'The item will be marked Claimed and other waiting claims will be declined. You still mark it Handed Over once it has been collected.' });
            if (!yes) return;
            var r = decide(claim.id, 'accept');
            U.ui.toast(r.ok ? 'Claim accepted.' : r.error, r.ok ? '' : 'error');
            if (refresh) refresh();
          } }, icon('check'), 'Accept'),
          el('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: async function () {
            var yes = await U.ui.confirm({ title: 'Reject this claim?', confirmLabel: 'Reject', danger: true,
              message: 'The claimant will be told their request was rejected.' });
            if (!yes) return;
            var r = decide(claim.id, 'reject');
            U.ui.toast(r.ok ? 'Claim rejected.' : r.error, r.ok ? '' : 'error');
            if (refresh) refresh();
          } }, icon('x'), 'Reject'));
      }
      // Accepted is not the same as returned: the finder confirms the handover separately
      if (claim.status === 'Accepted' && post && post.status === 'Claimed') {
        actions.append(el('button', { class: 'btn btn-sm', type: 'button', onclick: async function () {
          var yes = await U.ui.confirm({ title: 'Mark as handed over?', confirmLabel: 'Mark handed over',
            message: 'Only do this once the owner has really collected the item.' });
          if (!yes) return;
          var r = U.status.update(post.id, 'Handed Over');
          U.ui.toast(r.ok ? 'Marked as handed over.' : r.error, r.ok ? '' : 'error');
          if (refresh) refresh();
        } }, icon('hand-helping'), 'Mark as handed over'));
      }
    } else {   // claimant's view: explain what happens next
      var note = null;
      if (claim.status === 'Pending') note = 'Waiting for the finder to review your claim.';
      if (claim.status === 'Accepted') note = post && post.status === 'Handed Over' ? 'The item was handed over to you.'
        : 'Your claim was accepted. Contact ' + otherName + ' through the comments on the post to arrange collection.';
      if (claim.status === 'Rejected') note = 'The finder did not accept this claim.';
      if (note) children.push(el('p', { class: 'callout-note' }, note));
      if (claim.status === 'Accepted' && post && post.status !== 'Handed Over') {
        actions.append(el('a', { class: 'btn btn-sm', href: 'item-details.html?id=' + encodeURIComponent(post.id) + '#comments' }, icon('message-circle'), 'Open the post'));
      }
    }
    if (actions.childNodes.length) children.push(actions);

    return el('article', { class: 'panel claim-card', 'data-claim-id': claim.id }, children);
  }

  /* claims.html: claims on my found items, and my own claims. */
  function initPage() {
    var host = document.getElementById('claims-root');
    var me = U.currentUser();
    if (!host || !me) return;

    var params = new URLSearchParams(location.search);
    var focusId = params.get('id'), onlyPost = params.get('post');
    var tab = 'incoming';
    if (focusId) {                                                       // coming from a notification
      var target = allClaims().find(function (c) { return c.id === focusId; });
      if (target && target.claimantId === me.id) tab = 'outgoing';
    }

    function render() {
      var inList = incoming(me.id).filter(function (c) { return !onlyPost || c.postId === onlyPost; });
      var outList = outgoing(me.id);
      var pending = incoming(me.id).filter(function (c) { return c.status === 'Pending'; }).length;

      var tabs = el('div', { class: 'tabs', role: 'tablist' },
        [['incoming', 'On my found items' + (pending ? ' (' + pending + ')' : '')], ['outgoing', 'My claims (' + outList.length + ')']].map(function (t) {
          return el('button', { class: 'tab', role: 'tab', 'aria-selected': String(tab === t[0]),
            onclick: function () { tab = t[0]; render(); } }, t[1]);
        }));

      var body;
      if (tab === 'incoming') {
        body = inList.length ? inList.map(function (c) { return card(c, 'finder', render); })
          : [el('div', { class: 'empty' }, el('span', { class: 'ring' }, icon('hand')), el('h2', null, 'No claim requests yet'),
              el('p', null, 'When someone claims an item you found, you will review it here.'),
              el('a', { class: 'btn', href: 'report-found.html' }, 'Report a found item'))];
      } else {
        body = outList.length ? outList.map(function (c) { return card(c, 'claimant', render); })
          : [el('div', { class: 'empty' }, el('span', { class: 'ring' }, icon('search')), el('h2', null, 'You have not claimed anything'),
              el('p', null, 'Recognise something in the found items? Open it and send a claim.'),
              el('a', { class: 'btn', href: 'search.html?type=found' }, 'Browse found items'))];
      }

      var filterNote = (onlyPost && tab === 'incoming')
        ? el('p', { class: 'field-help' }, 'Showing claims for one item. ', el('a', { class: 'user-link', href: 'claims.html' }, 'Show all')) : null;

      host.replaceChildren(el('div', { class: 'section-head' }, el('h1', null, 'Claims')), tabs, filterNote,
        el('div', { class: 'claim-list' }, body));
      U.ui.refreshIcons();

      if (focusId) {                                                     // scroll to and highlight the claim
        var row = host.querySelector('[data-claim-id="' + focusId + '"]');
        if (row) { row.classList.add('is-highlight'); row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        focusId = null;
      }
    }
    render();
  }

  U.claims = { forPost: forPost, incoming: incoming, outgoing: outgoing, canClaim: canClaim, submit: submit, decide: decide,
               declinePending: declinePending, openClaimDialog: openClaimDialog, card: card, initPage: initPage };
})(window.UCLF);
