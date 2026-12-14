# Swipe's comments server

PeakSlab Swipe (`/swipe/`) works without this: then a reader's comments and likes stay on their own device.
With it, everyone using the app sees the same comments and like counts.

It's a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a D1 (SQLite) database. The free
plan is plenty. It keeps:

- comments: the passage (book, chapter, verses), a name (whatever the reader typed), the text, when
- likes: of a passage, of a comment, of a commentary's paragraph, one per device

There are no accounts. Each copy of the app makes a random device id, which keeps one like per device and limits
how many comments a device (or an address) can post in an hour. Someone determined can get around that: if spam
shows up, hide a comment with `UPDATE comments SET hidden = 1 WHERE id = …`.

## Set it up

```sh
cd utils/swipe-server
npx wrangler login
npx wrangler d1 create peakslab-swipe        # paste the database_id it prints into wrangler.toml
npx wrangler d1 execute peakslab-swipe --remote --file schema.sql
npx wrangler deploy                          # prints the address, https://peakslab-swipe.<you>.workers.dev
```

Then put that address in `COMMENTS_SERVER` at the top of `swipe/swipe.js` (and `make filelist`, so the
service worker updates it). A reader can also set one in Settings → Comments server.

`ORIGINS` in `worker.js` lists the pages allowed to use it: `https://peakslab.org` and the local server.

## The API

- `GET /v1/chapter?b=gen&c=1&d=DEVICE`: the chapter's comments `[{id, v1, v2, name, text, ts, likes, mine}]` and
  likes `[{v1, v2, n, mine}]` and the commentaries' paragraphs' likes `{id: {n, mine}}`
- `GET /v1/books`: likes by book `{gen: 120, …}` (books liked more come up more)
- `POST /v1/comment {b, c, v1, v2, name, text, d}`
- `POST /v1/like {b, c, v1, v2, d}` (a passage), `{comment, d}` or `{note, b, c, d}` (a commentary's paragraph,
  `en-jfb:gen.1.1:0`): on, or off again

Books are the `.peak` files' three-letter codes (`gen` … `rev`).

## Moderation

```sh
npx wrangler d1 execute peakslab-swipe --remote --command "SELECT id, b, c, v1, name, text FROM comments ORDER BY ts DESC LIMIT 50"
npx wrangler d1 execute peakslab-swipe --remote --command "UPDATE comments SET hidden = 1 WHERE id = 123"
```
