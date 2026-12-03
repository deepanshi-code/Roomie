# Roomie — find a room, or a roommate, who lives like you

Most roommate platforms match on **rent and location**. Roommate arrangements usually fall apart over
**day-to-day habits**: sleep times, dishes, guests, noise, smoking, food, and how money is split.
Roomie is a listings site: people post a **room they have** or **what they are looking for**, browse
listings with filters, and see a habit-fit score with the reasons behind it. To get in touch you send a
**request with a short note**; chat opens only if the other person accepts. It is deliberately not a
dating-style app: no swiping, no likes, no "matches".

**Stack:** React 18 + Vite · Node.js + Express · SQLite (built into Node 22+, no install) · Socket.IO · JWT auth

---

## Quick start

Requires **Node.js 22.13+** (uses the built-in `node:sqlite`). Tested on Node 24.

```bash
npm install        # installs server + client (npm workspaces)
npm run seed       # creates the database with 23 demo users (resets all data!)
npm run dev        # API on http://localhost:4100, app on http://localhost:5180
```

Open http://localhost:5180 and log in with the local demo account:
**`demo@roomie.test` / `demo1234`** (every seeded user has the same test password).
Several seeded people have already sent the demo user a request (see **Requests**), and a few are already
connected, with chats. A roommate agreement draft is generated the first time either person opens it.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Server tests, then client tests (see [Testing](#testing)); `npm run test:server` / `npm run test:client` run one side |
| `npm run lint` | ESLint over server, client and scripts (see [Code quality](#code-quality-lint-and-ci)) |
| `npm run build` | Builds the React app to `client/dist` |
| `npm start` | Runs the API; it also serves `client/dist` if built (single-origin production mode) |
| `npm run start:demo` | Adds the demo data if the database is empty, then `npm start` (used on Render) |

Configuration: copy `server/.env.example` → `server/.env`. **Set `JWT_SECRET` before deploying.**
To put a demo online, see [Deploying](#deploying-render-demo).
The server refuses to start in production without it.

---

## Features

- **Sign up / log in** with bcrypt-hashed passwords and a JWT
- **Onboarding** in 7 steps: basics (city, budget, move-in, housing, gender preference) → bio and interests → 22 lifestyle questions in 5 categories
- Each question has your answer, **how much it matters** (4 levels), and an optional **dealbreaker**
- **Your listing** (one per member, created when setup is finished): "Room available" with rent, deposit,
  flat type, furnishing, household, flatmates, amenities and up to 8 photos of the place, or "Looking for a
  room" with the room and household you want. A room listing can only go live once it has a rent; any
  listing can be paused
- **Browse**: a grid of listings in your city whose budget and preferences fit yours (same eligibility rules
  as matching: budgets overlap, gender preferences, no dealbreakers either way), with tabs (all / rooms /
  people looking / saved), filters (budget, move-in date, room type, household, verified) and sorting
  (best habit fit, newest, lowest price)
- **Listing page**: the place (facts table, amenities, description, photos), the person (profile, written
  prompts, interests), "Living together" (habit fit, where you agree, what to talk about first) and a
  request panel whose state follows the relationship (send / sent / they asked you / connected / declined)
- **Requests**: send one with an optional note (300 characters); the owner sees your profile, note and
  fit, and accepts or declines. Accepting creates a connection and opens chat with the note as the first
  message. A declined sender has to wait 30 days to ask again; requests can be withdrawn; 25 per day max
- **Save** listings to a shortlist and **hide** ones that are not for you (nobody is told)
- **Full comparison** page: per-category bars and every answer side by side
- **Profiles** in a two-column layout: photo, gender, occupation and area on the left with a profile-strength checklist; basics, bio, interests, lifestyle answers, verification and settings on the right. People can hide their gender with a "Show my gender" switch (it is still used for "same gender only" matching), and "Prefer not to say" is never shown
- **Messages**: conversation list, chat and details side by side on wide screens (separate screens on phones); unread markers are kept per device in localStorage
- **Real-time chat** (Socket.IO) with typing indicator, grouped messages, a growing message box (Enter sends, Shift+Enter adds a line), conversation starters built from the pair's biggest differences, and safety tips for meeting up
- **Roommate agreement** for every connection: a draft set of house rules generated from both people's
  answers, which both can edit, agree to, and print or save as PDF (see below)
- **Profile photos** (up to 6) with a gallery on profile cards and photo avatars across the app
- **Verified badge** from a college or work email, plus a **"Verified only"** filter in Browse
- **Remove a connection** and **block**
- Responsive layout (bottom nav on mobile) and dark mode

---

## Photos and verification (trust features)

Strangers won't meet someone who has no face and no proof of who they are, so these two features
are about **trust**.

**Photos** (`server/src/routes/photos.js`, `client/src/components/PhotoManager.jsx`)
- The browser **resizes** each photo (max 1280px) and re-encodes it as JPEG. This also **strips EXIF
  metadata**, which on phone photos often contains the GPS location where the picture was taken.
- The server checks the file's **actual bytes** (JPEG, PNG and WebP signatures), not its name or the
  browser's claimed type. An HTML file renamed to `.png` is rejected.
- Stored files get **random names**, and they're served with `X-Content-Type-Options: nosniff`.
- Limits: 6 photos, 5 MB each. The first photo is the main one.

**Verification** (`server/src/verification.js`, `routes/verify.js`)
- The user enters a college or work email → the server emails a **6-digit code** → the user enters it
  → they get a badge: *Verified student · geu.ac.in* or *Verified work email · company.com*.
- Domains ending in `.ac.in`, `.edu`, `.edu.in`, `.ac.uk` and similar count as **student**. Personal
  providers (Gmail, Yahoo, Outlook…) are **refused**. Everything else counts as **work**.
- The code is stored only as an HMAC. It expires after 15 minutes, allows **5 attempts**, and can be
  resent after 60 seconds. One email can verify only **one account**.
- Others see the badge and the **domain**, never the email address.
- **Email delivery:** set `SMTP_URL` in `server/.env` to send real emails. Without it, the code is
  printed in the server console and shown in the app as "Development mode" (never in production).

**What the badge does *not* prove** (be honest about this in your evaluation):
- It proves the person can read mail at that domain, **not** that they currently study or work
  there. Alumni often keep their college email.
- Anyone can buy a domain, so a "work" badge from `myname-company.com` means little. That's why the
  domain is always shown.
- Stronger options for later: verifying with a college ID or a government ID through a KYC provider
  (adds cost and privacy obligations), or vouching by people who have already been roommates with them.

---

## Trust and safety

- **Policy pages:** `/terms`, `/privacy`, `/guidelines` and `/safety` (Safety Centre with India helplines
  112, 1930, cybercrime.gov.in and 181). Terms and Privacy are **templates written for a student project
  and not reviewed by a lawyer**. Fill in `client/src/site.js` (operator, support email, grievance officer)
  and get them reviewed before a public launch. The terms version lives in both `client/src/site.js` and
  `server/src/policy.js`; keep them in step.
- **Consent:** registering requires confirming 18+ and accepting the Terms and Privacy Policy (stored as
  `terms_version` and `terms_accepted_at`). When the version changes, existing members see a banner until
  they accept the new one (`POST /api/me/accept-terms`; it must name the current version, so an old open tab
  can't accept terms it never showed). A test checks that the client and server versions match.
- **Report and block:** from a chat, a profile or the chat's side panel. A report filed from a chat keeps a copy
  of the last 50 messages, so blocking doesn't destroy the evidence.
- **Moderation queue (CLI only):** run `npm run reports -w server` to list open reports. Add
  `-- --close <reportId>`, `-- --suspend <userId>` or `-- --unsuspend <userId>` to act on one. Suspended
  accounts can't log in and disappear from Browse, profiles, connections and the public preview. Nobody is
  notified automatically when a report arrives.
- **Privacy controls:**
  - **Personal photos only for connections:** photo files get new random names when this is switched on and when a
    connection ends.
  - **Gender:** can be hidden from your profile.
  - **Your own data:** download it as JSON, or delete your account (password + typing DELETE). Both are
    available during setup too.
  - **What other people see:** never how much each answer matters to you, or your dealbreakers. A full
    profile opens only for people who could see your listing in Browse, and for your connections.
- **Scam warnings:** a message from the other person that mentions deposits, UPI, OTPs, Aadhaar and similar
  shows a warning under it. It's a keyword check, so it can miss scams and sometimes flag harmless
  messages.
- **Rate limits (in memory, per process):**
  - failed logins: per IP, per IP + email, and per email;
  - sign-ups, messages, reports and connection requests (25 per day);
  - wrong passwords on account deletion.

  Behind a reverse proxy, set `TRUST_PROXY` (see `server/.env.example`) so limits use the real client IP.

---

## Security

What is in place, and why. Most of it is covered by the tests listed under [Testing](#testing).

- **Passwords:** bcrypt (cost 10), 8–128 characters. Login gives the same error for a wrong email or
  password, so it can't be used to find out who has an account.
- **Sessions:** a JWT signed with `JWT_SECRET`, valid for 7 days. The server refuses to start in production
  without its own secret. Suspended or deleted accounts are rejected on every request and on the socket.
- **Brute force:** the rate limits listed under Trust and safety.
- **Browser security headers** on every response (`server/src/security.js`):

  | Header | What it prevents |
  |---|---|
  | `Content-Security-Policy` | Scripts only from this site. The one inline script (the theme setter in `client/index.html`) is allowed by its SHA-256 hash, computed from the built `index.html` at start-up, so injected `<script>` tags don't run. No plugins (`object-src 'none'`), no foreign form targets. |
  | `frame-ancestors 'none'` + `X-Frame-Options: DENY` | Other sites framing Roomie to trick people into clicking (clickjacking). |
  | `Referrer-Policy: strict-origin-when-cross-origin` | Links to other sites revealing which listing or chat you were on. |
  | `Permissions-Policy` | Camera, microphone, location and payment APIs, which the app never needs. |
  | `X-Content-Type-Options: nosniff` | Browsers treating an uploaded file as a different type (e.g. HTML). |
  | `Strict-Transport-Security` (production only) | Downgrades to plain HTTP. Not sent on localhost. |

  Styles still allow `'unsafe-inline'`. It is a looser setting kept as a safety margin and hasn't been
  tested without it; removing it is a possible next step (injected CSS is much less dangerous than
  injected script). In development the page comes from Vite, so these headers apply to the API only; they
  cover the page itself when the server serves the built app (`npm run build` + `npm start`). The
  `X-Powered-By` header is switched off.
- **Uploads:** the image type is read from the file's first bytes, not its name or the browser's claim;
  size and count are capped; files get random names and are served with `nosniff`.
- **Input:** JSON bodies are limited to 100 kB; profile, listing, request and report fields are validated
  on the server; control characters are rejected or stripped where text reaches the moderator's terminal.
  The client never inserts raw HTML.
- **Dependencies:** `npm audit` reports 0 known vulnerabilities (checked 2 December 2026). `package.json`
  forces `ws` ≥ 8.23.1 through `overrides`, because `socket.io-client` pins an older `ws` affected by a
  denial-of-service advisory (GHSA-37g9-w4hg-h9qr). Run `npm audit` again before each release.

Not done yet (see Known limitations): the token lives in `localStorage` rather than an httpOnly cookie,
rate limits are per process, and there is no password reset or login-email verification.

---

## Testing

```bash
npm test                                            # server tests, then client tests
npm run test:server                                 # server only (Node's built-in test runner)
npm run test:client                                 # client only (Vitest)
node --test server/test/listings.test.js            # one server file
node --test --test-name-pattern="requests" server/test/listings.test.js   # matching test names
npm run test:watch -w client                        # client tests, re-run on every save
```

### Server

64 tests in `server/test/`. `matching` and `agreement` are pure unit tests. The other files start the
real Express app and Socket.IO on a random port with an in-memory database (`DB_PATH=:memory:`), and a
temporary upload folder where photos are involved, so they never touch your data and need no running
server.

| File | Covers |
|---|---|
| `matching.test.js` | Compatibility engine: scoring, importance, dealbreakers, hard filters, whose weights apply |
| `agreement.test.js` | Agreement generator: stricter preference wins, quiet hours, pets, clause status |
| `api.test.js` | Register → setup → browse → request → accept → chat; agreement versions; profile validation; hidden gender |
| `listings.test.js` | Listings (rent rule, pause), requests (accept/decline/withdraw, 30-day wait, refusals, suspensions, 25-per-day limit), save/hide |
| `safety.test.js` | Terms consent and re-acceptance, reports, photo privacy, data export, account deletion, rate limits |
| `safety2.test.js` | Profile visibility, report evidence, suspension, login limits, photo link rotation, socket events |
| `trust.test.js` | Upload type checks, photo management, college/work email verification |
| `public.test.js` | The logged-out preview shows limited fields and hides small cities |
| `security.test.js` | Security headers on API, upload and missing-file responses; the CSP script hash |

### Client

55 tests in `client/test/`, with **Vitest** and **Testing Library** in a simulated browser (jsdom). They
render the real pages inside the app's real `AuthProvider`, `SocketProvider` and router, and replace only
the edges:

- **The API:** `fetch` is swapped for a small fake server (`mockApi` in `test/helpers.jsx`). Its responses
  start from fixtures in `test/fixtures/`, saved from the real API with the seeded demo data, so they
  have the real shapes. Every request the page makes is recorded, so tests check what was sent (method,
  path, body, auth header). A request with no matching route **fails the test**, even if the page
  catches the error and carries on.
- **The socket:** `socket.io-client` is replaced by a fake (`test/fakeSocket.js`). Tests push server
  events into it (`serverEmits('message:new', …)`) and read what the page emitted.

| File | Covers |
|---|---|
| `requests.test.jsx` | Requests page: list, accept (API call, badge refresh, opens the chat), decline (asks first), errors, withdraw, live new requests, empty state. Listing page: send a request with a note, length limit, refusal keeps the note, withdraw, connected state |
| `browse.test.jsx` | Browse: cards (price, person, fit, relationship), tabs and filters sent to the API and kept in the URL, clearing filters keeps the tab, save/unsave (instant, then confirmed; a failure explains itself), Saved tab, empty states, your paused listing |
| `onboarding.test.jsx` | First-time setup: basics checked in order (age, gender, city, budget range, housing), locked later steps, lifestyle questions (what's still unanswered, importance, dealbreaker), 10-interest limit, the full profile sent once with numbers and all answers, save errors. Editing: every step open, Save from any step, jumping to the step with a problem, Cancel |
| `agreement.test.jsx` | Agreement: rules grouped by topic and numbered in reading order, "Before you agree" list, "Why this rule", agreeing with the version you read, editing (discard or save as a new version), empty rules blocked, adding and removing rules, the other person saving first, live updates (theirs loaded, yours never overwritten, other chats ignored), rebuild asks first |
| `chat.test.jsx` | Messages: yours vs theirs, Enter sends / Shift+Enter new line, blank messages, failed send keeps the text, live messages (once, right chat only), typing in both directions (throttled), scam warning only under their messages, remove connection (asks first), the other person ending it, a missing chat |

**Do the tests catch real bugs?** They were checked by breaking the code on purpose, 35 different ways
(for example: Shift+Enter sending, duplicate live messages shown twice, declining without asking, a
request sent without its note, a 17-year-old allowed through setup, an agreement saved without its version,
live updates overwriting unsaved edits). Every one now makes at least one test fail. Two were missed at
first (clearing filters resetting the tab; agreement updates for another chat), and tests were added for
them. Writing the Browse tests also found a real bug: when saving a listing failed, the error message was
cleared straight away by the reload, so the bookmark flipped back with no explanation. It is fixed.

To refresh the fixtures after an API change: reseed, start the dev server, log in as the demo account,
and save the new responses over the files in `client/test/fixtures/` (they contain only seeded test data).

**Not covered yet:** Profile, My listing, the listing page beyond its request panel, the landing page,
photo upload, and the first-visit tour (it positions itself from real page layout, which jsdom doesn't
have). Also missing: a real-browser test of the whole request → accept → chat path against a running
server.

---

## Code quality: lint and CI

- **ESLint 10** (`eslint.config.mjs`, flat config): the recommended rules plus `eqeqeq`, `prefer-const`
  and `no-var`; Node globals for the server and scripts, browser globals and the React Hooks rules
  (`rules-of-hooks`, `exhaustive-deps`) for the client. `npm run lint` must report nothing.
  Rule exceptions are written inline with a reason (e.g. the control-character patterns in `policy.js`).
  `eslint-plugin-react` isn't used because it doesn't support ESLint 10 yet; ESLint 10 tracks JSX usage
  itself, so components used only in JSX aren't reported as unused.
- **GitHub Actions** (`.github/workflows/ci.yml`) runs on every push to `main` and on pull requests, with
  Node 24: `npm ci` → lint → server and client tests → build → server tests again with the built client
  (the server then serves the app and its CSP includes the script hash, so both setups are tested). A failing step marks the
  commit with a red cross on GitHub.
- There is no formatter (Prettier) yet; keep the existing style (2 spaces, single quotes, semicolons).

---

## How matching works (`server/src/matching.js`)

All questions are **ordinal**: options run from one extreme to the other, so the distance between two
answers means something. Questions describe *behaviour* ("your dishes have been in the sink since
lunch, you…") instead of asking for self-ratings ("how clean are you, 1–5"), because people rate
themselves too generously.

For viewer **A** and candidate **B**:

1. **Hard filters**: same city, overlapping budget ranges, gender preference respected **both ways**.
2. **Dealbreakers**: if either person marked a question as a dealbreaker and the answers are more than
   one step apart, the pair is hidden.
3. **Directional fit**: `fit(A→B) = Σ w_A·sim / Σ w_A`, where `sim = 1 − |a−b| / (options−1)` and the
   importance weights are `[0, 1, 3, 8]`. It measures how well B matches what *A* cares about.
4. **Lifestyle score** = `√(fit(A→B) · fit(B→A))`. The **geometric mean** is deliberate: a pairing that
   is perfect for A and terrible for B scores 0%, not 50%. (Tested in `matching.test.js`.)
5. **Final score** = `0.85 · lifestyle + 0.15 · interests`, where interests = shared interests ÷ 3, capped at 1.

### Assumptions you should test, not trust
The weights (`[0,1,3,8]`, 85/15, dealbreaker tolerance of 1 step) are **educated guesses**. Nobody has
yet checked that a high score predicts a good living arrangement. To validate:

- **Small study:** get 15–20 *existing* roommate pairs to fill in the questionnaire separately. Compare
  their scores with their own rating of how well living together works (1–5). If the correlation is
  weak, the questions or weights are wrong.
- **In-product metrics:** request → accepted rate, connection → first reply rate, connection → "we moved in" rate, and whether people are
  **still living together after 3 months**. That last one is the real outcome; it needs a follow-up
  prompt in the app.
- **Baselines** to compare against: random ordering, and ranking by budget only. If the compatibility
  ranking doesn't beat these on request-accepted rate, it isn't adding value.

---

## Roommate agreement (`server/src/agreement.js`)

Matching gets two people talking. The agreement is meant to stop the most common reason roommate
arrangements fail later: expectations that were never said out loud. Open it from any chat.

**How the draft is generated.** Each rule comes from one or more questions, and differences are
settled by a written rule of thumb that the user can see under "Why this rule?":

| Rule of thumb | Used for | Reason |
|---|---|---|
| **Stricter preference wins** | smoking, overnight guests, vegetarian kitchen, pets, alcohol, noise, chore structure, expense tracking | Affects health, consent or comfort at home; loosening a rule later is easier than tightening it |
| **Middle ground** | dishes, tidiness, how often day guests come | Matters of degree |
| **Earlier bedtime → later wake-up** | quiet hours | So both people can sleep |

Each rule is tagged *Same answers*, *Small difference* (one step apart) or *Big difference: talk it
through* (two or more steps). Four standard rules are always included: rent and deposit (with blanks
to fill in), privacy, raising problems, and moving out.

**Consistency rules.**
- Any edit increments the agreement's `version` and **clears both agreements**, so the two people
  always agree to the exact same text.
- Every write sends the version it was based on. If the other person changed the agreement in the
  meantime, the server returns **409** with the latest version instead of overwriting it.
- Only the title and text can be edited. The generated metadata (status, basis, rationale) stays on the server.
- The other person sees edits and agreements live (Socket.IO `agreement:updated`).

**Open questions for you to think about:** Is "stricter wins" fair in every case? It gives the
stricter person an effective veto. Would people use this more if it were offered *before* matching,
as a preview ("here's what living with this person would look like")? How would you measure whether
pairs who sign an agreement stay together longer than pairs who don't?

---

## "Try it now" (no sign-up)

Logged-out visitors can try the app on the landing page: they answer 4 habits (bedtime, dishes, guests,
smoking) and see **real listings** in a city sorted by a quick fit from those 4 answers (same similarity
formula as the full engine, without the importance weights). "Send request" opens sign-up.

Data comes from `GET /api/public/preview` (`server/src/routes/public.js`), which needs no login and is
deliberately limited:

- **Shown:** first name, age, occupation, area, budget, housing, verified *type* (student/work),
  up to 4 interests, and lifestyle answers used for tags.
- **Never shown:** photos, bio, surname, email, verified email/domain, internal user ids, importance
  settings or dealbreakers.
- Cities with fewer than 3 people aren't listed, so small groups can't be singled out.

`server/test/public.test.js` checks these rules. **Before launching for real**, add a profile setting
so people can opt out of appearing in the public preview, and mention it in your privacy policy.

---

## Deploying (Render demo)

`render.yaml` describes one Render web service: Express serves the API, Socket.IO and the built React
app from the same address. It is set up for a **demo**, not for real users.

**Steps (one-time):**
1. Create a Render account at render.com and connect your GitHub account.
2. **New → Blueprint**, choose this repository. Render reads `render.yaml` and creates the `roomie`
   service (free plan, Singapore region, Node 24). Confirm.
3. Wait for the first deploy (build: `npm ci --include=dev && npm run build`; start:
   `npm run start:demo`). The address looks like `https://roomie-xxxx.onrender.com`.
4. **Check `TRUST_PROXY` once.** Render doesn't document how many proxies sit in front of a service.
   Open `https://<your-address>/api/debug/ip`, find your own public IP in `ifTrustProxyWere`, and set
   the `TRUST_PROXY` environment variable to that number in the Render dashboard. Then **delete
   `DEBUG_CLIENT_IP`** so the check is switched off. Until this is right, rate limits may treat every
   visitor as one person (too low) or let people fake their IP (too high).
5. Open the site, **Log in → Fill in the demo account**.

**What the settings do:**

| Setting | Why |
|---|---|
| `NODE_ENV=production` | Production mode: HTTPS-only header, no development shortcuts. The build installs dev dependencies explicitly because production mode would otherwise skip Vite. |
| `JWT_SECRET` (generated) | Signs login tokens; Render generates a random value. The server won't start without it. |
| `TRUST_PROXY`, `DEBUG_CLIENT_IP` | See step 4. |
| `VITE_DEMO_LOGIN=1` | Shows "Fill in the demo account" on the log-in form. Read at **build** time; remove it and redeploy for real users. |
| `npm run start:demo` | Adds the demo data **only if the database has no users**, then starts the server. It never touches a database that already has data. |

**Limits of the free demo (be clear about these when sharing the link):**
- **Data resets.** The free plan has no persistent disk, so accounts, chats and uploaded photos are lost
  on every restart, redeploy or sleep, and the demo data comes back.
- **Shared demo accounts.** The demo account and all 23 seeded people share a published password, so
  anyone with the link can log in as them and see or send their messages. Fine for showing the project;
  not for real people's data.
- **Sleeps when idle.** After about 15 minutes without visitors the service sleeps; the next visit takes
  up to about a minute.
- **No emails.** Without `SMTP_URL`, college/work email verification codes only appear in Render's logs.
- The contact details in `client/src/site.js` (operator, support email, grievance officer) are still
  empty, and the policy pages say so.

**For real users:** a paid persistent disk with `DB_PATH` and `UPLOAD_DIR` pointing at it (or a hosted
database and object storage), `SMTP_URL` for email, the `site.js` details filled in, `VITE_DEMO_LOGIN`
removed, and the plain `npm start` command.

---

## Landing page screenshots

The front page shows real screenshots of the website in browser-window frames (desktop captures,
`client/public/screens/*-desktop-light.webp` / `*-desktop-dark.webp`), plus one phone capture in the hero
(`*-light.webp` / `*-dark.webp`). Light captures use the default Home theme; dark captures use Evening and are shown in the Evening, Midnight and Neon themes. They are taken
automatically as the demo user. After changing the UI, regenerate them with the dev server running:

```bash
npm install --no-save puppeteer-core
node scripts/capture-screens.mjs .
```

The script reseeds the demo data before each theme and again at the end, so local test data is reset.

---

## Project structure

```
server/
  src/
    questions.js     the questionnaire (edit questions here; keep options ordered)
    matching.js      compatibility engine (pure functions, unit-tested)
    agreement.js     roommate agreement generator (pure functions, unit-tested)
    verification.js  email-domain classification + code hashing
    mailer.js        SMTP via nodemailer, or console output in development
    routes/          auth, me (profile, export, delete), listings (browse, listing page, my listing,
                     room photos, save/hide), requests (send/accept/decline/withdraw), discover (user
                     profile + comparison), social (connections a.k.a. matches, chat, blocks), agreement,
                     photos, verify, reports, public (landing preview)
    listings.js      listing shape, default listing on setup, relationship between two people
    socket.js        Socket.IO auth + per-user rooms + typing relay
    security.js      browser security headers (CSP with the inline-script hash)
    rateLimit.js     in-memory rate limiters
    db.js            SQLite schema
    seed.js          demo data (5 lifestyle archetypes with random variation)
  test/              node:test unit + integration tests (see Testing)
.github/workflows/   CI: lint, tests, build
eslint.config.mjs    lint rules
client/
  src/
    pages/           Landing, Welcome, Onboarding, Browse, ListingPage, MyListing, Requests, Matches (Messages
                     inbox), Chat, Agreement, Profile, UserProfile, legal/*
    components/      ListingCard, Breakdown, ScoreRing, Layout, Avatar, ReportDialog, PromptEditor, …
    context/         AuthContext (user + questionnaire metadata), SocketContext
  test/              Vitest + Testing Library: browse, setup, requests, chat, agreement; fake API and socket
```

**Design decisions:**
- Messages are **sent over REST** (validated and stored in one place) and **delivered over sockets**,
  which keeps the socket layer thin.
- Other users never see your email, the importance you gave each answer, or your dealbreakers. They
  only see your answers in the comparison.
- Connections reuse the `matches` table internally (chat, agreements and reports hang off it); people only
  ever see "connections". Removing a connection hides that person's listing from you so it doesn't come back.

---

## Known limitations and next steps

**Security notes (fix before real users):**
- The JWT is stored in `localStorage`, which an XSS bug could read. Switch to an httpOnly, SameSite cookie.
- Rate limits are kept in memory (they reset on restart and aren't shared across instances). There is
  no password reset, and the login email itself isn't verified; only the optional college/work badge is.
- Moderation is a CLI with no admin screen, and uploaded photos aren't reviewed automatically.
- Photo URLs are unguessable but not private: anyone who has a current link can open it until the file
  is renamed (see Trust and safety).
- Photos are stored on the server's disk. On most hosting platforms the disk is wiped on redeploy,
  so production needs object storage (S3, Cloudinary, Supabase Storage).

**Scaling:** Browse scores every active listing's owner in the database on each request (O(N)). That's fine for a few
thousand users. Beyond that, pre-filter in SQL by city and budget, cache scores, or precompute
candidate lists.

**Product ideas worth building next:**
1. **Agreement check-ins.** A monthly prompt asking "Is the agreement still working?", with an option
   to reopen specific rules. This also produces outcome data for validating the matching.
2. **Reviews from past roommates**, a stronger trust signal than an email domain.
3. **More client tests**: Profile and My listing, plus one real-browser test (e.g. Playwright) of the
   full request → accept → chat path in CI.

**Business model (still open):** freemium (e.g. featured listings), verified badges, paid listings
for PG/flat owners, or partnerships with colleges for student housing. Decide this based on who gets
the most value. Usually that's whoever has a room to fill.
