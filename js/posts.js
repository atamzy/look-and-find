/* ==========================================================================
   LOOK & FIND  |  js/posts.js
   --------------------------------------------------------------------------
   PURPOSE : Everything about posts: reading them (with author and engagement
             counts), validating, creating, editing and deleting.
   POST    : { id, type: "lost" | "found", userId, itemName, category,
               description, location, date, extraInfo, tags[], image, status,
               createdAt, updatedAt }
   NOTE    : Likes, comments and reposts live in their own tables. Counts are
             calculated from those tables each time, so they can never drift
             out of sync with the real data.
   RULES   : Only a post's owner can edit it. The owner or an admin can
             delete it, and deleting removes everything attached to it.
   ========================================================================== */
(function (U) {
  'use strict';

  var S = U.storage;

  /* Item categories from the project brief, each with a Lucide icon name. */
  var CATEGORIES = [
    { name: 'Electronics',                  icon: 'smartphone' },
    { name: 'Identification cards',         icon: 'credit-card' },
    { name: 'Documents',                    icon: 'file-text' },
    { name: 'Wallets and purses',           icon: 'wallet' },
    { name: 'Clothing',                     icon: 'shirt' },
    { name: 'Books and academic materials', icon: 'book-open' },
    { name: 'Jewellery',                    icon: 'gem' },
    { name: 'Keys',                         icon: 'key-round' },
    { name: 'Bags',                         icon: 'backpack' },
    { name: 'Other belongings',             icon: 'package' }
  ];

  /* The status every new post starts with. */
  var STARTING_STATUS = { lost: 'Not Found', found: 'Available' };

  function categoryIcon(name) {
    var match = CATEGORIES.find(function (c) { return c.name === name; });
    return match ? match.icon : 'package';
  }

  /* Today's date as YYYY-MM-DD in the user's own time zone. */
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }


  /* ---------- READING -------------------------------------------------------- */

  /* Count rows per post in a table, e.g. { post_1: 3, post_2: 1 }. */
  function countBy(tableKey, field) {
    var counts = {};
    S.get(tableKey, []).forEach(function (row) { counts[row[field]] = (counts[row[field]] || 0) + 1; });
    return counts;
  }

  /* Every post, newest first, each extended with:
       author, likes, comments, reposts, likedByMe, repostedByMe, score (for trending). */
  function withMeta() {
    var me = U.currentUser();
    var users = S.get('users', []);
    var likes = countBy('likes', 'postId');
    var comments = countBy('comments', 'postId');
    var reposts = countBy('reposts', 'originalPostId');
    var myReposts = S.get('reposts', [])
      .filter(function (r) { return me && r.userId === me.id; })
      .map(function (r) { return r.originalPostId; });
    var myLikes = S.get('likes', [])
      .filter(function (l) { return me && l.userId === me.id; })
      .map(function (l) { return l.postId; });

    return S.get('posts', [])
      .map(function (post) {
        var likeCount = likes[post.id] || 0, repostCount = reposts[post.id] || 0;
        return Object.assign({}, post, {
          tags: post.tags || [],                       // older posts have no tags
          author: users.find(function (u) { return u.id === post.userId; }) || null,
          likes: likeCount,
          comments: comments[post.id] || 0,
          reposts: repostCount,
          likedByMe: myLikes.indexOf(post.id) !== -1,
          repostedByMe: myReposts.indexOf(post.id) !== -1,
          score: likeCount + repostCount * 2            // reposts count double
        });
      })
      .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
  }


  /* ---------- TAGS -----------------------------------------------------------
     Tags are short keywords like #keys or #blue that people can click to find
     similar posts. Typed as text ("#keys #blue" or "keys, blue"). Up to 5,
     each 2 to 20 letters or numbers; stored lowercase without the "#". */
  function parseTags(text) {
    var words = String(text || '').split(/[\s,]+/).map(function (w) { return w.replace(/^#+/, '').toLowerCase(); })
      .filter(Boolean);
    var tags = [];
    words.forEach(function (w) { if (tags.indexOf(w) === -1) tags.push(w); });

    if (tags.some(function (t) { return !/^[a-z0-9]{2,20}$/.test(t); })) {
      return { tags: [], error: 'Tags can only use letters and numbers (2 to 20 characters each).' };
    }
    if (tags.length > 5) return { tags: [], error: 'Use at most 5 tags.' };
    return { tags: tags, error: '' };
  }


  /* ---------- VALIDATION ----------------------------------------------------- */

  /* Check the report form. Returns { fieldName: "message" }; empty = valid. */
  function validate(values) {
    var errors = {};
    var name = (values.itemName || '').trim();
    var description = (values.description || '').trim();
    var location = (values.location || '').trim();

    if (name.length < 2 || name.length > 80) errors.itemName = 'Enter the item name (2 to 80 characters).';
    if (!CATEGORIES.some(function (c) { return c.name === values.category; })) errors.category = 'Choose a category.';
    if (description.length < 10 || description.length > 1000) errors.description = 'Describe the item in 10 to 1000 characters.';
    if (location.length < 2 || location.length > 120) errors.location = 'Enter the location (2 to 120 characters).';

    if (!values.date) errors.date = 'Choose the date.';
    else if (values.date > today()) errors.date = 'The date cannot be in the future.';

    if ((values.extraInfo || '').trim().length > 300) errors.extraInfo = 'Keep this under 300 characters.';

    var tagCheck = parseTags(values.tags);
    if (tagCheck.error) errors.tags = tagCheck.error;
    return errors;
  }

  /* Copy only the fields we accept, trimmed. */
  function clean(values) {
    return {
      itemName: values.itemName.trim(), category: values.category, description: values.description.trim(),
      location: values.location.trim(), date: values.date, extraInfo: (values.extraInfo || '').trim(),
      tags: parseTags(values.tags).tags
    };
  }


  /* ---------- CREATE / EDIT / DELETE ----------------------------------------- */

  /* Publish a new post. values.image is an optional data URL.
     Returns { ok: true, post } or { ok: false, errors }. */
  function create(type, values) {
    var me = U.currentUser();
    if (!me) return { ok: false, errors: { form: 'Please log in again.' } };

    var errors = validate(values);
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var now = new Date().toISOString();
    var post = Object.assign(clean(values), {
      id: S.uid('post'), type: type, userId: me.id, image: values.image || '',
      status: STARTING_STATUS[type], createdAt: now, updatedAt: now
    });

    var posts = S.get('posts', []);
    posts.push(post);

    // First status history entry: the post's creation
    var history = S.get('status_history', []);
    history.push({ id: S.uid('hist'), postId: post.id, from: null, to: post.status, byUserId: me.id, at: now });

    if (!S.set('posts', posts) || !S.set('status_history', history)) {
      return { ok: false, errors: { form: 'Could not save. Try a smaller photo.' } };
    }
    return { ok: true, post: post };
  }

  /* Save changes to a post. values.image: undefined = keep, "" = remove,
     data URL = replace. Only the owner may do this. */
  function update(id, values) {
    var me = U.currentUser();
    var posts = S.get('posts', []);
    var post = posts.find(function (p) { return p.id === id; });

    if (!me || !post || post.userId !== me.id) return { ok: false, errors: { form: 'You can only edit your own posts.' } };

    var errors = validate(values);
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    Object.assign(post, clean(values));
    if (values.image !== undefined) post.image = values.image;
    post.updatedAt = new Date().toISOString();

    if (!S.set('posts', posts)) return { ok: false, errors: { form: 'Could not save. Try a smaller photo.' } };
    return { ok: true, post: post };
  }

  /* Delete a post and everything attached to it (likes, comments, reposts,
     claims, notifications, reports, status history). Owner or admin only. */
  function remove(id) {
    var me = U.currentUser();
    var posts = S.get('posts', []);
    var post = posts.find(function (p) { return p.id === id; });

    if (!me || !post || (post.userId !== me.id && me.role !== 'admin')) {
      return { ok: false, error: 'You can only delete your own posts.' };
    }

    // Likes on this post's comments go too
    var commentIds = S.get('comments', []).filter(function (c) { return c.postId === id; })
      .map(function (c) { return c.id; });
    S.set('comment_likes', S.get('comment_likes', []).filter(function (l) { return commentIds.indexOf(l.commentId) === -1; }));

    S.set('posts', posts.filter(function (p) { return p.id !== id; }));
    ['likes', 'comments', 'claims', 'notifications', 'reports', 'status_history'].forEach(function (key) {
      S.set(key, S.get(key, []).filter(function (row) { return row.postId !== id; }));
    });
    S.set('reposts', S.get('reposts', []).filter(function (r) { return r.originalPostId !== id; }));
    return { ok: true };
  }


  U.posts = {
    CATEGORIES: CATEGORIES, categoryIcon: categoryIcon, today: today, parseTags: parseTags,
    withMeta: withMeta,
    byId: function (id) { return withMeta().find(function (p) { return p.id === id; }) || null; },
    validate: validate, create: create, update: update, remove: remove
  };
})(window.UCLF);
