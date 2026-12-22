// Pure data rules for Daybreak. No DOM or storage access, so this module can
// be imported by app.js in the browser and by node tests.

export const KEY = "daybreak.v1";
export const VERSION = 1;
export const MAX_PRIORITIES = 3;
export const MAX_BLOCKS = 48;
export const MAX_PRIORITY_TEXT = 200;
export const MAX_BLOCK_TEXT = 120;
export const MAX_NOTE_TEXT = 2000;
export const MAX_BACKUP_CHARS = 5_000_000;

const DATE_RE = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (value) => String(value).padStart(2, "0");

export function isValidTime(value) {
  return typeof value === "string" && TIME_RE.test(value);
}

export function isValidDate(value) {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function localDateString(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateFromString(value) {
  if (!isValidDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  return date;
}

export function todayLocal(now = new Date()) {
  return localDateString(now);
}

export function shiftDate(value, days) {
  const date = dateFromString(value);
  if (!date || !Number.isInteger(days)) throw Error("Invalid date.");
  date.setDate(date.getDate() + days);
  const next = localDateString(date);
  return isValidDate(next) ? next : value;
}

export function nextBlockRange(blocks = []) {
  let start = "09:00";
  const last = Array.isArray(blocks) ? blocks.at(-1) : null;
  if (last && isValidTime(last.end) && last.end < "23:59") start = last.end;
  const [hours, minutes] = start.split(":").map(Number);
  const startMinutes = hours * 60 + minutes;
  const endMinutes = Math.min(startMinutes + 60, 23 * 60 + 59);
  return {
    start,
    end: `${pad(Math.floor(endMinutes / 60))}:${pad(endMinutes % 60)}`,
  };
}

export function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

export function emptyDay() {
  return { priorities: [], blocks: [], wentWell: "", changeTomorrow: "" };
}

export function isEmptyDay(day) {
  if (!day) return true;
  const hasPriority =
    Array.isArray(day.priorities) &&
    day.priorities.some(
      (item) => typeof item?.text === "string" && item.text.trim() !== "",
    );
  const hasBlock =
    Array.isArray(day.blocks) &&
    day.blocks.some(
      (item) => typeof item?.text === "string" && item.text.trim() !== "",
    );
  return (
    !hasPriority &&
    !hasBlock &&
    !String(day.wentWell ?? "").trim() &&
    !String(day.changeTomorrow ?? "").trim()
  );
}

// Turn an in-memory draft into the shape we are willing to save, dropping
// blank priorities, blank blocks and surrounding whitespace.
export function cleanDay(day) {
  const source = day || {};
  const priorities = (Array.isArray(source.priorities) ? source.priorities : [])
    .map((item) => ({
      id: item.id,
      text: typeof item.text === "string" ? item.text.trim() : "",
      done: Boolean(item.done),
    }))
    .filter((item) => item.text !== "");
  const blocks = (Array.isArray(source.blocks) ? source.blocks : [])
    .map((item) => ({
      id: item.id,
      start: item.start,
      end: item.end,
      text: typeof item.text === "string" ? item.text.trim() : "",
    }))
    .filter((item) => item.text !== "");
  return {
    priorities,
    blocks,
    wentWell: typeof source.wentWell === "string" ? source.wentWell.trim() : "",
    changeTomorrow:
      typeof source.changeTomorrow === "string"
        ? source.changeTomorrow.trim()
        : "",
  };
}

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasExactKeys(object, keys) {
  const own = Object.keys(object);
  return (
    own.length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(object, key))
  );
}

const DAY_KEYS = ["priorities", "blocks", "wentWell", "changeTomorrow"];

export function validate(data) {
  if (!isPlainObject(data))
    throw Error("Daybreak data must be a JSON object.");
  if (!hasExactKeys(data, ["version", "days"]))
    throw Error("Daybreak data must contain only version and days.");
  if (data.version !== VERSION)
    throw Error(`Unsupported Daybreak data version: ${String(data.version)}.`);
  if (!isPlainObject(data.days))
    throw Error("Daybreak data must contain a days map.");

  const ids = new Set();
  const checkId = (id, where) => {
    if (typeof id !== "string" || !id.trim() || id.length > 100)
      throw Error(`${where} needs a valid id.`);
    if (ids.has(id)) throw Error(`${where} duplicates entry id "${id}".`);
    ids.add(id);
    return id;
  };

  const days = {};
  for (const [date, rawDay] of Object.entries(data.days)) {
    if (!isValidDate(date))
      throw Error(`Invalid date key in Daybreak data: "${date}".`);
    if (!isPlainObject(rawDay) || !hasExactKeys(rawDay, DAY_KEYS))
      throw Error(`Invalid record for ${date}.`);
    if (!Array.isArray(rawDay.priorities))
      throw Error(`Priorities for ${date} must be a list.`);
    if (rawDay.priorities.length > MAX_PRIORITIES)
      throw Error(`${date} has more than ${MAX_PRIORITIES} priorities.`);
    if (!Array.isArray(rawDay.blocks))
      throw Error(`Time blocks for ${date} must be a list.`);
    if (rawDay.blocks.length > MAX_BLOCKS)
      throw Error(`${date} has more than ${MAX_BLOCKS} time blocks.`);
    if (
      typeof rawDay.wentWell !== "string" ||
      rawDay.wentWell.length > MAX_NOTE_TEXT
    )
      throw Error(
        `"What went well?" on ${date} must be text up to ${MAX_NOTE_TEXT} characters.`,
      );
    if (
      typeof rawDay.changeTomorrow !== "string" ||
      rawDay.changeTomorrow.length > MAX_NOTE_TEXT
    )
      throw Error(
        `"What would I change tomorrow?" on ${date} must be text up to ${MAX_NOTE_TEXT} characters.`,
      );

    const priorities = rawDay.priorities.map((item, index) => {
      const where = `Priority ${index + 1} on ${date}`;
      if (!isPlainObject(item) || !hasExactKeys(item, ["id", "text", "done"]))
        throw Error(`${where} is malformed.`);
      const id = checkId(item.id, where);
      if (typeof item.text !== "string" || !item.text.trim())
        throw Error(`${where} needs text.`);
      const text = item.text.trim();
      if (text.length > MAX_PRIORITY_TEXT)
        throw Error(`${where} is longer than ${MAX_PRIORITY_TEXT} characters.`);
      if (typeof item.done !== "boolean")
        throw Error(`${where} needs a done state.`);
      return { id, text, done: item.done };
    });

    const blocks = rawDay.blocks.map((item, index) => {
      const where = `Time block ${index + 1} on ${date}`;
      if (
        !isPlainObject(item) ||
        !hasExactKeys(item, ["id", "start", "end", "text"])
      )
        throw Error(`${where} is malformed.`);
      const id = checkId(item.id, where);
      if (!isValidTime(item.start) || !isValidTime(item.end))
        throw Error(`${where} has an invalid start or end time.`);
      if (item.end <= item.start)
        throw Error(`${where} must end after it starts.`);
      if (typeof item.text !== "string" || !item.text.trim())
        throw Error(`${where} needs a label.`);
      const text = item.text.trim();
      if (text.length > MAX_BLOCK_TEXT)
        throw Error(`${where} is longer than ${MAX_BLOCK_TEXT} characters.`);
      return { id, start: item.start, end: item.end, text };
    });

    const day = {
      priorities,
      blocks,
      wentWell: rawDay.wentWell,
      changeTomorrow: rawDay.changeTomorrow,
    };
    if (!isEmptyDay(day)) days[date] = day;
  }

  return { version: VERSION, days };
}

export function parseBackup(text) {
  if (typeof text !== "string") throw Error("Backup must be JSON text.");
  const source = text.replace(/^\uFEFF/, "");
  if (!source.trim()) throw Error("Backup file is empty.");
  if (source.length > MAX_BACKUP_CHARS)
    throw Error("Backup file is too large.");
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw Error("Backup is not valid JSON.");
  }
  return validate(parsed);
}

export function serialize(data) {
  return `${JSON.stringify(validate(data), null, 2)}\n`;
}

export function withDay(data, date, rawDay) {
  if (!isValidDate(date)) throw Error("Invalid date.");
  const days = { ...data.days };
  const clean = cleanDay(rawDay);
  if (isEmptyDay(clean)) delete days[date];
  else days[date] = clean;
  return validate({ version: VERSION, days });
}

export function latestDate(days) {
  if (!isPlainObject(days)) return null;
  const dates = Object.keys(days).filter(isValidDate).sort();
  return dates.length ? dates.at(-1) : null;
}
