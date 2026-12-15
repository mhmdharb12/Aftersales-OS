/**
 * Sounds (every device) and haptics (phones) for the moments that matter: queue calls, tag scans,
 * steps started and finished, alerts. Tones are synthesised with Web Audio, so there are no sound
 * files to load. Haptics use the Android app's native Haptics plugin, or the browser's vibrate().
 * Staff can mute sounds on a device from their account menu (stored on that device only).
 */
export type Cue =
  | "scan"     // a tag was read: short tick, right away
  | "success"  // something went through (tag ready, step saved, paid)
  | "used"     // tag already on another job: low double buzz, unlike a plain error
  | "error"    // not possible / not found
  | "start"    // work started (inspection, repair)
  | "done"     // work finished (inspection sent, repair done, QA passed, handed over)
  | "call"     // queue: a token is called (desk and the big screen)
  | "alert"    // a new staff alert arrived
  | "message"; // a new client WhatsApp message arrived

type Note = [freq: number, startS: number, durS: number, gain?: number, type?: OscillatorType];

const TONES: Record<Cue, Note[]> = {
  scan: [[1400, 0, 0.06, 0.25, "square"]],
  success: [[880, 0, 0.1], [1320, 0.1, 0.16]],
  used: [[220, 0, 0.16, 0.35, "square"], [220, 0.22, 0.16, 0.35, "square"]],
  error: [[330, 0, 0.12, 0.3, "sawtooth"], [247, 0.13, 0.22, 0.3, "sawtooth"]],
  start: [[660, 0, 0.09], [880, 0.09, 0.12]],
  done: [[784, 0, 0.1], [988, 0.1, 0.1], [1319, 0.2, 0.24]],
  call: [[659, 0, 0.32, 0.45], [523, 0.36, 0.5, 0.45]],
  alert: [[988, 0, 0.09], [988, 0.15, 0.09]],
  message: [[1175, 0, 0.08, 0.3], [1568, 0.09, 0.14, 0.3]],
};

/** Vibration: Android Haptics plugin style + a fallback vibrate() pattern in ms. */
const HAPTIC: Record<Cue, { kind: "impact" | "notification"; style: string; pattern: number[] }> = {
  scan: { kind: "impact", style: "LIGHT", pattern: [20] },
  success: { kind: "notification", style: "SUCCESS", pattern: [40] },
  used: { kind: "notification", style: "ERROR", pattern: [120, 80, 120] },
  error: { kind: "notification", style: "ERROR", pattern: [80, 60, 80] },
  start: { kind: "impact", style: "MEDIUM", pattern: [35] },
  done: { kind: "notification", style: "SUCCESS", pattern: [40, 60, 60] },
  call: { kind: "notification", style: "WARNING", pattern: [200, 100, 200] },
  alert: { kind: "notification", style: "WARNING", pattern: [60, 80, 60] },
  message: { kind: "impact", style: "LIGHT", pattern: [30, 60, 30] },
};

const MUTE_KEY = "aos.sound.off";
export const soundOn = () => typeof localStorage === "undefined" || localStorage.getItem(MUTE_KEY) !== "1";
export const setSoundOn = (on: boolean) => (on ? localStorage.removeItem(MUTE_KEY) : localStorage.setItem(MUTE_KEY, "1"));

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}

/** Browsers start audio only after a tap: unlock it on the first touch, key or click on the page. */
export function unlockAudio() {
  if (typeof window === "undefined") return () => {};
  const go = () => { audio(); };
  const opts = { capture: true, passive: true } as const;
  for (const e of ["pointerdown", "keydown", "touchstart"]) window.addEventListener(e, go, opts);
  return () => { for (const e of ["pointerdown", "keydown", "touchstart"]) window.removeEventListener(e, go, opts); };
}
/** True while the browser still blocks sound (e.g. a laptop display nobody has clicked yet). */
export const audioBlocked = () => audio()?.state === "suspended";

function tone(c: AudioContext, [freq, at, dur, gain = 0.3, type = "sine"]: Note) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

type HapticsPlugin = { impact(o: { style: string }): Promise<void>; notification(o: { type: string }): Promise<void> };
function haptics(): HapticsPlugin | null {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> } }).Capacitor;
  return cap?.isNativePlatform?.() ? ((cap.Plugins?.Haptics as HapticsPlugin) ?? null) : null;
}

/** Play the sound and the vibration for a moment. Safe to call anywhere; never throws. */
export function cue(kind: Cue, opts: { sound?: boolean; haptic?: boolean } = {}) {
  try {
    if (opts.sound !== false && soundOn()) {
      const c = audio();
      if (c) for (const n of TONES[kind]) tone(c, n);
    }
    if (opts.haptic !== false) {
      const h = HAPTIC[kind];
      const native = haptics();
      if (native) void (h.kind === "impact" ? native.impact({ style: h.style }) : native.notification({ type: h.style })).catch(() => {});
      else if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(h.pattern);
    }
  } catch {
    /* sound is a nice-to-have: never break the screen for it */
  }
}
