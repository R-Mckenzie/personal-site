// Pure date, streak, heatmap and data-validation helpers for Habits.
// All dates are local calendar dates in YYYY-MM-DD form. Date arithmetic uses
// whole UTC days on those calendar values so it is independent of DST shifts.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86400000;

function pad(n, length = 2) {
  return String(n).padStart(length, "0");
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidDate(value) {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

// The current local calendar date, based on local year/month/day rather than
// slicing an ISO/UTC string.
export function localDate(date = new Date()) {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateToDay(value) {
  const match = DATE_RE.exec(value);
  if (!match) throw Error("Invalid date.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.round(date.getTime() / DAY_MS);
}

export function fromDayNumber(dayNumber) {
  const date = new Date(dayNumber * DAY_MS);
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function addDays(value, amount) {
  return fromDayNumber(dateToDay(value) + amount);
}

// 0 = Sunday ... 6 = Saturday.
export function dayOfWeek(value) {
  return new Date(dateToDay(value) * DAY_MS).getUTCDay();
}

export function formatDate(
  value,
  options = { weekday: "long", day: "numeric", month: "long", year: "numeric" },
) {
  return new Date(dateToDay(value) * DAY_MS).toLocaleDateString("en-GB", {
    ...options,
    timeZone: "UTC",
  });
}

export function toggleDate(dates, value) {
  if (!isValidDate(value)) throw Error("Invalid date.");
  const set = new Set(dates);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return [...set].sort();
}

// A streak may end today, or yesterday when today has not been checked yet.
export function currentStreak(dates, today) {
  const set = new Set(dates);
  const yesterday = addDays(today, -1);
  let cursor = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  let count = 0;
  while (cursor !== null && set.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function bestStreak(dates) {
  const sorted = [...new Set(dates)].sort();
  let best = 0;
  let run = 0;
  let previous = null;
  for (const value of sorted) {
    const day = dateToDay(value);
    if (previous !== null && day === previous + 1) run++;
    else run = 1;
    if (run > best) best = run;
    previous = day;
  }
  return best;
}

// Twelve calendar weeks (Monday to Sunday), with the current week last.
export function heatmapWeeks(today, count = 12) {
  const mondayOffset = (dayOfWeek(today) + 6) % 7;
  const currentMonday = addDays(today, -mondayOffset);
  const firstMonday = addDays(currentMonday, -7 * (count - 1));
  const weeks = [];
  for (let week = 0; week < count; week++) {
    const days = [];
    for (let day = 0; day < 7; day++) {
      const value = addDays(firstMonday, week * 7 + day);
      days.push({ date: value, future: value > today });
    }
    weeks.push(days);
  }
  return weeks;
}

export function validateData(input) {
  const fail = (message) => {
    throw Error(message);
  };
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail("Invalid Habits data.");
  if (input.version !== 1) fail("Unsupported Habits backup version.");
  if (!Array.isArray(input.habits)) fail("Habits must be a list.");
  if (
    !input.checks ||
    typeof input.checks !== "object" ||
    Array.isArray(input.checks)
  )
    fail("Check-in history must be an object.");

  const ids = new Set();
  const lowerIds = new Set();
  const habits = [];
  for (const habit of input.habits) {
    if (!habit || typeof habit !== "object" || Array.isArray(habit))
      fail("Invalid habit record.");
    if (typeof habit.id !== "string" || !UUID_RE.test(habit.id))
      fail("Each habit needs a valid UUID.");
    const lower = habit.id.toLowerCase();
    if (lowerIds.has(lower)) fail("Habit IDs must be unique.");
    lowerIds.add(lower);
    ids.add(habit.id);
    if (
      typeof habit.name !== "string" ||
      habit.name !== habit.name.trim() ||
      habit.name.length < 1 ||
      habit.name.length > 100
    )
      fail("Habit names must be trimmed and 1–100 characters.");
    if (!isValidDate(habit.createdOn)) fail("Invalid habit creation date.");
    if (typeof habit.archived !== "boolean")
      fail("Archived must be true or false.");
    habits.push({
      id: habit.id,
      name: habit.name,
      createdOn: habit.createdOn,
      archived: habit.archived,
    });
  }

  const checks = {};
  for (const [id, dates] of Object.entries(input.checks)) {
    if (!ids.has(id)) fail("Check-in history refers to an unknown habit.");
    if (!Array.isArray(dates)) fail("Check-in dates must be a list.");
    let previous = "";
    for (const value of dates) {
      if (!isValidDate(value)) fail("Invalid check-in date.");
      if (previous && value <= previous)
        fail("Check-in dates must be unique and sorted.");
      previous = value;
    }
    checks[id] = [...dates];
  }
  for (const id of ids) {
    if (!Object.hasOwn(checks, id)) fail("Each habit needs a check-in list.");
  }

  return { version: 1, habits, checks };
}
