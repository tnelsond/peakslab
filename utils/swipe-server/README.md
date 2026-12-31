# Swipe's comments server

PeakSlab Swipe (`/swipe/`) works without this: then a reader's comments and likes stay on their own device.
With it, everyone using the app sees the same comments and like counts.

It's a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a D1 (SQLite) database and an
[R2](https://developers.cloudflare.com/r2/) bucket for the recordings. The free plans are plenty. It keeps:

- comments: the passage (book, chapter, verses), a name (whatever the reader typed), the text, when; a spoken
  comment also its recording and the translation it was made in
- likes: of a passage, of a comment, of a commentary's paragraph, one per device
- recordings: a verse read aloud, in a translation (one per device a verse: recording it again replaces it).
  Listen plays them in place of the phone's speech.
- corrections: a verse's text as someone thinks it should be, in a translation (one per device a verse)
- views: how many times each chapter has been looked at (once a day a person), and by which of your friends
- friends (both ways: added by friend code, or asked, from the suggestions or by email, and accepted), how far each
  signed-in person has read, and when they last had the app open (who's online)

A recording is two files: what's played, its tnefar (made in the app from the take: 700 bps, about 90 bytes a second,
1 KB a verse), and its master, the take as recorded, Opus at 16 kbps, mono (where there's no Opus, AAC at 32 kbps): 2 KB
a second, kept on the server for a better codec later, never sent to anyone. A whole Bible read once: about 30 MB
played, 600 MB kept. R2's free plan keeps 10 GB, with nothing to pay for downloads. They're filed under their
translation, book, chapter and verse: `km-ulb/gen/1/1/verse-1765800000000-a1b2c3d4.tnefar` and `....ogg` (an older
recording: only Opus, at 24 kbps). A database made before the masters needs their column, once:
`npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE recordings ADD COLUMN master TEXT; ALTER TABLE comments ADD COLUMN master TEXT"`

People sign in with Google to comment, record and correct (liking needs no account). Signed in, you're your Google
account on every device: your Google name is on what you post, and your likes, recordings and corrections are yours
wherever you sign in. Google's ID token is checked once against Google's keys (`/v1/login`); the server then gives
its own token, signed with `SESSION_KEY`, good for 180 days. Emails are kept (in `users`) for moderation and so
friends who know yours can ask to add you; they're never sent to anyone.
Or with a name and password (Google's page stays blank in some phones' home-screen apps): in `logins`, the password never
sent nor kept, only a signed hash of what the app makes of it. At most 20 tries a name an hour. Change `SESSION_KEY` and
these stop working too. A forgotten one is reset with a code by email, if they gave one (below), else by you: see Moderation.
Without `GOOGLE_CLIENT_ID` there's no signing in: anyone can post, under whatever name they type, each copy of the
app known by a random device id. Either way a person (or an address) can only post so much in an hour.

A server from before friend requests, syncing, translations made together, visiting palaces, changing comments, flagging or proofreading verses, voting on an original (December 2026) needs their tables, before the new `worker.js` is deployed. `schema.sql`
only adds what's missing: `npx wrangler d1 execute peakslab-swipe --remote --file schema.sql`, then `npx wrangler deploy`

One that has flags (`needs`) but not the words marked in them needs their column, once, before the new `worker.js`:
`npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE needs ADD COLUMN marks TEXT NOT NULL DEFAULT ''"`
And one from before replies, theirs:
`npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE comments ADD COLUMN re TEXT NOT NULL DEFAULT ''; ALTER TABLE comments ADD COLUMN topic TEXT NOT NULL DEFAULT ''; ALTER TABLE needs ADD COLUMN id TEXT NOT NULL DEFAULT ''; UPDATE needs SET id = lower(hex(randomblob(6)))"`
And one from before translations made together had references and who can edit them, or could start from another's text, theirs (then `schema.sql`, as above, for who's invited):
`npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE collabs ADD COLUMN refs TEXT NOT NULL DEFAULT ''; ALTER TABLE collabs ADD COLUMN who TEXT NOT NULL DEFAULT 'anyone'; ALTER TABLE collabs ADD COLUMN full INTEGER NOT NULL DEFAULT 0"`

If it was made before translations had an abbreviation, an English name and a description:
`npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE collabs ADD COLUMN abbr TEXT NOT NULL DEFAULT ''; ALTER TABLE collabs ADD COLUMN en TEXT NOT NULL DEFAULT ''; ALTER TABLE collabs ADD COLUMN about TEXT NOT NULL DEFAULT ''"`

## Set it up

```sh
cd utils/swipe-server
npx wrangler login
npx wrangler d1 create peakslab-swipe        # paste the database_id it prints into wrangler.toml
npx wrangler d1 execute peakslab-swipe --remote --file schema.sql
npx wrangler r2 bucket create peakslab-swipe-audio   # (R2 asks for a card once, in the dashboard, even on the free plan)
openssl rand -base64 32 | npx wrangler secret put SESSION_KEY
npx wrangler deploy                          # prints the address, https://peakslab-swipe.<you>.workers.dev
```

Then put that address in `COMMENTS_SERVER` (now `https://peakslab-swipe.peakslab.workers.dev`) at the top of `swipe/swipe-src.js` (then `make swipe/swipe.js`) (and `make filelist`, so the
service worker updates it). A reader can also set one in Settings → Comments server.

Sign in with Google: in the [Google Cloud console](https://console.cloud.google.com/apis/credentials), Create
credentials → OAuth client ID → Web application, with Authorized JavaScript origins `https://peakslab.org`,
`http://localhost` and `http://localhost:8000` (no redirect URIs). The consent screen needs only the app's name and
your email; publish it (In production) so anyone can sign in. Put the client id in `GOOGLE_CLIENT_ID` in
`wrangler.toml` and deploy again. (To test without it: `.dev.vars` with `SESSION_KEY=…`, and `npx wrangler dev`.)

`ORIGINS` in `worker.js` lists the pages allowed to use it: `https://peakslab.org` and the local server.

## The API

- `GET /v1/chapter?b=gen&c=1&d=DEVICE`: the chapter's comments `[{id, v1, v2, name, text, ts, likes, mine}]` and
  likes `[{v1, v2, n, mine}]` and the commentaries' paragraphs' likes `{id: {n, mine}}`
- `GET /v1/books`: likes by book `{gen: 120, …}` (books liked more come up more)
- `GET /v1/config`: `{google: the client id, or null, names, reset}`
- `POST /v1/login {credential}` (Google's ID token) → `{token, user: {id, name, picture}}`; then `Authorization: Bearer TOKEN`
  on every request (`d`, the device, still goes along: it's who you are when not signed in)
- `POST /v1/signup {name, pw}`, `POST /v1/login {name, pw}` → the same, without Google; `POST /v1/password {name, pw}` (signed in):
  a name and password for the account you're in. `pw`: 32 bytes (base64url) the app makes of the password (PBKDF2, 600,000 rounds)
- `GET /v1/audio/KEY`: a recording
- `GET /v1/recordings?tr=km-ulb`, `GET /v1/edits?tr=km-ulb`: all of a translation's (`[{b, c, v1, v2, name, audio, dur, ts}]`,
  `[{b, c, v, text, name, ts}]`), to take them out
- `POST /v1/comment {b, c, v1, v2, name, text, d}`; spoken, a multipart form with `tr`, `dur` (seconds) and `audio` (the file) too
- `POST /v1/recording` (multipart) `{b, c, v1, v2, tr, name, dur, d, audio}`
- `POST /v1/edit {b, c, v, tr, text, name, d}` (empty `text`: taken back)
- `POST /v1/need {b, c, v, tr, why, name, d}`: a verse flagged, that it needs correcting (`off: true`: taken back);
  `POST /v1/check {b, c, v, tr, d}`: proofread, and good as it is (`GET /v1/chapter`'s `checks: [{tr, v, n}]`: how many said so);
  `GET /v1/done?what=edits&tr=km-ulb` (or `tag`, `comment`): which verses anyone's done, for progress made together;
  `GET /v1/needs?tr=km-ulb`: a translation's, not corrected since (`[{tr, b, c, v, why, name, ts, mine}]`)
- `POST /v1/views {views: [[b, c], ...], d}`: chapters looked at; `GET /v1/chapter` has how many times: `seen`
- Friends (signed in): `POST /v1/progress {progress}`, `POST /v1/follow {code, off}`, `GET /v1/friends` → `{me, friends: [{code, name, picture, progress, ts}]}`. Adding a code makes friends both ways; removing, too.
  Each person gets a friend code the first time their progress is sent.
- Translating together: `GET /v1/collabs`, `POST /v1/collab {title, lang, base, full, refs, who, people}` → `{id}` (with its `id`: yours, changed; `refs`: the translations to go by; `who` can edit it: `anyone`, `friends` or `invite`, with `people`'s friend codes; `full`: it starts as `base`'s own text). Only these open translations can be edited. A collaborative translation's verses are corrections (`POST /v1/edit` with `tr` its id), the most approved one shown.
- The palace's shop (signed in): `GET /v1/deeds` → `[[kind, tr, b, c, "1-3"]]`: the verses you've commented on, recorded, corrected or flagged (what they earned is
  counted by the app). `POST /v1/gift {code, n}`: n of your dollars to a friend (1 to 1000 at once, 5000 a day); pretend money, taken off yours by the app
- Syncing (signed in): `GET /v1/state` → `{data, ts}`, `POST /v1/state {data, base, progress}` → `{ts}` (or 409 if another device saved since `base`: the app merges again). What you've read, kept for your other devices.
- Friend requests (signed in): `/v1/friends` also has `requests: [{ref, name, picture, mutual}]` (who's asked you) and
  `suggested: [{ref, name, picture, mutual, asked}]` (friends' friends, then people who've posted lately).
  `POST /v1/ask {to: ref}` or `{email}` asks; `POST /v1/answer {from: ref, ok}` accepts or not. Asking by email answers the
  same whether anyone has that email or not. `POST /v1/here` (each minute the app's open) → `{online, requests}`
- `POST /v1/delete {comment or recording: id, d}` (yours), `POST /v1/flag {comment or recording: id, reason, d}` (another's)
- `POST /v1/like {b, c, v1, v2, d}` (a passage), `{comment, d}` or `{note, b, c, d}` (a commentary's paragraph,
  `en-jfb:gen.1.1:0`): on, or off again

Books are the `.peak` files' three-letter codes (`gen` … `rev`).

## Taking them out

```sh
curl -s https://peakslab-swipe.<you>.workers.dev/v1/edits?tr=km-ulb > km-ulb-edits.json
npx wrangler r2 object get peakslab-swipe-audio/km-ulb/gen/1/1/verse-....webm --remote --file 1.webm
```

What's posted is CC0, except what's made from a CC BY-SA 4.0 Bible (km-ulb, for one): its corrections, recordings and
the translations begun from it are CC BY-SA 4.0. Publish those with that license, the Bible's credit (its
description in files.json) and a note of what's changed.

## Emails to reset a password

Sent with [Resend](https://resend.com) (free: 100 a day). Add your domain there, put the DNS records it shows at your
domain's registrar, wait until it says Verified, make an API key that can only send, then:

```sh
npx wrangler secret put RESEND_KEY
```

They're from `MAIL_FROM` (`wrangler.toml`), which must be at that domain. Until the key's there the app doesn't offer it.
`POST /v1/forgot {who}` (a name or email) sends an 8-digit code, good for 30 minutes; `POST /v1/reset {name, code, pw}` uses it.
Not sent? `npx wrangler tail` says why. Resetting doesn't sign out devices already signed in.

## Moderation

People can delete their own comments and recordings, and report anyone else's. Reported by 3 people (`FLAGS` in
`worker.js`), a comment or recording is hidden until you look at it: what's been reported, and putting one back:

```sh
npx wrangler d1 execute peakslab-swipe --remote --command "SELECT kind, item, COUNT(*) AS n, GROUP_CONCAT(reason, ' | ') FROM flags GROUP BY kind, item ORDER BY n DESC"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE comments SET hidden = 0 WHERE id = 123; DELETE FROM flags WHERE kind = 'comment' AND item = 123"
```

Or by hand:

```sh
npx wrangler d1 execute peakslab-swipe --remote --command "SELECT id, b, c, v1, name, text FROM comments ORDER BY ts DESC LIMIT 50"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE comments SET hidden = 1 WHERE id = 123"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE recordings SET hidden = 1 WHERE id = 45"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE edits SET hidden = 1 WHERE id = 67"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE needs SET hidden = 1 WHERE tr = 'km-ulb' AND b = 'gen' AND c = 1 AND v = 1"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE users SET banned = 1 WHERE email = 'spammer@example.com'"
```

Someone's forgotten their password (be sure it's them): clear it, and have them sign in at once with the name and a new
password (the first one given is it):

```sh
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE logins SET pw = '' WHERE name = 'their name in small letters'"
```
