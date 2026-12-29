export const MANILA_TZ = "Asia/Manila";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MANILA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TZ,
  hour: "numeric",
  hour12: false,
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TZ,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** Returns today's YYYY-MM-DD in Asia/Manila. */
export function getManilaToday(): string {
  return dateFormatter.format(new Date());
}

/** Returns current hour (0-23) in Asia/Manila. */
export function getManilaHour(): number {
  const raw = Number(hourFormatter.format(new Date()));
  return Number.isNaN(raw) ? 12 : raw % 24;
}

/** Converts a Date or ISO timestamp to YYYY-MM-DD in Asia/Manila. */
export function toManilaDateString(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  return dateFormatter.format(d);
}

/** Formats an ISO timestamp as e.g. "9:30 AM" in Asia/Manila. */
export function formatManilaTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
}

/** Extracts "HH:MM" (24h) in Asia/Manila from an ISO timestamp. */
export function toManilaTimeInput(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: MANILA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = parts.find((p) => p.type === "hour")?.value ?? "09";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h === "24" ? "00" : h}:${m}`;
}

/** Combines a YYYY-MM-DD and HH:MM in Asia/Manila (+08:00) to an ISO string. */
export function manilaLocalToIso(dateStr: string, timeStr: string): string {
  const safeTime = timeStr || "09:00";
  return new Date(`${dateStr}T${safeTime}:00+08:00`).toISOString();
}

/** Adds delta days to a YYYY-MM-DD string. */
export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

/** Returns 7 YYYY-MM-DD strings (Sunday..Saturday) containing anchorDateStr. */
export function getWeekDates(anchorDateStr: string): string[] {
  const [y, m, d] = anchorDateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0 = Sun
  const start = addDays(anchorDateStr, -dayOfWeek);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Returns 42-day calendar grid (Sunday..Saturday) for the given year & 1-based month. */
export function getMonthGrid(
  year: number,
  month1Based: number
): { date: string; inMonth: boolean }[] {
  const firstDay = new Date(Date.UTC(year, month1Based - 1, 1));
  const firstStr = firstDay.toISOString().slice(0, 10);
  const startOffset = firstDay.getUTCDay();
  const gridStart = addDays(firstStr, -startOffset);
  const targetPrefix = `${year}-${String(month1Based).padStart(2, "0")}-`;

  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(gridStart, i);
    return { date, inMonth: date.startsWith(targetPrefix) };
  });
}

export function getMonthDays(year: number, month1Based: number): string[] {
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const prefix = `${year}-${String(month1Based).padStart(2, "0")}`;
  return Array.from(
    { length: daysInMonth },
    (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`
  );
}

export function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(dt);
}

export function formatMonthTitle(year: number, month1Based: number): string {
  const dt = new Date(Date.UTC(year, month1Based - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

function daysBetween(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split("-").map(Number);
  const [y2, m2, d2] = toDateStr.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Resolves a birthday's occurrence in a given year (maps Feb 29 -> Feb 28 in non-leap years). */
export function getBirthdayInYear(birthDateStr: string, year: number): string {
  const [, mStr, dStr] = birthDateStr.split("-");
  const m = Number(mStr);
  let d = Number(dStr);
  if (m === 2 && d === 29 && !isLeapYear(year)) {
    d = 28;
  }
  return `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getNextBirthdayOccurrence(
  birthDateStr: string,
  todayStr: string
): { nextDate: string; daysUntil: number; turningAge: number | null } {
  const [birthYear] = birthDateStr.split("-").map(Number);
  const [todayYear] = todayStr.split("-").map(Number);

  let nextDate = getBirthdayInYear(birthDateStr, todayYear);
  let targetYear = todayYear;
  if (nextDate < todayStr) {
    targetYear = todayYear + 1;
    nextDate = getBirthdayInYear(birthDateStr, targetYear);
  }

  const daysUntil = daysBetween(todayStr, nextDate);
  const turningAge = birthYear > 1900 ? targetYear - birthYear : null;
  return { nextDate, daysUntil, turningAge };
}

/** Computes current and longest streaks (in days) from a Set of YYYY-MM-DD strings. */
export function computeHabitStreaks(
  doneDates: Set<string>,
  todayStr: string
): { current: number; longest: number } {
  if (doneDates.size === 0) return { current: 0, longest: 0 };

  // Current streak: consecutive days ending today or yesterday
  let current = 0;
  let cursor = doneDates.has(todayStr) ? todayStr : addDays(todayStr, -1);
  if (doneDates.has(cursor)) {
    while (doneDates.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }
  }

  // Longest streak
  const sorted = Array.from(doneDates).sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addDays(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  return { current, longest };
}
