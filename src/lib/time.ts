// Branch-local dates and times. The demo has one branch in Dubai (UTC+4, no daylight saving),
// so a fixed offset is exact there; multi-timezone tenants would pass the branch timezone through.
export const TZ = "Asia/Dubai";
const OFFSET = "+04:00";

/** YYYY-MM-DD in branch local time. */
export function localDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Date for a branch-local date + "HH:mm". */
export function atLocal(date: string, hhmm: string): Date {
  return new Date(`${date}T${hhmm}:00${OFFSET}`);
}

export function addDays(date: string, n: number): string {
  const d = atLocal(date, "12:00");
  d.setUTCDate(d.getUTCDate() + n);
  return localDate(d);
}

export const fmtTime = (d: Date | number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
export const fmtDay = (d: Date | number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d);
export const fmtDateTime = (d: Date | number) => `${fmtDay(d)}, ${fmtTime(d)}`;

/** "Today 12:20", "Yesterday 09:10" or "Mon 15 Dec, 09:10". */
export function fmtWhen(d: Date | number, now = new Date()): string {
  const day = localDate(new Date(d));
  if (day === localDate(now)) return `Today ${fmtTime(d)}`;
  if (day === addDays(localDate(now), -1)) return `Yesterday ${fmtTime(d)}`;
  return fmtDateTime(d);
}

export function minutesAgo(d: Date | number, now = Date.now()) {
  return Math.max(0, Math.round((now - new Date(d).getTime()) / 60000));
}
