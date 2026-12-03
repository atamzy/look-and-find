# Look & Find

A social-driven **Lost and Found** web app for students of the **University of Nigeria, Nsukka (UNN)**.
Students post what they have lost or found, like, comment, reply and repost, get in-app notifications,
claim found items with proof of ownership, and track an item until it is handed over. An administrator
dashboard handles users, reports, posts and claims.

Built as an undergraduate IT project using only the approved stack:
**HTML5, CSS3, vanilla JavaScript, Local Storage, FileReader API, JSON, Lucide icons, Google Fonts.**
No frameworks, no backend, no database server.

---

## Run it
1. Open the folder in **VS Code** and start **Live Server** on `index.html` (or open `index.html` directly in Chrome).
2. You need an internet connection: icons (Lucide) and the Inter font load from the web.
3. Log in with a demo account below, or register your own.

## Demo accounts (demonstration only)
| Role  | Username / email | Password |
|-------|------------------|----------|
| Administrator | `admin` | `Admin@123` |
| Students | `chioma_n`, `emeka_o`, `aisha_b` | `Demo@1234` |

The first time the app opens it creates these accounts plus six sample posts, one sample claim and one
sample report so nothing looks empty. Remove them any time from **Settings > Remove demo data**.
To start completely fresh, clear the site's Local Storage in Chrome DevTools (Application tab).

## Features
**Accounts** - register (with optional photo), log in by email or username, log out, edit profile, change email and password, delete account.
**Feed** - Looking For / Found Items tabs, category filter, post cards, reposts, trending and discovery panel.
**Posting** - lost and found report forms with photo preview, tags, edit and delete, My Lost Items and My Found Items.
**Social** - likes, comments, replies, comment likes, `@mentions`, reposts (linked to the original), sharing (copy link, WhatsApp, device share), profile pages for other people.
**Notifications** - in-app only: likes, comments, replies, mentions, reposts, claims, status updates; unread counter; mark one or all as read.
**Search** - search box plus filters (type, category, status, location, tag, date) and a browse page with category chips and sorting.
**Recovery tracking** - status per post (with rules for allowed changes), status history, ownership claims (submit, accept, reject), separate hand-over step.
**Administrator** - dashboard statistics, status monitor, recent activity, user suspension, reported content, post deletion, claim overview.
**Design** - mobile-first responsive layouts for phone, tablet and desktop; lime green brand colour; light and charcoal dark mode.

## Pages
`index` `login` `register` `search` `browse` `notifications` `profile` `user-dashboard` `report-lost` `report-found`
`item-details` `my-lost-items` `my-found-items` `claims` `settings` and, in `admin/`:
`admin-dashboard` `manage-users` `manage-reports` `manage-claims`.

## Folder guide
```text
look-and-find/
├── *.html                     the pages listed above
├── admin/                     administrator pages
├── css/
│   ├── style.css              colour tokens (light + dark), base styles, page layout
│   ├── components.css         buttons, cards, tabs, navigation, drawer, dialogs, and more
│   ├── responsive.css         mobile / tablet / desktop layouts
│   ├── auth.css               login and register pages
│   └── dashboard.css          profile and administrator pages
├── js/
│   ├── storage.js             Local Storage wrapper (safe reads, ids, current user)
│   ├── ui.js                  safe DOM builder, toasts, dialogs, image reader
│   ├── theme.js               light / dark mode
│   ├── auth.js                register, login, logout, passwords
│   ├── seed.js                demo data
│   ├── posts.js               post data, validation, create / edit / delete
│   ├── status.js              statuses, allowed changes, history
│   ├── interactions.js        likes, comments, replies, reposts, sharing
│   ├── claims.js              ownership claims
│   ├── reports.js             reporting posts
│   ├── notifications.js       notification records and page
│   ├── feed.js  search.js  browse.js  profile.js  item-details.js
│   ├── my-items.js  post-form.js  dashboard.js  settings.js
│   ├── navigation.js          sidebar, mobile top bar, drawer, bottom nav, + button
│   ├── admin.js               administrator area
│   └── app.js                 start-up script (always loaded last)
├── assets/images/favicon.svg
├── README.md   TESTING.md   .gitignore
```

## Data (Local Storage keys, all prefixed `lf_`)
`users` `session` `posts` `likes` `comments` `comment_likes` `reposts` `claims` `notifications`
`status_history` `reports` `theme` `seeded`. Counts (likes, comments, reposts) are calculated from these
tables, so they cannot get out of step with the real data.

## Deploy with GitHub
```bash
cd look-and-find
git init
git add .
git commit -m "Look & Find: complete prototype"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/look-and-find.git
git push -u origin main
```
Then on GitHub: **Settings > Pages > Build and deployment > Deploy from a branch > main / (root) > Save**.
After a minute the app is live at `https://YOUR-USERNAME.github.io/look-and-find/`. (Netlify also works:
drag the folder onto app.netlify.com/drop.) GitHub Pages uses HTTPS, which is what password hashing needs
to use the browser's full SHA-256.

## Limitations (please read)
- **Frontend-only prototype.** Data lives in each browser's Local Storage. It does **not** sync between
  devices or users, and there is no real-time behaviour. Different "users" are accounts in the *same* browser.
- **Login is a demonstration, not production security.** Passwords are hashed in the browser, but anyone
  with access to the browser can read or change the stored data, including the admin checks.
- **One session per browser.** Logging in as someone else in a second tab changes the first tab too.
- **Shared links** (`item-details.html?id=...`) only open the post in the same browser, or anywhere once hosted;
  they are demonstration links.
- **Storage space** is about 5 MB per browser. Photos are shrunk before saving, but a few dozen photos will fill it.
- No messaging system, by design (outside the project scope).
