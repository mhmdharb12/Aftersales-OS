// One API for reading RFID/NFC tag UIDs on every staff device:
//  - Android staff app (Capacitor): native NFC via the plugin exposed on window.Capacitor.
//  - Tablet + USB-C reader: the reader types the UID like a keyboard and presses Enter.
// Screens call onTag(cb) and get a normalised hex UID, whatever the hardware.

type Unsub = () => void;

import { normaliseUid } from "./tag-uid";
export { normaliseUid };

// Shape of @capgo/capacitor-nfc (bundled in the Android app, see android/).
interface CapNfc {
  addListener(e: "nfcEvent", cb: (ev: { tag: { id?: number[] } }) => void): Promise<{ remove(): void }>;
  startScanning(opts?: object): Promise<void>;
  stopScanning(): Promise<void>;
}
function nativeNfc(): CapNfc | null {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return (cap.Plugins?.CapacitorNfc as CapNfc) ?? null;
}

export const hasNativeNfc = () => nativeNfc() !== null;

export function onTag(cb: (uid: string) => void): Unsub {
  const nfc = nativeNfc();
  if (nfc) {
    let handle: { remove(): void } | undefined;
    nfc
      .addListener("nfcEvent", (ev) => {
        const bytes = ev.tag.id ?? [];
        cb(normaliseUid(bytes.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join("")));
      })
      .then((h) => (handle = h));
    nfc.startScanning().catch(() => {});
    return () => {
      handle?.remove();
      nfc.stopScanning().catch(() => {});
    };
  }

  // Keyboard-wedge reader: fast burst of hex chars ending with Enter, ignored when typing in a field.
  let buf = "";
  let lastAt = 0;
  const onKey = (e: KeyboardEvent) => {
    const now = performance.now();
    if (now - lastAt > 80) buf = "";
    lastAt = now;
    if (e.key === "Enter") {
      const uid = normaliseUid(buf);
      buf = "";
      if (uid.length >= 8) {
        e.preventDefault();
        cb(uid);
      }
      return;
    }
    if (/^[0-9a-fA-F:]$/.test(e.key)) buf += e.key;
  };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
