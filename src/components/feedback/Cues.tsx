"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioBlocked, cue, setSoundOn, soundOn, unlockAudio, type Cue } from "@/lib/feedback/cue";

/** Mounted once in the root layout: lets sound start after the first touch or key press on any page. */
export function SoundUnlock() {
  useEffect(() => unlockAudio(), []);
  return null;
}

/**
 * Plays a cue when `value` changes after the first render (a new token called, a recall...).
 * Nothing plays on page load, so refreshing a screen never beeps.
 */
export function CueOnChange({ value, kind }: { value: string | number | null; kind: Cue }) {
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current && value !== null) cue(kind);
    last.current = value;
  }, [value, kind]);
  return null;
}

/** Plays a cue when a count goes up (new alerts, new client messages). */
export function CueOnIncrease({ count, kind }: { count: number; kind: Cue }) {
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) cue(kind);
    last.current = count;
  }, [count, kind]);
  return null;
}

/** Plays a cue once per moment (e.g. "You're called" on the client's phone), not on every refresh. */
export function CueOnce({ kind, id }: { kind: Cue; id: string }) {
  useEffect(() => {
    const key = `aos.cue.${id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    cue(kind);
  }, [kind, id]);
  return null;
}

const noop = () => () => {};

/** Big screens on a laptop: the browser blocks sound until someone clicks once. This button does that. */
export function EnableSound() {
  const blocked = useSyncExternalStore(noop, () => audioBlocked(), () => false);
  const [gone, setGone] = useState(false);
  if (!blocked || gone) return null;
  return (
    <button type="button" className="sound-enable" onClick={() => { cue("success"); setGone(true); }}>🔔 Click to turn on sound</button>
  );
}

/** Per-device sound switch (account menu; only rendered after a tap, so it can read the device setting directly). Vibration stays on. */
export function SoundToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(soundOn);
  return (
    <button type="button" className={className} onClick={() => { setSoundOn(!on); setOn(!on); if (!on) cue("success"); }}>
      <span aria-hidden style={{ width: 22, textAlign: "center" }}>{on ? "🔔" : "🔕"}</span>
      <span className="row-main">{on ? "Sounds on · tap to mute" : "Sounds off · tap to turn on"}</span>
    </button>
  );
}
