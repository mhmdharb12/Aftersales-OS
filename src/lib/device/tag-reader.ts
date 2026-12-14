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

export interface TagScan {
  uid: string;
  source: "nfc" | "reader";
  /** What the device actually sent, before normalising (for checking reader formats). */
  raw: string;
}

/**
 * Listens to every tag source at once: phone NFC (in the Android app) AND a USB reader typing like a keyboard.
 * A tablet running the APK can have both, so both are always on. The same tag read twice within 1.5 s is reported once.
 */
export function onTag(cb: (uid: string, scan: TagScan) => void): Unsub {
  let last = { uid: "", at: 0 };
  const emit = (scan: TagScan) => {
    const now = Date.now();
    if (scan.uid === last.uid && now - last.at < 1500) return;
    last = { uid: scan.uid, at: now };
    cb(scan.uid, scan);
  };
  const unsubs: Unsub[] = [keyboardTagListener(emit)];
  const nfc = nativeNfc();
  if (nfc) {
    try {
      unsubs.push(nativeTagListener(nfc, emit));
    } catch (e) {
      console.warn("Native NFC unavailable; USB reader still active", e);
    }
  }
  return () => unsubs.forEach((u) => u());
}

function nativeTagListener(nfc: CapNfc, cb: (scan: TagScan) => void): Unsub {
  let handle: { remove(): void } | undefined;
  // The native bridge's addListener returns a handle directly; @capacitor/core returns a Promise. Accept both.
  const h = nfc.addListener("nfcEvent", (ev) => {
    const bytes = ev?.tag?.id ?? [];
    if (!bytes.length) return;
    const raw = bytes.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join("");
    cb({ uid: normaliseUid(raw), source: "nfc", raw });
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

// Keyboard-wedge reader (USB-C RFID reader on tablets): it "types" the tag number very fast.
// Readers differ: some end with Enter, some with Tab, some with nothing; some send hex, some decimal.
// A scan = a fast burst of 6+ hex characters, ended by Enter/Tab or by a short pause.
const MAX_GAP_MS = 150; // people type slower than this between keys; readers are much faster
const IDLE_END_MS = 250; // no terminator: treat a pause after a burst as the end of the scan
const MIN_LEN = 6;

function keyFromEvent(e: KeyboardEvent): string | null {
  if (e.key && e.key.length === 1) return e.key;
  // Some Android keyboards/readers report key "Unidentified": fall back to the key code.
  const c = e.keyCode || e.which;
  if (c >= 48 && c <= 57) return String.fromCharCode(c);
  if (c >= 96 && c <= 105) return String(c - 96); // numpad digits
  if (c >= 65 && c <= 70) return String.fromCharCode(c); // A–F
  return null;
}

function keyboardTagListener(cb: (scan: TagScan) => void): Unsub {
  let buf = "";
  let lastAt = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(idle);
    const raw = buf;
    buf = "";
    const uid = normaliseUid(raw);
    if (uid.length >= MIN_LEN) cb({ uid, source: "reader", raw });
  };

  const onKey = (e: KeyboardEvent) => {
    const now = performance.now();
    const gap = now - lastAt;
    lastAt = now;
    if (gap > MAX_GAP_MS) buf = "";

    if (e.key === "Enter" || e.key === "Tab" || e.keyCode === 13 || e.keyCode === 9) {
      if (normaliseUid(buf).length >= MIN_LEN) {
        e.preventDefault();
        flush();
      }
      return;
    }
    const ch = keyFromEvent(e);
    if (ch && /^[0-9a-fA-F:\-]$/.test(ch)) {
      buf += ch;
      clearTimeout(idle);
      idle = setTimeout(flush, IDLE_END_MS);
    } else if (ch) {
      buf = "";
    }
  };
  window.addEventListener("keydown", onKey, true);
  return () => {
    clearTimeout(idle);
    window.removeEventListener("keydown", onKey, true);
  };
}
