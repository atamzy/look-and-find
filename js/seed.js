/* ==========================================================================
   LOOK & FIND  |  js/seed.js
   --------------------------------------------------------------------------
   PURPOSE : Fills an empty browser with a few DEMO users and posts the first
             time the app opens, so the feed is not blank during a demo.
   NOTES   : Runs once (remembered by the "lf_seeded" flag).
             Demo users all use the password  Demo@1234
             These are sample records only, not real people or real reports.
   ========================================================================== */
(function (U) {
  'use strict';

  var S = U.storage;

  var DEMO_USERS = [
    { id: 'u_demo_chioma', fullName: 'Chioma Nwosu', username: 'chioma_n', email: 'chioma@lookandfind.demo' },
    { id: 'u_demo_emeka',  fullName: 'Emeka Okafor', username: 'emeka_o',  email: 'emeka@lookandfind.demo' },
    { id: 'u_demo_aisha',  fullName: 'Aisha Bello',  username: 'aisha_b',  email: 'aisha@lookandfind.demo' }
  ];

  /* hoursAgo: how long ago it was posted. likes/comments/reposts reference
     the demo user ids above. */
  var DEMO_POSTS = [
    { type: 'lost',  by: 'u_demo_chioma', hoursAgo: 2,  itemName: 'Black HP laptop',
      tags: ['laptop', 'hp', 'engineering'],
      category: 'Electronics', location: 'Faculty of Engineering lecture theatre',
      description: 'Left in a black sleeve with a green sticker on the lid. Very important project files on it.',
      status: 'Not Found', likes: ['u_demo_emeka', 'u_demo_aisha'], reposts: ['u_demo_emeka'],
      comments: [['u_demo_aisha', 'I will ask around the lecture theatre tomorrow morning.']] },
    { type: 'found', by: 'u_demo_emeka',  hoursAgo: 5,  itemName: 'Bunch of keys with a blue tag',
      tags: ['keys', 'bluetag'],
      category: 'Keys', location: 'Faculty of Arts car park',
      description: 'Four keys on a ring with a blue fabric tag. Describe the tag to claim them.',
      status: 'Available', likes: ['u_demo_chioma'], reposts: [], comments: [] },
    { type: 'lost',  by: 'u_demo_aisha',  hoursAgo: 9,  itemName: 'Student ID card',
      tags: ['idcard', 'exams'],
      category: 'Identification cards', location: 'Near the Students\' Union Building',
      description: 'Lost my university ID card. If found please post here, I really need it for exams.',
      status: 'Not Found', likes: ['u_demo_chioma', 'u_demo_emeka'], reposts: [], comments: [] },
    { type: 'found', by: 'u_demo_aisha',  hoursAgo: 20, itemName: 'Smartphone with a cracked case',
      tags: ['phone', 'library'],
      category: 'Electronics', location: 'Nnamdi Azikiwe Library, second floor',
      description: 'Found on a reading desk. Screen is locked. The owner should tell me the wallpaper to claim it.',
      status: 'Claim Requested', likes: ['u_demo_emeka'], reposts: ['u_demo_chioma'],
      claims: [{ by: 'u_demo_emeka', name: 'Emeka Okafor',
                 why: 'It is my phone. The lock screen is a photo of my younger sister and the case cracked when I dropped it on the library steps.',
                 details: 'Black case, small chip on the top-left corner of the screen.' }],
      comments: [['u_demo_chioma', 'Hope the owner sees this soon!']] },
    { type: 'lost',  by: 'u_demo_emeka',  hoursAgo: 28, itemName: 'Organic Chemistry textbook',
      tags: ['chemistry', 'textbook'],
      category: 'Books and academic materials', location: 'Faculty of Physical Sciences',
      description: 'Has my name on the first page and lots of highlighted notes.',
      status: 'Not Found', likes: [], reposts: [], comments: [] },
    { type: 'found', by: 'u_demo_chioma', hoursAgo: 40, itemName: 'Navy blue hoodie',
      tags: ['hoodie', 'navy'],
      reports: [{ by: 'u_demo_emeka', reason: 'Fake or misleading', note: 'Sample report so the admin page has something to review.' }],
      category: 'Clothing', location: 'Students\' Union Building',
      description: 'Found on a bench. Medium size with a small stain on the sleeve.',
      status: 'Available', likes: ['u_demo_aisha'], reposts: [], comments: [] }
  ];

  /* Create demo users and posts once. */
  function run() {
    if (S.get('seeded', false)) return Promise.resolve();

    return U.auth.hash('Demo@1234').then(function (passwordHash) {
      var now = Date.now();
      var iso = function (hoursAgo) { return new Date(now - hoursAgo * 3600 * 1000).toISOString(); };

      // Users (skip any username that already exists)
      var users = S.get('users', []);
      DEMO_USERS.forEach(function (d) {
        if (users.some(function (u) { return u.username === d.username; })) return;
        users.push(Object.assign({}, d, { passwordHash: passwordHash, avatar: '', role: 'user',
                                          status: 'active', createdAt: iso(24 * 14) }));
      });
      S.set('users', users);

      // Posts, plus their likes, comments and reposts (only if no posts exist yet)
      if (S.get('posts', []).length === 0) {
        var posts = [], likes = [], comments = [], reposts = [], claims = [], history = [], reports = [];

        DEMO_POSTS.forEach(function (d) {
          var id = S.uid('post');
          posts.push({ id: id, type: d.type, userId: d.by, itemName: d.itemName, category: d.category,
                       description: d.description, location: d.location, date: iso(d.hoursAgo + 3).slice(0, 10),
                       extraInfo: '', tags: d.tags || [], image: '', status: d.status,
                       createdAt: iso(d.hoursAgo), updatedAt: iso(d.hoursAgo) });
          // Status history: posted, plus the later change if the demo post is not at its starting status
          var start = d.type === 'lost' ? 'Not Found' : 'Available';
          history.push({ id: S.uid('hist'), postId: id, from: null, to: start, byUserId: d.by, at: iso(d.hoursAgo) });
          if (d.status !== start) history.push({ id: S.uid('hist'), postId: id, from: start, to: d.status, byUserId: d.by, at: iso(d.hoursAgo - 2) });

          // Demo claims on this post
          (d.claims || []).forEach(function (c) {
            claims.push({ id: S.uid('claim'), postId: id, claimantId: c.by, claimantName: c.name, ownershipExplanation: c.why,
                          identifyingDetails: c.details, status: 'Pending', createdAt: iso(d.hoursAgo - 2), decidedAt: null });
          });

          // Sample reports (for the admin demo)
          (d.reports || []).forEach(function (r) {
            reports.push({ id: S.uid('report'), postId: id, reporterId: r.by, reason: r.reason, note: r.note,
                           status: 'Open', createdAt: iso(d.hoursAgo - 3), resolvedAt: null });
          });

          d.likes.forEach(function (uid) { likes.push({ id: S.uid('like'), postId: id, userId: uid, createdAt: iso(d.hoursAgo - 1) }); });
          d.reposts.forEach(function (uid) { reposts.push({ id: S.uid('repost'), originalPostId: id, userId: uid, message: '', createdAt: iso(d.hoursAgo - 1) }); });
          d.comments.forEach(function (c) { comments.push({ id: S.uid('cmt'), postId: id, userId: c[0], text: c[1], parentId: null, createdAt: iso(d.hoursAgo - 1) }); });
        });

        S.set('posts', posts); S.set('likes', likes); S.set('comments', comments); S.set('reposts', reposts);
        S.set('claims', claims); S.set('status_history', history); S.set('reports', reports);
      }
      S.set('seeded', true);
    });
  }

  U.seed = { run: run };
})(window.UCLF);
