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

The recordings are Opus at 16 kbps, mono (Safari: AAC, as small as it makes it): about 2 KB a second, 20 KB a
verse, 600 MB for a whole Bible read once. R2's free plan keeps 10 GB, with nothing to pay for downloads. They're
filed under their translation, book, chapter and verse: `km-ulb/gen/1/1/verse-1765800000000-a1b2c3d4.webm`.

There are no accounts. Each copy of the app makes a random device id, which keeps one like per device and limits
how many comments a device (or an address) can post in an hour. Someone determined can get around that: if spam
shows up, hide a comment with `UPDATE comments SET hidden = 1 WHERE id = …`.

## Set it up

```sh
cd utils/swipe-server
npx wrangler login
npx wrangler d1 create peakslab-swipe        # paste the database_id it prints into wrangler.toml
npx wrangler d1 execute peakslab-swipe --remote --file schema.sql
npx wrangler r2 bucket create peakslab-swipe-audio   # (R2 asks for a card once, in the dashboard, even on the free plan)
npx wrangler deploy                          # prints the address, https://peakslab-swipe.<you>.workers.dev
```

Then put that address in `COMMENTS_SERVER` at the top of `swipe/swipe.js` (and `make filelist`, so the
service worker updates it). A reader can also set one in Settings → Comments server.

`ORIGINS` in `worker.js` lists the pages allowed to use it: `https://peakslab.org` and the local server.

## The API

- `GET /v1/chapter?b=gen&c=1&d=DEVICE`: the chapter's comments `[{id, v1, v2, name, text, ts, likes, mine}]` and
  likes `[{v1, v2, n, mine}]` and the commentaries' paragraphs' likes `{id: {n, mine}}`
- `GET /v1/books`: likes by book `{gen: 120, …}` (books liked more come up more)
- `GET /v1/audio/KEY`: a recording
- `GET /v1/recordings?tr=km-ulb`, `GET /v1/edits?tr=km-ulb`: all of a translation's (`[{b, c, v1, v2, name, audio, dur, ts}]`,
  `[{b, c, v, text, name, ts}]`), to take them out
- `POST /v1/comment {b, c, v1, v2, name, text, d}`; spoken, a multipart form with `tr`, `dur` (seconds) and `audio` (the file) too
- `POST /v1/recording` (multipart) `{b, c, v1, v2, tr, name, dur, d, audio}`
- `POST /v1/edit {b, c, v, tr, text, name, d}` (empty `text`: taken back)
- `POST /v1/like {b, c, v1, v2, d}` (a passage), `{comment, d}` or `{note, b, c, d}` (a commentary's paragraph,
  `en-jfb:gen.1.1:0`): on, or off again

Books are the `.peak` files' three-letter codes (`gen` … `rev`).

## Taking them out

```sh
curl -s https://peakslab-swipe.<you>.workers.dev/v1/edits?tr=km-ulb > km-ulb-edits.json
npx wrangler r2 object get peakslab-swipe-audio/km-ulb/gen/1/1/verse-....webm --remote --file 1.webm
```

## Moderation

```sh
npx wrangler d1 execute peakslab-swipe --remote --command "SELECT id, b, c, v1, name, text FROM comments ORDER BY ts DESC LIMIT 50"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE comments SET hidden = 1 WHERE id = 123"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE recordings SET hidden = 1 WHERE id = 45"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE edits SET hidden = 1 WHERE id = 67"
```
