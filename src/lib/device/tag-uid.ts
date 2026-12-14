/**
 * Canonical tag ID, shared by server and client: the FIRST 4 UID BYTES in the order the tag reports
 * them, as 8 uppercase hex characters (e.g. 05DC8785, 53231F13).
 *
 * Why 4 bytes: the devices disagree on longer UIDs. For the same 7-byte NTAG sticker:
 *   - phone NFC reports all 7 bytes:                 53231F13630001
 *   - the USB reader (keyboard mode) types 4 bytes
 *     as little-endian decimal, zero-padded:         0320807763 = 0x131F2353 → 53 23 1F 13
 *   - some readers/screens show the 4 bytes as hex:  53231F13
 * The only part every device sees is the first 4 bytes, so that is the key. 4-byte cards
 * (e.g. 05DC8785 / 2240273413) are unchanged. 4 bytes leave ~4 billion values; a collision
 * among a branch's few hundred tags is practically impossible.
 */
export function normaliseUid(raw: string): string {
  const trimmed = raw.trim();
  // Reader decimal form: 9–10 digits (zero-padded or not) that fit in 4 bytes, little-endian.
  // Never confused with hex: hex UIDs have an even length of 8, 14 or 20.
  if (/^\d{9,10}$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n <= 0xffffffff) {
      return n.toString(16).padStart(8, "0").toUpperCase().match(/../g)!.reverse().join("");
    }
  }
  const hex = trimmed.replace(/[^0-9a-f]/gi, "").toUpperCase();
  return hex.length > 8 ? hex.slice(0, 8) : hex;
}
