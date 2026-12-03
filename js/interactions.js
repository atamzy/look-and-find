/* ==========================================================================
   LOOK & FIND  |  js/interactions.js
   --------------------------------------------------------------------------
   PURPOSE : The social features: likes, comments (with replies, comment likes
             and @mentions), reposts and sharing.
   TABLES  : lf_likes    { id, postId, userId, createdAt }
             lf_comments { id, postId, userId, text, parentId (set on replies), createdAt }
             lf_comment_likes { id, commentId, userId, createdAt }
             lf_reposts  { id, originalPostId, userId, message, createdAt }
   RULES   : - One like per user per post (liking again un-likes).
             - A comment can only be deleted by the person who wrote it.
             - The same comment sent twice within 30 seconds is saved once.
             - You can repost other people's posts, once each. A repost keeps
               a reference (originalPostId) to the original, never a copy.
             - Likes, comments and reposts notify the post's author.
   ENTRY   : handle(action, postId, redraw) is called by the feed and the
             details page when a button is pressed.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon, S = U.storage;

  function findPost(postId) {
    return S.get('posts', []).find(function (p) { return p.id === postId; }) || null;
  }


  /* ---------- LIKES ----------------------------------------------------------- */

  /* Like the post, or remove the like if it is already liked. */
  function toggleLike(postId) {
    var me = U.currentUser(), post = findPost(postId);
    if (!me || !post) return;

    var likes = S.get('likes', []);
    var existing = likes.findIndex(function (l) { return l.postId === postId && l.userId === me.id; });

    if (existing !== -1) {
      likes.splice(existing, 1);                                   // unlike
    } else {
      likes.push({ id: S.uid('like'), postId: postId, userId: me.id, createdAt: new Date().toISOString() });
      U.notifications.notify({ userId: post.userId, type: 'like', actorId: me.id, postId: postId });
    }
    S.set('likes', likes);
  }


  /* ---------- COMMENTS, REPLIES, COMMENT LIKES AND @MENTIONS ------------------
     A comment with a parentId is a reply. Replies are one level deep: replying
     to a reply attaches it to the same thread (the text starts with @name so
     it is clear who it is for). */

  var MENTION = /@([a-z0-9_.]{3,20})/gi;
  var cleanName = function (raw) { return raw.replace(/\.+$/, '').toLowerCase(); };   // drop a trailing full stop

  /* Real accounts mentioned in some text with @username. */
  function mentionedUsers(text) {
    var users = S.get('users', []), found = [];
    (text.match(MENTION) || []).forEach(function (m) {
      var user = users.find(function (u) { return u.username === cleanName(m.slice(1)); });
      if (user && found.indexOf(user) === -1) found.push(user);
    });
    return found;
  }

  /* Turn comment text into display pieces: plain text plus links for real @mentions.
     Everything is built as text nodes, never HTML, so it is safe. */
  function renderText(text) {
    var users = S.get('users', []), pieces = [], last = 0, match;
    var re = /@([a-z0-9_.]{3,20})/gi;

    while ((match = re.exec(text))) {
      var name = cleanName(match[1]);
      var user = users.find(function (u) { return u.username === name; });
      if (!user) continue;

      var end = match.index + 1 + name.length;
      if (match.index > last) pieces.push(text.slice(last, match.index));
      pieces.push(el('a', { class: 'mention', href: 'profile.html?u=' + encodeURIComponent(user.username) }, '@' + user.username));
      last = end;
      re.lastIndex = end;
    }
    if (last < text.length) pieces.push(text.slice(last));
    return pieces;
  }

  /* A post's comments as a list of top-level comments, oldest first. Each has
     author, likes, likedByMe and a replies[] array (also oldest first). */
  function commentsFor(postId) {
    var me = U.currentUser();
    var users = S.get('users', []);
    var likeRows = S.get('comment_likes', []);

    var all = S.get('comments', [])
      .filter(function (c) { return c.postId === postId; })
      .sort(function (a, b) { return a.createdAt.localeCompare(b.createdAt); })
      .map(function (c) {
        var mine = likeRows.filter(function (l) { return l.commentId === c.id; });
        return Object.assign({}, c, {
          author: users.find(function (u) { return u.id === c.userId; }) || null,
          likes: mine.length,
          likedByMe: !!me && mine.some(function (l) { return l.userId === me.id; })
        });
      });

    var top = all.filter(function (c) { return !c.parentId; });
    top.forEach(function (t) { t.replies = all.filter(function (c) { return c.parentId === t.id; }); });
    return top;
  }

  /* Add a comment, or a reply when replyToId is given.
     Who gets notified:  the comment replied to (reply), the post's author
     (comment), and anyone tagged with @username (mention). Nobody is notified
     twice for the same comment, and never about their own action. */
  function addComment(postId, text, replyToId) {
    var me = U.currentUser(), post = findPost(postId);
    var clean = (text || '').trim();

    if (!me || !post) return { ok: false, error: 'This post is no longer available.' };
    if (!clean) return { ok: false, error: 'Write a comment first.' };
    if (clean.length > 500) return { ok: false, error: 'Keep comments under 500 characters.' };

    var comments = S.get('comments', []);

    // Replying? Find the comment being answered and its thread.
    var target = null, parentId = null;
    if (replyToId) {
      target = comments.find(function (c) { return c.id === replyToId && c.postId === postId; });
      if (!target) return { ok: false, error: 'That comment is no longer available.' };
      parentId = target.parentId || target.id;
    }

    // Double-tap protection: the same words, on the same post/thread, by the same
    // person within 30 seconds are treated as one comment.
    var justPosted = comments.some(function (c) {
      return c.postId === postId && c.userId === me.id && c.text === clean && (c.parentId || null) === parentId &&
             Date.now() - new Date(c.createdAt).getTime() < 30000;
    });
    if (justPosted) return { ok: true, duplicate: true };

    comments.push({ id: S.uid('cmt'), postId: postId, userId: me.id, text: clean, parentId: parentId,
                    createdAt: new Date().toISOString() });
    if (!S.set('comments', comments)) return { ok: false, error: 'Could not save your comment.' };

    // Notifications (each person at most once)
    var told = {};
    function tell(userId, type) {
      if (!userId || userId === me.id || told[userId]) return;
      told[userId] = true;
      U.notifications.notify({ userId: userId, type: type, actorId: me.id, postId: postId });
    }
    if (target) tell(target.userId, 'reply');
    tell(post.userId, 'comment');
    mentionedUsers(clean).forEach(function (u) { tell(u.id, 'mention'); });

    return { ok: true };
  }

  /* Like or un-like a comment. Returns { liked, count } for updating the button. */
  function toggleCommentLike(commentId) {
    var me = U.currentUser();
    var comment = S.get('comments', []).find(function (c) { return c.id === commentId; });
    if (!me || !comment) return null;

    var rows = S.get('comment_likes', []);
    var index = rows.findIndex(function (l) { return l.commentId === commentId && l.userId === me.id; });
    var liked = index === -1;

    if (liked) {
      rows.push({ id: S.uid('clike'), commentId: commentId, userId: me.id, createdAt: new Date().toISOString() });
      U.notifications.notify({ userId: comment.userId, type: 'comment_like', actorId: me.id, postId: comment.postId });
    } else {
      rows.splice(index, 1);
    }
    S.set('comment_likes', rows);
    return { liked: liked, count: rows.filter(function (l) { return l.commentId === commentId; }).length };
  }

  /* Only the comment's own author can delete it. Its replies and likes go with it. */
  function deleteComment(commentId) {
    var me = U.currentUser();
    var comments = S.get('comments', []);
    var comment = comments.find(function (c) { return c.id === commentId; });
    if (!me || !comment || comment.userId !== me.id) return { ok: false, error: 'You can only delete your own comments.' };

    var gone = comments.filter(function (c) { return c.id === commentId || c.parentId === commentId; })
      .map(function (c) { return c.id; });
    S.set('comments', comments.filter(function (c) { return gone.indexOf(c.id) === -1; }));
    S.set('comment_likes', S.get('comment_likes', []).filter(function (l) { return gone.indexOf(l.commentId) === -1; }));
    return { ok: true };
  }


  /* ---------- REPOSTS --------------------------------------------------------- */

  function repost(postId, message) {
    var me = U.currentUser(), post = findPost(postId);
    var note = (message || '').trim();

    if (!me || !post) return { ok: false, error: 'This post is no longer available.' };
    if (post.userId === me.id) return { ok: false, error: 'You cannot repost your own post.' };
    if (note.length > 200) return { ok: false, error: 'Keep your message under 200 characters.' };

    var reposts = S.get('reposts', []);
    if (reposts.some(function (r) { return r.originalPostId === postId && r.userId === me.id; })) {
      return { ok: false, error: 'You have already reposted this.' };           // no repeated reposts
    }
    reposts.push({ id: S.uid('repost'), originalPostId: postId, userId: me.id, message: note,
                   createdAt: new Date().toISOString() });
    if (!S.set('reposts', reposts)) return { ok: false, error: 'Could not save the repost.' };

    U.notifications.notify({ userId: post.userId, type: 'repost', actorId: me.id, postId: postId });
    return { ok: true };
  }

  /* Remove your own repost. */
  function unrepost(repostId) {
    var me = U.currentUser();
    var reposts = S.get('reposts', []);
    var target = reposts.find(function (r) { return r.id === repostId; });
    if (!me || !target || target.userId !== me.id) return { ok: false, error: 'You can only undo your own repost.' };
    S.set('reposts', reposts.filter(function (r) { return r.id !== repostId; }));
    return { ok: true };
  }

  /* Dialog asking for an optional message, then reposting. */
  function openRepostDialog(postId, done) {
    var box = el('textarea', { class: 'input short', maxlength: 200, 'aria-label': 'Optional message', placeholder: 'Add a message (optional)' });
    U.ui.modal({
      title: 'Repost this post',
      body: el('div', { class: 'modal-form' },
        el('p', { class: 'modal-text' }, 'The original author is credited and the post stays linked to the original.'), box),
      actions: [
        { label: 'Cancel', kind: 'ghost', onClick: function (close) { close(); } },
        { label: 'Repost', onClick: function (close) {
          var result = repost(postId, box.value);
          if (!result.ok) return U.ui.toast(result.error, 'error');
          close(); U.ui.toast('Reposted.'); if (done) done();
        } }
      ]
    });
  }


  /* ---------- SHARING --------------------------------------------------------- */

  /* Link to a post's details page. In this prototype it only works in the same
     browser, or once the folder is hosted (a demonstration link). */
  function postLink(postId) {
    return new URL('item-details.html?id=' + encodeURIComponent(postId), location.href).href;
  }

  /* Copy text; falls back to an old method if the Clipboard API is blocked. */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* try the fallback */ }
    var temp = el('textarea', { style: 'position:fixed;opacity:0', 'aria-hidden': 'true' }, text);
    document.body.append(temp);
    temp.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
    temp.remove();
    return ok;
  }

  function openShareDialog(postId) {
    var post = findPost(postId);
    if (!post) return;

    var link = postLink(postId);
    var message = (post.type === 'lost' ? 'Lost on campus: ' : 'Found on campus: ') + post.itemName + ' - Look & Find';
    var linkBox = el('input', { class: 'input', readonly: true, value: link, 'aria-label': 'Post link' });

    // Always available: copy the link (the box lets people copy by hand if needed)
    var rows = [
      el('button', { class: 'nav-link', type: 'button', onclick: async function () {
        U.ui.toast((await copyText(link)) ? 'Link copied.' : 'Press and hold the link to copy it.', ''); } },
        icon('link'), 'Copy post link'),
      el('button', { class: 'nav-link', type: 'button', onclick: function () {
        window.open('https://wa.me/?text=' + encodeURIComponent(message + ' ' + link), '_blank', 'noopener'); } },
        icon('message-circle'), 'Share on WhatsApp')
    ];

    // Only where the browser supports the Web Share API (most phones)
    if (navigator.share) {
      rows.push(el('button', { class: 'nav-link', type: 'button', onclick: function () {
        navigator.share({ title: post.itemName, text: message, url: link }).catch(function () { /* cancelled */ }); } },
        icon('share-2'), 'Share using your device'));
    }

    U.ui.modal({
      title: 'Share this post',
      body: el('div', { class: 'modal-form' },
        el('div', { class: 'share-list' }, rows), linkBox,
        el('p', { class: 'field-help' }, 'Demonstration link: it opens in this browser, or anywhere once the app is hosted online.')),
      actions: [{ label: 'Close', kind: 'ghost', onClick: function (close) { close(); } }]
    });
    U.ui.refreshIcons();
  }


  /* ---------- BUTTON HANDLER -------------------------------------------------- */

  /* action: like | comment | repost | share | report | unrepost (unrepost uses a repost id)
     redraw: function that refreshes the page after a change. */
  function handle(action, id, redraw) {
    if (action === 'like')    { toggleLike(id); if (redraw) redraw(); }
    if (action === 'comment') { location.href = 'item-details.html?id=' + encodeURIComponent(id) + '#comments'; }
    if (action === 'share')   { openShareDialog(id); }
    if (action === 'report')  { U.reports.openDialog(id); }
    if (action === 'repost')  {
      var post = findPost(id), me = U.currentUser();
      if (post && me && post.userId === me.id) return U.ui.toast('You cannot repost your own post.', 'error');
      if (S.get('reposts', []).some(function (r) { return r.originalPostId === id && me && r.userId === me.id; })) {
        return U.ui.toast('You have already reposted this.', 'error');
      }
      openRepostDialog(id, redraw);
    }
    if (action === 'unrepost') {
      var result = unrepost(id);
      U.ui.toast(result.ok ? 'Repost removed.' : result.error, result.ok ? '' : 'error');
      if (redraw) redraw();
    }
  }

  U.interactions = { handle: handle, toggleLike: toggleLike, commentsFor: commentsFor, addComment: addComment,
                     toggleCommentLike: toggleCommentLike, renderText: renderText, deleteComment: deleteComment, repost: repost, unrepost: unrepost };
})(window.UCLF);
