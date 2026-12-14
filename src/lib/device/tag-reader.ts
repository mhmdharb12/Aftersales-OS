// One API for reading RFID/NFC tag UIDs on every staff device:
//  - Android staff app (Capacitor): native NFC via the plugin exposed on window.Capacitor.
//  - Tablet + USB-C reader: the reader types the UID like a keyboard and presses Enter.
// Screens call onTag(cb) and get a normalised hex UID, whatever the hardware.

type Unsub = () => void;

import { normaliseUid } from "./tag-uid";
export { normaliseUid };

// Shape of @capgo/capacitor-nfc (bundled in the Android app, see android/).
interface CapNfc {
  addListener(e: "nfcEvent", cb: (ev: { tag?: { id?: number[] } }) => void): Promise<{ remove(): void }> | { remove(): void };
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
    try {
      return nativeTagListener(nfc, cb);
    } catch (e) {
      console.warn("Native NFC unavailable, falling back to reader/keyboard", e);
    }
  }
  return keyboardTagListener(cb);
}

function nativeTagListener(nfc: CapNfc, cb: (uid: string) => void): Unsub {
  let handle: { remove(): void } | undefined;
  // The native bridge's addListener returns a handle directly; @capacitor/core returns a Promise. Accept both.
  const h = nfc.addListener("nfcEvent", (ev) => {
    const bytes = ev?.tag?.id ?? [];
    if (bytes.length) cb(normaliseUid(bytes.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join("")));
  });
  Promise.resolve(h)
    .then((x) => (handle = x))
    .catch(() => {});
  Promise.resolve()
    .then(() => nfc.startScanning())
    .catch((e) => console.warn("NFC startScanning failed", e));
  return () => {
    Promise.resolve(h)
      .then((x) => (x ?? handle)?.remove())
      .catch(() => {});
    Promise.resolve()
      .then(() => nfc.stopScanning())
      .catch(() => {});
  };
}

// Keyboard-wedge reader: fast burst of hex chars ending with Enter.
function keyboardTagListener(cb: (uid: string) => void): Unsub {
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
