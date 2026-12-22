export const VERSION = 1;
export const STORAGE_KEY = "reading.v1";
export const STATUSES = ["want", "reading", "finished", "abandoned"];
export const STATUS_LABELS = {
  want: "Want to read",
  reading: "Reading",
  finished: "Finished",
  abandoned: "Abandoned",
};
export const FILTERS = ["reading", "finished", "want", "all"];
export const FILTER_LABELS = {
  reading: "Reading",
  finished: "Finished",
  want: "Want",
  all: "All",
};
export const LIMITS = { title: 200, author: 200, takeaway: 4000 };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP_RE =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const RANK = { reading: 0, finished: 1, want: 2, abandoned: 3 };

export function emptyData() {
  return { version: VERSION, books: [] };
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/** Local calendar date as YYYY-MM-DD (never UTC-sliced). */
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function isDateString(value) {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function isTimestamp(value) {
  if (typeof value !== "string") return false;
  const match = TIMESTAMP_RE.exec(value);
  if (!match) return false;
  if (!isDateString(match[1])) return false;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  return Number.isFinite(Date.parse(value));
}

export function isUUID(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

export function formatDate(value) {
  if (!isDateString(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fail(message) {
  throw Error(message);
}

/** Validate a complete data object, including uniqueness and date order. */
export function validate(data) {
  if (!isPlainObject(data)) fail("Reading Log data must be a JSON object.");
  if (data.version !== VERSION)
    fail("Unsupported Reading Log data version. Expected version 1.");
  if (!Array.isArray(data.books))
    fail("Reading Log data must include a list of books.");

  const ids = new Set();
  for (let index = 0; index < data.books.length; index += 1) {
    const number = index + 1;
    const book = data.books[index];
    if (!isPlainObject(book)) fail(`Book ${number} is not a valid record.`);
    if (!isUUID(book.id)) fail(`Book ${number} has an invalid ID.`);
    const id = book.id.toLowerCase();
    if (ids.has(id)) fail(`Book ${number} repeats another book's ID.`);
    ids.add(id);

    if (
      typeof book.title !== "string" ||
      !book.title.trim() ||
      book.title.length > LIMITS.title
    ) {
      fail(`Book ${number} needs a title (up to ${LIMITS.title} characters).`);
    }
    if (
      typeof book.author !== "string" ||
      book.author.length > LIMITS.author
    ) {
      fail(`Book ${number} has an invalid author.`);
    }
    if (!STATUSES.includes(book.status)) {
      fail(`Book ${number} has an unknown reading status.`);
    }
    if (
      typeof book.startedOn !== "string" ||
      (book.startedOn !== "" && !isDateString(book.startedOn))
    ) {
      fail(`Book ${number} has an invalid start date.`);
    }
    if (
      typeof book.finishedOn !== "string" ||
      (book.finishedOn !== "" && !isDateString(book.finishedOn))
    ) {
      fail(`Book ${number} has an invalid finish date.`);
    }
    if (
      book.startedOn &&
      book.finishedOn &&
      book.finishedOn < book.startedOn
    ) {
      fail(`Book ${number} is marked finished before it was started.`);
    }
    if (
      !Number.isInteger(book.rating) ||
      book.rating < 0 ||
      book.rating > 5
    ) {
      fail(`Book ${number} has an invalid rating.`);
    }
    if (
      typeof book.takeaway !== "string" ||
      book.takeaway.length > LIMITS.takeaway
    ) {
      fail(`Book ${number} has an invalid takeaway.`);
    }
    if (!isTimestamp(book.createdAt)) {
      fail(`Book ${number} has an invalid creation time.`);
    }
  }
  return data;
}

/**
 * Fill startedOn/finishedOn when a book moves to reading/finished and the
 * matching field is empty. Pass the previous status for edit transitions;
 * omit or pass null for a new book.
 */
export function applyStatusDates(book, today, previousStatus = null) {
  if (!isDateString(today)) fail("Invalid local date.");
  const next = { ...book };
  if (
    next.status === "reading" &&
    previousStatus !== "reading" &&
    !next.startedOn
  ) {
    next.startedOn = today;
  }
  if (
    next.status === "finished" &&
    previousStatus !== "finished" &&
    !next.finishedOn
  ) {
    next.finishedOn = today;
  }
  return next;
}

function normalizeFields(fields, today, previousStatus) {
  if (!isPlainObject(fields)) fail("Book details are missing.");
  const rawRating = fields.rating;
  const rating =
    rawRating === "" || rawRating === undefined || rawRating === null
      ? 0
      : Number(rawRating);
  return applyStatusDates(
    {
      title: typeof fields.title === "string" ? fields.title.trim() : "",
      author: typeof fields.author === "string" ? fields.author.trim() : "",
      status: fields.status,
      startedOn:
        typeof fields.startedOn === "string" ? fields.startedOn.trim() : "",
      finishedOn:
        typeof fields.finishedOn === "string" ? fields.finishedOn.trim() : "",
      rating,
      takeaway:
        typeof fields.takeaway === "string" ? fields.takeaway.trim() : "",
    },
    today,
    previousStatus,
  );
}

export function addBook(
  data,
  fields,
  { id, createdAt = new Date().toISOString(), today },
) {
  if (!isUUID(id)) fail("Book ID is invalid.");
  const book = {
    id,
    ...normalizeFields(fields, today, null),
    createdAt,
  };
  const next = { version: VERSION, books: [...data.books, book] };
  validate(next);
  return next;
}

export function editBook(data, id, fields, today) {
  const existing = data.books.find((book) => book.id === id);
  if (!existing) fail("Book not found.");
  const book = {
    id: existing.id,
    ...normalizeFields(fields, today, existing.status),
    createdAt: existing.createdAt,
  };
  return validate({
    version: VERSION,
    books: data.books.map((item) => (item.id === id ? book : item)),
  });
}

export function deleteBook(data, id) {
  if (!data.books.some((book) => book.id === id)) fail("Book not found.");
  return validate({
    version: VERSION,
    books: data.books.filter((book) => book.id !== id),
  });
}

export function rateBook(data, id, rating) {
  if (!Number.isInteger(rating) || rating < 0 || rating > 5)
    fail("Rating must be a whole number from 0 to 5.");
  if (!data.books.some((book) => book.id === id)) fail("Book not found.");
  return validate({
    version: VERSION,
    books: data.books.map((book) =>
      book.id === id ? { ...book, rating } : book,
    ),
  });
}

export function sortBooks(books) {
  return [...books].sort((a, b) => {
    const rank = (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9);
    if (rank) return rank;
    if (a.status === "finished") {
      const byFinish = (b.finishedOn || "").localeCompare(a.finishedOn || "");
      if (byFinish) return byFinish;
    }
    return (
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
    );
  });
}

export function filterBooks(books, filter) {
  if (!FILTERS.includes(filter)) fail("Unknown book filter.");
  const selected =
    filter === "all"
      ? books
      : books.filter((book) => book.status === filter);
  return sortBooks(selected);
}

export function defaultFilter(books) {
  return books.some((book) => book.status === "reading") ? "reading" : "all";
}

export function counts(books, today) {
  if (!isDateString(today)) fail("Invalid local date.");
  const year = today.slice(0, 4);
  const result = { reading: 0, finishedThisYear: 0, want: 0 };
  for (const book of books) {
    if (book.status === "reading") result.reading += 1;
    else if (book.status === "want") result.want += 1;
    else if (
      book.status === "finished" &&
      book.finishedOn &&
      book.finishedOn.startsWith(`${year}-`)
    ) {
      result.finishedThisYear += 1;
    }
  }
  return result;
}

export function serializeBackup(data) {
  validate(data);
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function parseBackup(text) {
  if (typeof text !== "string" || !text.trim())
    fail("That backup file is empty.");
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    fail("That file is not valid JSON.");
  }
  validate(parsed);
  return parsed;
}
