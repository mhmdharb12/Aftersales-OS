-- Canonical tag ID is now the first 4 UID bytes as hex (see src/lib/device/tag-uid.ts).
-- 1) 9-digit reader decimals (not zero-padded) → little-endian hex.
UPDATE OR IGNORE tags
SET uid = substr(printf('%08X', CAST(uid AS INTEGER)), 7, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 5, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 3, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 1, 2)
WHERE length(uid) = 9 AND uid NOT GLOB '*[^0-9]*';
--> statement-breakpoint
-- 2) Longer hex UIDs (7-byte tags read by phone NFC) → first 4 bytes.
UPDATE OR IGNORE tags SET uid = substr(uid, 1, 8) WHERE length(uid) > 8;
--> statement-breakpoint
-- 3) Same physical tag stored twice (long + short form): keep whichever is paired.
DELETE FROM tags
WHERE length(uid) = 8 AND state != 'paired'
  AND EXISTS (SELECT 1 FROM tags t2 WHERE length(t2.uid) > 8 AND substr(t2.uid, 1, 8) = tags.uid AND t2.state = 'paired');
--> statement-breakpoint
UPDATE OR IGNORE tags SET uid = substr(uid, 1, 8) WHERE length(uid) > 8;
--> statement-breakpoint
DELETE FROM tags WHERE length(uid) > 8;
