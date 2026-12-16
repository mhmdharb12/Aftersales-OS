/**
 * The call chime as a WAV file (two soft bell tones, "ding-dong"). Old TV browsers play a plain
 * <audio> WAV far more reliably than Web Audio, so the TV screen uses this file.
 */
export function chimeWav(): Uint8Array {
  const rate = 22050;
  const notes = [{ f: 659.25, at: 0, dur: 0.9 }, { f: 523.25, at: 0.45, dur: 1.3 }];
  const len = Math.ceil(rate * 1.8);
  const pcm = new Int16Array(len);
  for (const n of notes) {
    const start = Math.floor(n.at * rate);
    const count = Math.floor(n.dur * rate);
    for (let i = 0; i < count && start + i < len; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.01) * Math.exp(-3.2 * t);
      const v = env * (Math.sin(2 * Math.PI * n.f * t) + 0.25 * Math.sin(4 * Math.PI * n.f * t)) * 0.45;
      pcm[start + i] = Math.max(-32767, Math.min(32767, pcm[start + i] + v * 32767));
    }
  }
  const buf = new ArrayBuffer(44 + pcm.byteLength);
  const v = new DataView(buf);
  const s = (o: number, str: string) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  s(0, "RIFF"); v.setUint32(4, 36 + pcm.byteLength, true); s(8, "WAVE");
  s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  s(36, "data"); v.setUint32(40, pcm.byteLength, true);
  new Uint8Array(buf, 44).set(new Uint8Array(pcm.buffer));
  return new Uint8Array(buf);
}
