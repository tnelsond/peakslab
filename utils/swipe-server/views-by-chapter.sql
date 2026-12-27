-- Views by verse (views, viewed: until December 2026) to by chapter, once, after schema.sql:
--   npx wrangler d1 execute peakslab-swipe --remote --file views-by-chapter.sql
-- A chapter's: its most looked at verse's, or how many people have been in it, if that's more. (Again: changes nothing.)
INSERT INTO chapter_viewed (who, b, c, day) SELECT who, b, c, MAX(MAX(COALESCE(day, ''), COALESCE(rday, ''))) FROM viewed GROUP BY who, b, c ON CONFLICT DO NOTHING;
UPDATE chapter_viewed SET day = NULL WHERE day = '';
INSERT INTO chapter_views (b, c, n) SELECT b, c, MAX(n) FROM (
	SELECT b, c, MAX(n) AS n FROM views GROUP BY b, c UNION ALL SELECT b, c, COUNT(DISTINCT who) FROM viewed GROUP BY b, c) GROUP BY b, c ON CONFLICT DO NOTHING;
