-- Tags paired with a USB reader before 2026-12-14 were stored as the reader's 10-digit decimal
-- (little-endian) form. Convert them to the canonical hex form the phone reads (see src/lib/device/tag-uid.ts).
UPDATE OR IGNORE tags
SET uid = substr(printf('%08X', CAST(uid AS INTEGER)), 7, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 5, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 3, 2)
       || substr(printf('%08X', CAST(uid AS INTEGER)), 1, 2)
WHERE length(uid) = 10 AND uid NOT GLOB '*[^0-9]*' AND CAST(uid AS INTEGER) <= 4294967295;
