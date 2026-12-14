/**
 * Canonical tag ID, shared by server and client: the UID bytes in the order the tag reports them,
 * as uppercase hex with no separators. This is what phone NFC gives (e.g. 05DC8785).
 *
 * USB RFID readers in keyboard mode often "type" the UID as a 10-digit decimal number of the
 * 4 UID bytes read little-endian: the same tag comes out as 2240273413 = 0x8587DC05, which is
 * 05 DC 87 85 reversed. We convert that form back so both devices give the same ID.
 * A real hex UID is never exactly 10 digits long (UIDs are 4, 7 or 10 bytes = 8, 14 or 20 hex chars),
 * so the 10-digit decimal form is unambiguous.
 */
export function normaliseUid(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{10}$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n <= 0xffffffff) {
      const hex = n.toString(16).padStart(8, "0").toUpperCase();
      return hex.match(/../g)!.reverse().join("");
    }
  }
  return trimmed.replace(/[^0-9a-f]/gi, "").toUpperCase();
}
