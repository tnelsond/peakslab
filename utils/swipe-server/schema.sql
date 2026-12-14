-- PeakSlab Swipe's comments and likes (Cloudflare D1, which is SQLite)
CREATE TABLE IF NOT EXISTS comments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	b TEXT NOT NULL, c INTEGER NOT NULL, v1 INTEGER NOT NULL, v2 INTEGER NOT NULL, -- the passage: book (gen ...), chapter, verses
	name TEXT NOT NULL, text TEXT NOT NULL,
	device TEXT NOT NULL, -- the app's random id for this phone or browser (not an account: anyone can make a new one)
	ip TEXT, ts INTEGER NOT NULL,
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
CREATE TABLE IF NOT EXISTS note_likes ( -- a commentary's paragraph, liked: "en-jfb:gen.1.1:0" (its file, the passage, which paragraph)
	b TEXT NOT NULL, c INTEGER NOT NULL, note TEXT NOT NULL, device TEXT NOT NULL, ts INTEGER NOT NULL,
	PRIMARY KEY (note, device)
);
CREATE INDEX IF NOT EXISTS note_likes_chapter ON note_likes (b, c);
