/**
 * Timezone helpers built on Intl (no extra dependencies).
 * All instants are stored as UTC `Date`s; availability windows are stored as
 * minutes after local midnight in the tutor's IANA timezone.
 */

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
  minutesOfDay: number;
  dateKey: string; // YYYY-MM-DD
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string) {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    formatterCache.set(tz, f);
  }
  return f;
}

export function isValidTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function safeTimezone(tz: string | null | undefined) {
  return tz && isValidTimezone(tz) ? tz : "UTC";
}

export function zonedParts(date: Date, tz: string): ZonedParts {
  const map: Record<string, string> = {};
  for (const p of partsFormatter(tz).formatToParts(date)) map[p.type] = p.value;
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: WEEKDAYS[map.weekday!] ?? 0,
    minutesOfDay: hour * 60 + minute,
    dateKey: `${map.year}-${map.month}-${map.day}`,
  };
}

/** Offset of `tz` from UTC at the given instant, in milliseconds. */
export function tzOffsetMs(date: Date, tz: string) {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const truncated = Math.floor(date.getTime() / 60000) * 60000;
  return asUtc - truncated;
}

/** Converts a local wall-clock time (date key + minutes after midnight) in `tz` to a UTC instant. */
export function zonedToUtc(dateKey: string, minutesOfDay: number, tz: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d, 0, minutesOfDay);
  const off1 = tzOffsetMs(new Date(guess), tz);
  let t = guess - off1;
  const off2 = tzOffsetMs(new Date(t), tz);
  if (off2 !== off1) t = guess - off2;
  return new Date(t);
}

/** Adds `n` calendar days to a YYYY-MM-DD key. */
export function addDaysToKey(dateKey: string, n: number) {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function weekdayOfKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function minutesToLabel(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function parseTimeToMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59 || (h === 24 && m !== 0)) return null;
  return h * 60 + m;
}

export function formatDateTime(date: Date, tz: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimezone(tz),
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    ...opts,
  }).format(date);
}

export function formatDate(date: Date, tz: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimezone(tz),
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatTime(date: Date, tz: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimezone(tz),
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60000);
}

// ───────────────────────── Availability ─────────────────────────

export interface AvailabilityWindow {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  timezone: string;
  isActive: boolean;
}

export interface BusyInterval {
  start: Date;
  end: Date;
}

/** True when [start, start+duration) lies fully inside one active window and not on a blocked date. */
export function fitsAvailability(
  start: Date,
  durationMinutes: number,
  windows: AvailabilityWindow[],
  blockedDates: string[] = [],
) {
  for (const w of windows) {
    if (!w.isActive) continue;
    const p = zonedParts(start, w.timezone);
    if (blockedDates.includes(p.dateKey)) continue;
    if (p.weekday !== w.dayOfWeek) continue;
    if (p.minutesOfDay >= w.startMinute && p.minutesOfDay + durationMinutes <= w.endMinute) return true;
  }
  return false;
}

export interface Slot {
  start: Date;
  maxDuration: 30 | 60;
}

/**
 * Generates bookable slot starts (every 30 minutes) for the next `days` days.
 * `maxDuration` tells whether a 60-minute session also fits at that start.
 */
export function generateSlots(opts: {
  windows: AvailabilityWindow[];
  blockedDates?: string[];
  busy?: BusyInterval[];
  from: Date;
  days: number;
  minNoticeMinutes?: number;
}): Slot[] {
  const { windows, blockedDates = [], busy = [], from, days, minNoticeMinutes = 0 } = opts;
  const earliest = addMinutes(from, minNoticeMinutes);
  const slots: Slot[] = [];
  const seen = new Set<number>();
  const isFree = (s: Date, d: number) => !busy.some((b) => overlaps(s, addMinutes(s, d), b.start, b.end));

  for (const w of windows) {
    if (!w.isActive) continue;
    const todayKey = zonedParts(from, w.timezone).dateKey;
    for (let i = 0; i <= days; i++) {
      const key = addDaysToKey(todayKey, i);
      if (weekdayOfKey(key) !== w.dayOfWeek || blockedDates.includes(key)) continue;
      for (let m = w.startMinute; m + 30 <= w.endMinute; m += 30) {
        const start = zonedToUtc(key, m, w.timezone);
        if (start < earliest || seen.has(start.getTime())) continue;
        const fits60 = m + 60 <= w.endMinute && isFree(start, 60);
        const fits30 = isFree(start, 30);
        if (!fits30) continue;
        seen.add(start.getTime());
        slots.push({ start, maxDuration: fits60 ? 60 : 30 });
      }
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Days of the week (0-6, tutor-local) with at least one active window. */
export function availableWeekdays(windows: AvailabilityWindow[]) {
  return [...new Set(windows.filter((w) => w.isActive).map((w) => w.dayOfWeek))].sort();
}

/** Validates that windows on the same day do not overlap. Returns an error message or null. */
export function validateWindows(windows: { dayOfWeek: number; startMinute: number; endMinute: number }[]) {
  for (const w of windows) {
    if (w.dayOfWeek < 0 || w.dayOfWeek > 6) return "Invalid day of week.";
    if (w.startMinute % 30 !== 0 || w.endMinute % 30 !== 0) return "Times must be on the hour or half hour.";
    if (w.endMinute - w.startMinute < 30) return "Each window must be at least 30 minutes long.";
    if (w.startMinute < 0 || w.endMinute > 24 * 60) return "Times must be within the day.";
  }
  const sorted = [...windows].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    if (prev.dayOfWeek === cur.dayOfWeek && cur.startMinute < prev.endMinute) {
      return "Availability windows on the same day must not overlap.";
    }
  }
  return null;
}
