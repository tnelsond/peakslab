-- PeakSlab Swipe's comments, likes, recordings and corrections (Cloudflare D1, which is SQLite; the recordings'
-- audio is in R2, under its translation: km-ulb/gen/1/1/verse-....webm)
CREATE TABLE IF NOT EXISTS comments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	b TEXT NOT NULL, c INTEGER NOT NULL, v1 INTEGER NOT NULL, v2 INTEGER NOT NULL, -- the passage: book (gen ...), chapter, verses
	name TEXT NOT NULL, text TEXT NOT NULL,
	tr TEXT, audio TEXT, master TEXT, dur INTEGER, -- the translation it's about; a spoken comment: its recording (R2's keys: audio, its
	-- tnefar, what's played; master, the Opus it came from), seconds
	device TEXT NOT NULL, -- who: "g:" and their Google id, signed in; else the app's random id for this phone or browser
	ip TEXT, ts INTEGER NOT NULL,
	re TEXT NOT NULL DEFAULT '', -- a reply: to a comment ('c' and its id) or a verse's flag ('n' and its id); '': none
	topic TEXT NOT NULL DEFAULT '', -- 'tr': on the translation itself, for its translators
	hidden INTEGER NOT NULL DEFAULT 0 -- 1: taken down (UPDATE comments SET hidden = 1 WHERE id = ...)
);
CREATE INDEX IF NOT EXISTS comments_chapter ON comments (b, c);
CREATE INDEX IF NOT EXISTS comments_device ON comments (device, ts);
CREATE TABLE IF NOT EXISTS passage_likes (
	b TEXT NOT NULL, c INTEGER NOT NULL, v1 INTEGER NOT NULL, v2 INTEGER NOT NULL, device TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (b, c, v1, v2, device)
);
CREATE TABLE IF NOT EXISTS comment_likes (
	comment INTEGER NOT NULL, device TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (comment, device)
);
CREATE TABLE IF NOT EXISTS comment_edits ( -- a comment changed by who wrote it: when, and what it said before (never sent out: for moderation)
	comment INTEGER NOT NULL, was TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS comment_edits_comment ON comment_edits (comment);
CREATE TABLE IF NOT EXISTS note_likes ( -- a commentary's paragraph, liked: "en-jfb:gen.1.1:0" (its file, the passage, which paragraph)
	b TEXT NOT NULL, c INTEGER NOT NULL, note TEXT NOT NULL, device TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (note, device)
);
CREATE INDEX IF NOT EXISTS note_likes_chapter ON note_likes (b, c);
CREATE TABLE IF NOT EXISTS recordings ( -- a verse read aloud, in a translation: one per device
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v1 INTEGER NOT NULL, v2 INTEGER NOT NULL,
	name TEXT NOT NULL, audio TEXT NOT NULL, master TEXT, dur INTEGER NOT NULL, -- audio: R2's key (its tnefar, played; older ones Opus);
	-- master: the Opus it was made from (kept); dur: seconds
	device TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS recordings_chapter ON recordings (b, c);
CREATE INDEX IF NOT EXISTS recordings_tr ON recordings (tr, b, c, v1);
CREATE INDEX IF NOT EXISTS recordings_device ON recordings (device, ts);
CREATE TABLE IF NOT EXISTS edits ( -- a correction to a verse, in a translation: one per device
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL,
	text TEXT NOT NULL, name TEXT NOT NULL,
	device TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS edits_chapter ON edits (b, c);
CREATE INDEX IF NOT EXISTS edits_tr ON edits (tr, b, c, v);
CREATE INDEX IF NOT EXISTS edits_device ON edits (device, ts);
CREATE TABLE IF NOT EXISTS needs ( -- a verse flagged: it needs correcting, in a translation (why: '' if they didn't say); answered by a correction after it
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL,
	why TEXT NOT NULL, name TEXT NOT NULL,
	id TEXT NOT NULL DEFAULT '', -- (a random one, for its replies)
	marks TEXT NOT NULL DEFAULT '', -- the words that are wrong, as JSON: [[where they start, "the words"], ...]
	device TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (tr, b, c, v, device)
);
CREATE INDEX IF NOT EXISTS needs_chapter ON needs (b, c);
CREATE INDEX IF NOT EXISTS needs_device ON needs (device, ts);
CREATE INDEX IF NOT EXISTS needs_ip ON needs (ip, ts);
CREATE TABLE IF NOT EXISTS checks ( -- a verse proofread, and good as it is
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL,
	device TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (b, c, tr, v, device)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS checks_device ON checks (device, ts);
CREATE INDEX IF NOT EXISTS checks_tr ON checks (tr, b, c, v);
CREATE TABLE IF NOT EXISTS edit_votes ( -- a correction approved (ok 1) or not (0), by someone else
	edit INTEGER NOT NULL, device TEXT NOT NULL, ok INTEGER NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (edit, device)
);
CREATE INDEX IF NOT EXISTS edit_votes_device ON edit_votes (device, ts);
CREATE TABLE IF NOT EXISTS orig_votes ( -- the same of a verse's original, in an open translation that started as another's text
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL, device TEXT NOT NULL, ok INTEGER NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (b, c, tr, v, device)
);
CREATE TABLE IF NOT EXISTS users ( -- signed in (the email: from Google, else ''; for moderation and for friends to find you by, never sent out)
	id TEXT PRIMARY KEY, -- "g:" and the Google id; "u:" and a random one without Google
	name TEXT NOT NULL, email TEXT NOT NULL, picture TEXT NOT NULL,
	ts INTEGER NOT NULL, seen INTEGER, -- seen: when the app was last open (online: a moment ago)
	banned INTEGER NOT NULL DEFAULT 0 -- 1: can't post (UPDATE users SET banned = 1 WHERE email = ...)
);
CREATE TABLE IF NOT EXISTS logins ( -- signing in with a name and password (an account without Google, or with it too)
	name TEXT PRIMARY KEY, -- in small letters (worker.js: nameKey)
	id TEXT NOT NULL UNIQUE, -- whose (users)
	pw TEXT NOT NULL, ts INTEGER NOT NULL, -- pw: signed, never the password; '': forgotten, the next one given is it
	email TEXT NOT NULL DEFAULT '', -- only to reset the password by (as typed, not checked: not for finding friends)
	code TEXT, codeAt INTEGER -- a reset code emailed (signed too), when
);
CREATE INDEX IF NOT EXISTS logins_email ON logins (email);
CREATE TABLE IF NOT EXISTS tries ( -- sign-ins tried this past hour, to stop guessing: 'n:' a name, 'i:' an address, 's:' an account made from it, ... (worker.js: TRIES)
	who TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tries_who ON tries (who);
CREATE TABLE IF NOT EXISTS flags ( -- a comment or recording reported: by whom, why
	kind TEXT NOT NULL, item INTEGER NOT NULL, -- 'comment', 'recording' or 'note', its id
	device TEXT NOT NULL, reason TEXT, ts INTEGER NOT NULL,
	PRIMARY KEY (kind, item, device)
);
CREATE TABLE IF NOT EXISTS chapter_views ( -- how many times each chapter's been looked at (once a day a person)
	b TEXT NOT NULL, c INTEGER NOT NULL, n INTEGER NOT NULL,
	PRIMARY KEY (b, c)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS chapter_viewed ( -- who has been in which chapter (signed in: their id; else the device)
	who TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, day TEXT, -- day: when they last were (theirs, YYYY-MM-DD); null: before views were counted
	PRIMARY KEY (who, b, c)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS progress ( -- a signed-in person's friend code, and how far they've read (the app's numbers, JSON)
	id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, data TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS state ( -- a signed-in person's reading, kept for their other devices (the app's JSON; ts: when, to merge)
	id TEXT PRIMARY KEY, data TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS palaces ( -- a signed-in person's Bible palace, as their friends see it when they visit (the app's JSON)
	id TEXT PRIMARY KEY, data TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notes ( -- messages left in a palace, by its owner's friends (or the owner): its guestbook, a room's board
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	owner TEXT NOT NULL, room TEXT NOT NULL, -- whose palace; 'guests' (the guestbook), or a book (gen ...)
	name TEXT NOT NULL, text TEXT NOT NULL, -- text: '' only signed the guestbook
	device TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS notes_owner ON notes (owner, ts);
CREATE INDEX IF NOT EXISTS notes_device ON notes (device, ts);
CREATE INDEX IF NOT EXISTS notes_ip ON notes (ip, ts);
CREATE TABLE IF NOT EXISTS collabs ( -- a translation made together: its verses are corrections (edits) under its id
	id TEXT PRIMARY KEY, name TEXT NOT NULL, lang TEXT NOT NULL, base TEXT NOT NULL, -- base: the translation it's made from (the app's file)
	owner TEXT NOT NULL, ts INTEGER NOT NULL,
	abbr TEXT NOT NULL DEFAULT '', en TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', -- short, for its verses' label; its name in English (name: its own language's); a line or two on it
	refs TEXT NOT NULL DEFAULT '', -- the translations shown with it, to go by (a JSON list of files, base the first; '': only base)
	full INTEGER NOT NULL DEFAULT 0,
	who TEXT NOT NULL DEFAULT 'anyone' -- who can edit it: 'anyone', 'friends' (its owner's), or 'invite' (collab_people)
	-- full: 1: it starts as base's own text, to change; 0: from scratch
);
CREATE TABLE IF NOT EXISTS collab_people ( -- who's been invited to edit one
	collab TEXT NOT NULL, who TEXT NOT NULL,
	PRIMARY KEY (collab, who)
);
CREATE TABLE IF NOT EXISTS follows ( -- friends: a row each way (who sees whom)
	who TEXT NOT NULL, whom TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (who, whom)
);
CREATE TABLE IF NOT EXISTS friend_requests ( -- who has asked whom to be friends (suggested, or by email); gone once they are
	who TEXT NOT NULL, whom TEXT NOT NULL, status TEXT NOT NULL, ts INTEGER NOT NULL, -- 'pending', or 'no' (kept, so it isn't asked again)
	PRIMARY KEY (who, whom)
);
CREATE INDEX IF NOT EXISTS friend_requests_whom ON friend_requests (whom, status);
CREATE INDEX IF NOT EXISTS users_email ON users (lower(email));
CREATE TABLE IF NOT EXISTS tags ( -- a verse's words linked to the Hebrew or Greek, by someone; base: a change to another's tagging
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	tr TEXT NOT NULL, b TEXT NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL,
	links TEXT NOT NULL, name TEXT NOT NULL, device TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL,
	base INTEGER, status TEXT -- (a change: 'pending', then 'taken' or 'not')
);
CREATE INDEX IF NOT EXISTS tags_chapter ON tags (tr, b, c);
CREATE INDEX IF NOT EXISTS tags_device ON tags (device, ts);
CREATE INDEX IF NOT EXISTS tags_base ON tags (base);
CREATE TABLE IF NOT EXISTS tag_votes ( -- a friend's tagging approved (ok 1) or not (0)
	tag INTEGER NOT NULL, device TEXT NOT NULL, ok INTEGER NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (tag, device)
);

-- A database from when views were by verse (views, viewed: December 2026): by chapter, once, before the new worker.js:
-- views-by-chapter.sql
-- A database made before the masters (tnefar recordings, December 2026): add them, once
--   npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE recordings ADD COLUMN master TEXT; ALTER TABLE comments ADD COLUMN master TEXT"
-- A database made before a flag's words (December 2026): add them, once
--   npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE needs ADD COLUMN marks TEXT NOT NULL DEFAULT ''"
-- One made before replies (December 2026): add them, once
--   npx wrangler d1 execute peakslab-swipe --remote --command "ALTER TABLE comments ADD COLUMN re TEXT NOT NULL DEFAULT ''; ALTER TABLE comments ADD COLUMN topic TEXT NOT NULL DEFAULT ''; ALTER TABLE needs ADD COLUMN id TEXT NOT NULL DEFAULT ''; UPDATE needs SET id = lower(hex(randomblob(6)))"
-- A rate limit's count by address (by device: each table's _device index)
CREATE INDEX IF NOT EXISTS comments_ip ON comments (ip, ts);
CREATE INDEX IF NOT EXISTS recordings_ip ON recordings (ip, ts);
CREATE INDEX IF NOT EXISTS edits_ip ON edits (ip, ts);
CREATE INDEX IF NOT EXISTS tags_ip ON tags (ip, ts);
