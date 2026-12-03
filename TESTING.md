# Testing - Look & Find

## 1. What was tested automatically
The whole app was loaded page by page in a simulated browser and driven through its real forms, buttons
and dialogs. **100 checks passed, 0 failed, no JavaScript errors**, plus separate suites for the claim flow,
the administrator area, the social extras (replies, comment likes, tags, mentions, profiles) and search.
A static audit also confirmed: every link and script resolves, no duplicate ids, every page loads the same
scripts in the same order, every CSS variable is defined, no `innerHTML` / `eval` anywhere (user text is
always inserted as text), and only the approved external library (Lucide) is used.

## 2. Requirements checklist (from the project brief, section 24)
| # | Requirement | Result |
|---|-------------|--------|
| 1 | Registration creates user records | Pass (duplicates by username and email refused) |
| 2 | Login against stored records | Pass (username or email, wrong password refused) |
| 3 | Users can log out | Pass; protected pages redirect when logged out |
| 4 | Create lost and found posts | Pass |
| 5 | Posts persist after refresh | Pass |
| 6 | Edit and delete own posts | Pass |
| 7 | Posts appear in the right feed | Pass |
| 8 | Likes work and update counts | Pass |
| 9 | No repeated likes | Pass |
| 10 | Comments submitted and displayed | Pass (plus replies, comment likes, mentions) |
| 11 | Reposts keep the original reference | Pass; own post and repeat reposts refused |
| 12 | Sharing works | Pass: copy link and WhatsApp; device share where supported |
| 13 | Notifications generated | Pass for likes, comments, replies, mentions, reposts, claims, status, removals |
| 14 | Notifications scoped to the right user | Pass |
| 15 | Mark notifications as read | Pass (one, all, counter) |
| 16 | Search and filters | Pass |
| 17 | Status updates | Pass; invalid changes refused |
| 18 | Status history kept | Pass |
| 19 | Claims submitted and reviewed | Pass |
| 20 | Claim decisions notify | Pass |
| 21 | Empty states | Pass (exact wording from the brief) |
| 22 | Floating + button behaviour | Pass (hides on scroll, returns at top and on a new page) |
| 23 | Mobile navigation | Pass (exactly three bottom buttons, no messaging) |
| 24 | Profile drawer slides in and out | Pass (close icon, backdrop, click outside) |
| 25 | Bottom nav stays fixed | Pass by design (`position: fixed`); confirm visually (section 3) |
| 26 | Admin dashboard shows stored data | Pass |
| 27 | Pages work on mobile and desktop | Layout rules written for each size; confirm visually (section 3) |
| 28 | Form validation | Pass |
| 29 | Feedback after actions | Pass (toasts and inline messages) |
| 30 | Missing or invalid stored data handled | Pass (corrupted or wrong-type data is ignored, admin recreated) |

Security checks also passed: other users cannot edit, delete or change the status of your posts; only the
finder can accept or reject a claim; a non-admin cannot reach admin pages or resolve reports; suspended
accounts are logged out and cannot log in.

## 3. Check these yourself before your defence
A simulated browser cannot see or touch, so please verify these on a real phone and laptop in Chrome:
- [ ] **Look**: open every page at phone width (DevTools device toolbar, e.g. iPhone 12) and desktop width; nothing overlaps or runs off the screen
- [ ] **Bottom nav** stays fixed while scrolling, and the **+ button** sits above it and hides while scrolling
- [ ] **Profile picture upload** on register, edit profile and the report forms: preview appears, wrong file types and huge files are refused
- [ ] **Share**: Copy link copies, WhatsApp opens, "Share using your device" appears on a phone
- [ ] **Dark mode** looks right on every page, including the admin pages
- [ ] **Swipe** the category chips on the browse page; the drawer animation feels smooth
- [ ] Open the site in a second browser profile to confirm data is **not** shared (expected prototype behaviour)
- [ ] Run **Lighthouse** (Chrome DevTools) on `index.html` for accessibility and performance scores to quote in your report

## 4. Suggested demo script
1. Log in as `chioma_n`; show the feed, dark mode, the + button, and report a lost item with a photo.
2. Log in as `emeka_o`; like, comment, reply with an `@mention`, repost and share; claim a found item.
3. Back as `chioma_n`: show notifications and the unread badge.
4. As the finder (`aisha_b`): review the claim, accept it, then mark the item **Handed Over**.
5. Log in as `admin`: dashboard, a reported post, suspend a user, delete a post.
