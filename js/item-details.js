/* ==========================================================================
   LOOK & FIND  |  js/item-details.js
   --------------------------------------------------------------------------
   PURPOSE : The single post page (item-details.html?id=POST_ID):
             the full post, owner tools, details, status history and the
             comment thread.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon;

  function formatDateTime(iso) {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function init() {
    var host = document.getElementById('details-root');
    var me = U.currentUser();
    var id = new URLSearchParams(location.search).get('id');
    if (!host || !me) return;

    /* Redraw the whole page from the latest data.
       jumpToComments = true scrolls to the comment section afterwards. */
    function render(jumpToComments) {
      var post = U.posts.byId(id);

      // Post missing (deleted or bad link)
      if (!post) {
        host.replaceChildren(el('div', { class: 'empty' },
          el('span', { class: 'ring' }, icon('search-x')),
          el('h2', null, 'This post is no longer available'),
          el('p', null, 'It may have been deleted, or the link is not correct.'),
          el('a', { class: 'btn', href: 'index.html' }, 'Back to the feed')));
        U.ui.refreshIcons();
        return;
      }

      var isOwner = post.userId === me.id;
      var stack = el('div', { class: 'detail-stack' });

      // Back link
      stack.append(el('div', { class: 'section-head' },
        // Arrow-only back button: returns to the page you came from (feed as the fallback)
        el('a', { class: 'icon-btn back-btn', href: 'index.html', 'aria-label': 'Go back', onclick: function (event) {
          if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) {
            event.preventDefault();
            history.back();
          }
        } }, icon('arrow-left')),
        el('span', { class: 'chip' }, post.type === 'lost' ? 'Looking For' : 'Found Item')));

      // The post itself (like / repost / share buttons work here too)
      var card = U.feed.postCard(post, { full: true });
      card.addEventListener('click', function (event) {
        var button = event.target.closest('[data-action]');
        if (!button) return;
        if (button.dataset.action === 'comment') return document.getElementById('comments').scrollIntoView({ behavior: 'smooth' });
        U.interactions.handle(button.dataset.action, post.id, function () { render(false); });
      });
      stack.append(card);

      // Owner tools: edit, update status, delete
      if (isOwner) {
        var formPage = post.type === 'lost' ? 'report-lost.html' : 'report-found.html';
        var mine = post.type === 'lost' ? 'my-lost-items.html' : 'my-found-items.html';
        stack.append(el('div', { class: 'row' },
          el('a', { class: 'btn btn-ghost btn-sm', href: formPage + '?edit=' + encodeURIComponent(post.id) }, icon('pencil'), 'Edit'),
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button',
            onclick: function () { U.status.openUpdateDialog(post, function () { render(false); }); } }, icon('refresh-cw'), 'Update status'),
          el('button', { class: 'btn btn-ghost btn-sm danger-text', type: 'button', onclick: async function () {
            var yes = await U.ui.confirm({ title: 'Delete this report?', danger: true, confirmLabel: 'Delete',
              message: 'This removes "' + post.itemName + '" and everything attached to it. It cannot be undone.' });
            if (!yes) return;
            var result = U.posts.remove(post.id);
            if (!result.ok) return U.ui.toast(result.error, 'error');
            U.ui.flash('Report deleted.');
            location.href = mine;
          } }, icon('trash-2'), 'Delete')));
      }

      // Claims (found items only): the finder reviews them, others can send one
      if (post.type === 'found') stack.append(claimsPanel(post));

      // Details
      var details = el('dl', { class: 'details' },
        el('div', null, el('dt', null, 'Category'), el('dd', null, post.category)));
      if (post.extraInfo) details.append(el('div', null, el('dt', null, 'Additional information'), el('dd', { class: 'pre' }, post.extraInfo)));
      details.append(el('div', null, el('dt', null, 'Posted'), el('dd', null, formatDateTime(post.createdAt))));
      stack.append(el('section', { class: 'panel' }, el('h2', null, 'Details'), details));

      // Status history (recovery progress)
      var history = U.status.history(post.id);
      if (history.length) {
        stack.append(el('section', { class: 'panel' }, el('h2', null, 'Status history'),
          el('ol', { class: 'timeline' }, history.map(function (h) {
            return el('li', null, el('span', { class: 'dot' }),
              el('div', null,
                el('strong', null, h.from ? h.from + ' to ' + h.to : 'Posted as ' + h.to),
                el('time', { datetime: h.at }, ' ' + formatDateTime(h.at))));
          }))));
      }

      // Comments
      stack.append(commentsSection(post));

      host.replaceChildren(stack);
      U.ui.refreshIcons();
      if (jumpToComments) document.getElementById('comments').scrollIntoView({ behavior: 'smooth' });
    }

    /* Claims on a found item.
       Finder: the list of requests with Accept / Reject.
       Everyone else: their own claim, or a button to claim it. */
    function claimsPanel(post) {
      var again = function () { render(false); };

      if (post.userId === me.id) {
        var claims = U.claims.forPost(post.id);
        return el('section', { class: 'panel' }, el('h2', null, 'Claim requests (' + claims.length + ')'),
          claims.length ? el('div', { class: 'claim-list' }, claims.map(function (c) { return U.claims.card(c, 'finder', again); }))
                        : el('p', { class: 'field-help' }, 'Nobody has claimed this yet. Keep one identifying detail private so you can check the real owner.'));
      }

      var mine = U.claims.forPost(post.id).filter(function (c) { return c.claimantId === me.id; });
      var gate = U.claims.canClaim(post, me);
      var parts = [el('h2', null, 'Is this yours?')];

      if (mine.length) parts.push(el('div', { class: 'claim-list' }, U.claims.card(mine[0], 'claimant', again)));
      if (gate.ok) {
        parts.push(el('p', { class: 'field-help' }, 'Send a claim with details only the owner would know. The finder will review it.'),
          el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button',
            onclick: function () { U.claims.openClaimDialog(post, again); } }, 'Claim this item')));
      } else if (gate.reason) {
        parts.push(el('p', { class: 'field-help' }, gate.reason));
      } else if (!mine.length) {
        return null;
      }
      return el('section', { class: 'panel', id: 'claim' }, parts);
    }

    /* Comment box, thread, replies, comment likes. */
    function commentsSection(post) {
      var tree = U.interactions.commentsFor(post.id);
      var total = tree.reduce(function (n, c) { return n + 1 + c.replies.length; }, 0);

      /* A comment form. replyTo = the comment being answered (or null for a new comment).
         prefill puts "@name " at the start of a reply so it is clear who it is for. */
      function commentForm(replyTo, prefill) {
        var box = el('textarea', { class: 'input short', maxlength: 500, 'aria-label': replyTo ? 'Write a reply' : 'Write a comment',
          placeholder: replyTo ? 'Write a reply...' : 'Write a comment... use @username to tag someone' }, prefill || '');
        var error = el('p', { class: 'field-error', role: 'alert' });
        var submitButton = el('button', { class: 'btn btn-sm', type: 'submit' }, replyTo ? 'Reply' : 'Post comment');
        var form = el('form', { class: 'comment-form', novalidate: true }, box, error, submitButton);

        var sending = false;                                 // blocks a second submit while one is in progress
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          if (sending) return;
          sending = true;
          submitButton.disabled = true;

          var result = U.interactions.addComment(post.id, box.value, replyTo ? replyTo.id : null);
          if (!result.ok) {                                  // show the problem and let them try again
            error.textContent = result.error;
            sending = false;
            submitButton.disabled = false;
            return;
          }
          U.ui.toast(replyTo ? 'Reply posted.' : 'Comment posted.');
          render(true);                                      // redraws the page with fresh, empty forms
        });
        return form;
      }

      /* One comment (or reply), with its like button, reply button and replies. */
      function commentItem(c) {
        var author = c.author || { fullName: 'Deleted user' };

        var head = el('div', { class: 'comment-head' },
          U.ui.userLink(c.author, 'user-link', el('strong', null, author.fullName)),
          el('time', null, U.ui.timeAgo(c.createdAt)));
        if (c.userId === me.id) {
          head.append(el('button', { class: 'link-btn', type: 'button', onclick: function () {
            var result = U.interactions.deleteComment(c.id);
            if (!result.ok) return U.ui.toast(result.error, 'error');
            render(true);
          } }, 'Delete'));
        }

        // Like button updates in place (no full page redraw)
        var likeCount = el('span', null, String(c.likes));
        var likeButton = el('button', { type: 'button', class: c.likedByMe ? 'is-on' : '', 'aria-label': 'Like comment' },
          icon('heart'), likeCount);
        likeButton.addEventListener('click', function () {
          var result = U.interactions.toggleCommentLike(c.id);
          if (!result) return;
          likeButton.classList.toggle('is-on', result.liked);
          likeCount.textContent = String(result.count);
        });

        // Reply button opens (or closes) a small form under this comment
        var replySlot = el('div', { class: 'reply-slot' });
        var replyButton = el('button', { type: 'button' }, icon('corner-down-right'), 'Reply');
        replyButton.addEventListener('click', function () {
          if (replySlot.firstChild) return replySlot.replaceChildren();
          var form = commentForm(c, author.username ? '@' + author.username + ' ' : '');
          replySlot.replaceChildren(form);
          form.querySelector('textarea').focus();
        });

        return el('li', { class: 'comment' },
          U.ui.userLink(c.author, 'avatar-link', U.ui.avatar(c.author)),
          el('div', { class: 'comment-main' },
            el('div', { class: 'comment-body' }, head, el('p', { class: 'comment-text' }, U.interactions.renderText(c.text))),
            el('div', { class: 'comment-actions' }, likeButton, replyButton),
            replySlot,
            c.replies && c.replies.length ? el('ul', { class: 'replies' }, c.replies.map(commentItem)) : null));
      }

      var thread = tree.length
        ? el('ul', { class: 'comment-list' }, tree.map(commentItem))
        : el('p', { class: 'field-help' }, 'No comments yet. Be the first to help.');

      return el('section', { class: 'panel', id: 'comments' },
        el('h2', null, 'Comments (' + total + ')'), commentForm(null, ''), thread);
    }

    render(location.hash === '#comments');

    // Arrived from a "Claim this item" button: open the claim form straight away
    var arrivedToClaim = new URLSearchParams(location.search).get('claim') === '1';
    var startPost = U.posts.byId(id);
    if (arrivedToClaim && startPost && U.claims.canClaim(startPost, me).ok) {
      U.claims.openClaimDialog(startPost, function () { render(false); });
    }
  }

  U.itemDetails = { init: init };
})(window.UCLF);
