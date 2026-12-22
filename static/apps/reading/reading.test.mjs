import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  STATUSES,
  FILTERS,
  STORAGE_KEY,
  emptyData,
  localDate,
  isDateString,
  isTimestamp,
  isUUID,
  formatDate,
  validate,
  applyStatusDates,
  addBook,
  editBook,
  deleteBook,
  rateBook,
  sortBooks,
  filterBooks,
  defaultFilter,
  counts,
  serializeBackup,
  parseBackup,
} from "./reading.js";

const TODAY = "2026-06-15";

function book(overrides = {}) {
  return {
    id: randomUUID(),
    title: "A Book",
    author: "An Author",
    status: "want",
    startedOn: "",
    finishedOn: "",
    rating: 0,
    takeaway: "",
    createdAt: "2026-01-01T10:00:00.000Z",
    ...overrides,
  };
}

function dataWith(books) {
  return { version: 1, books };
}

function fields(overrides = {}) {
  return {
    title: "A Book",
    author: "An Author",
    status: "want",
    startedOn: "",
    finishedOn: "",
    rating: 0,
    takeaway: "",
    ...overrides,
  };
}

test("constants and empty data", () => {
  assert.deepEqual(STATUSES, ["want", "reading", "finished", "abandoned"]);
  assert.deepEqual(FILTERS, ["reading", "finished", "want", "all"]);
  assert.equal(STORAGE_KEY, "reading.v1");
  assert.deepEqual(emptyData(), { version: 1, books: [] });
});

test("local dates use local calendar components, not UTC slicing", () => {
  const late = new Date(2026, 0, 1, 23, 30, 0);
  assert.equal(localDate(late), "2026-01-01");
  const early = new Date(2026, 11, 31, 0, 5, 0);
  assert.equal(localDate(early), "2026-12-31");
});

test("date string and timestamp validation", () => {
  assert.equal(isDateString("2026-02-28"), true);
  assert.equal(isDateString("2024-02-29"), true);
  assert.equal(isDateString("2026-02-29"), false);
  assert.equal(isDateString("2026-13-01"), false);
  assert.equal(isDateString("2026-00-10"), false);
  assert.equal(isDateString("2026-1-1"), false);
  assert.equal(isDateString("0001-01-01"), false);
  assert.equal(isDateString(20260101), false);

  assert.equal(isTimestamp("2026-01-01T10:00:00.000Z"), true);
  assert.equal(isTimestamp("2026-01-01T23:59:59Z"), true);
  assert.equal(isTimestamp("2026-02-30T10:00:00Z"), false);
  assert.equal(isTimestamp("2026-01-01T24:00:00Z"), false);
  assert.equal(isTimestamp("2026-01-01"), false);
  assert.equal(isTimestamp("2026-01-01T10:00:00+01:00"), false);
  assert.equal(isTimestamp(123), false);
});

test("UUID validation is format-based", () => {
  assert.equal(isUUID(randomUUID()), true);
  assert.equal(isUUID(randomUUID().toUpperCase()), true);
  assert.equal(isUUID("not-a-uuid"), false);
  assert.equal(isUUID("12345678-1234-1234-1234-12345678901"), false);
  assert.equal(isUUID(null), false);
});

test("formatDate formats calendar dates in en-GB", () => {
  assert.equal(formatDate("2026-06-15"), "15 Jun 2026");
  assert.equal(formatDate("not-a-date"), "");
});

test("validate accepts valid data", () => {
  const data = dataWith([
    book({ status: "reading", startedOn: "2026-06-01", rating: 4 }),
    book({
      status: "finished",
      startedOn: "2026-05-01",
      finishedOn: "2026-05-20",
      rating: 5,
      takeaway: "Great",
    }),
    book({ status: "abandoned" }),
  ]);
  assert.equal(validate(data), data);
});

test("validate rejects structural and field errors", () => {
  assert.throws(() => validate(null), /JSON object/i);
  assert.throws(() => validate([]), /JSON object/i);
  assert.throws(() => validate({ version: 2, books: [] }), /version/i);
  assert.throws(() => validate({ version: 1 }), /list of books/i);
  assert.throws(() => validate({ version: 1, books: "nope" }), /list of books/i);
  assert.throws(() => validate(dataWith([null])), /not a valid record/i);
  assert.throws(() => validate(dataWith([book({ title: "   " })])), /title/i);
  assert.throws(() => validate(dataWith([book({ title: "x".repeat(201) })])), /title/i);
  assert.throws(() => validate(dataWith([book({ author: 4 })])), /author/i);
  assert.throws(() => validate(dataWith([book({ status: "paused" })])), /status/i);
  assert.throws(() => validate(dataWith([book({ rating: 6 })])), /rating/i);
  assert.throws(() => validate(dataWith([book({ rating: 3.5 })])), /rating/i);
  assert.throws(() => validate(dataWith([book({ rating: "3" })])), /rating/i);
  assert.throws(() => validate(dataWith([book({ takeaway: 5 })])), /takeaway/i);
  assert.throws(() => validate(dataWith([book({ startedOn: "2026-02-30" })])), /start date/i);
  assert.throws(() => validate(dataWith([book({ finishedOn: "15/06/2026" })])), /finish date/i);
  assert.throws(() => validate(dataWith([book({ createdAt: "yesterday" })])), /creation time/i);
});

test("validate rejects bad or duplicate IDs", () => {
  assert.throws(
    () => validate(dataWith([book({ id: "abc" })])),
    /invalid ID/i,
  );
  const id = randomUUID();
  assert.throws(
    () => validate(dataWith([book({ id }), book({ id })])),
    /repeats/i,
  );
  assert.throws(
    () => validate(dataWith([book({ id }), book({ id: id.toUpperCase() })])),
    /repeats/i,
  );
});

test("validate rejects finishedOn before startedOn", () => {
  assert.throws(
    () =>
      validate(
        dataWith([
          book({
            status: "finished",
            startedOn: "2026-06-10",
            finishedOn: "2026-06-09",
          }),
        ]),
      ),
    /before it was started/i,
  );
  assert.doesNotThrow(() =>
    validate(
      dataWith([
        book({
          status: "finished",
          startedOn: "2026-06-10",
          finishedOn: "2026-06-10",
        }),
      ]),
    ),
  );
});

test("applyStatusDates fills dates only on transitions to reading/finished", () => {
  assert.deepEqual(
    applyStatusDates(
      { status: "reading", startedOn: "", finishedOn: "" },
      TODAY,
      "want",
    ),
    { status: "reading", startedOn: TODAY, finishedOn: "" },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "finished", startedOn: "", finishedOn: "" },
      TODAY,
      "reading",
    ),
    { status: "finished", startedOn: "", finishedOn: TODAY },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "reading", startedOn: "", finishedOn: "" },
      TODAY,
      null,
    ),
    { status: "reading", startedOn: TODAY, finishedOn: "" },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "reading", startedOn: "2026-01-02", finishedOn: "" },
      TODAY,
      "want",
    ),
    { status: "reading", startedOn: "2026-01-02", finishedOn: "" },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "finished", startedOn: "2026-01-02", finishedOn: "2026-01-03" },
      TODAY,
      "reading",
    ),
    { status: "finished", startedOn: "2026-01-02", finishedOn: "2026-01-03" },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "reading", startedOn: "", finishedOn: "" },
      TODAY,
      "reading",
    ),
    { status: "reading", startedOn: "", finishedOn: "" },
  );
  assert.deepEqual(
    applyStatusDates(
      { status: "want", startedOn: "", finishedOn: "" },
      TODAY,
      "reading",
    ),
    { status: "want", startedOn: "", finishedOn: "" },
  );
  assert.throws(
    () => applyStatusDates({ status: "reading", startedOn: "", finishedOn: "" }, "bad"),
    /Invalid local date/i,
  );
});

test("addBook validates, normalizes and preserves input", () => {
  const id = randomUUID();
  const start = emptyData();
  const next = addBook(
    start,
    fields({
      title: "  Dune  ",
      author: "  Frank Herbert ",
      status: "reading",
      rating: "4",
      takeaway: "  Spice.  ",
    }),
    { id, createdAt: "2026-06-15T12:00:00.000Z", today: TODAY },
  );
  assert.equal(start.books.length, 0);
  assert.deepEqual(next.books, [
    {
      id,
      title: "Dune",
      author: "Frank Herbert",
      status: "reading",
      startedOn: TODAY,
      finishedOn: "",
      rating: 4,
      takeaway: "Spice.",
      createdAt: "2026-06-15T12:00:00.000Z",
    },
  ]);
  assert.throws(
    () => addBook(start, fields({ title: "" }), { id: randomUUID(), today: TODAY }),
    /title/i,
  );
  assert.throws(
    () =>
      addBook(
        start,
        fields({
          status: "finished",
          startedOn: "2026-06-10",
          finishedOn: "2026-06-01",
        }),
        { id: randomUUID(), today: TODAY },
      ),
    /before it was started/i,
  );
  assert.throws(
    () => addBook(start, fields(), { id: "bad-id", today: TODAY }),
    /ID is invalid/i,
  );
});

test("editBook preserves id/createdAt and auto-fills on status transition", () => {
  const id = randomUUID();
  const createdAt = "2026-01-01T10:00:00.000Z";
  const data = dataWith([book({ id, createdAt, status: "want" })]);
  const next = editBook(
    data,
    id,
    fields({ title: "Renamed", status: "reading" }),
    TODAY,
  );
  assert.equal(next.books[0].id, id);
  assert.equal(next.books[0].createdAt, createdAt);
  assert.equal(next.books[0].title, "Renamed");
  assert.equal(next.books[0].startedOn, TODAY);
  assert.equal(next.books[0].finishedOn, "");

  const finished = editBook(
    next,
    id,
    fields({ title: "Renamed", status: "finished", startedOn: TODAY }),
    "2026-06-20",
  );
  assert.equal(finished.books[0].finishedOn, "2026-06-20");

  const unchanged = editBook(
    dataWith([book({ id, status: "reading", startedOn: "" })]),
    id,
    fields({ status: "reading" }),
    TODAY,
  );
  assert.equal(unchanged.books[0].startedOn, "");

  assert.throws(
    () => editBook(data, randomUUID(), fields(), TODAY),
    /not found/i,
  );
});

test("deleteBook removes one book and rejects missing ids", () => {
  const keep = book({ title: "Keep" });
  const remove = book({ title: "Remove" });
  const data = dataWith([keep, remove]);
  const next = deleteBook(data, remove.id);
  assert.deepEqual(next.books, [keep]);
  assert.equal(data.books.length, 2);
  assert.throws(() => deleteBook(data, randomUUID()), /not found/i);
});

test("rateBook sets and clears ratings with validation", () => {
  const id = randomUUID();
  const data = dataWith([book({ id, rating: 0 })]);
  assert.equal(rateBook(data, id, 5).books[0].rating, 5);
  assert.equal(rateBook(rateBook(data, id, 3), id, 0).books[0].rating, 0);
  assert.throws(() => rateBook(data, id, 6), /Rating/i);
  assert.throws(() => rateBook(data, id, 2.5), /Rating/i);
  assert.throws(() => rateBook(data, randomUUID(), 2), /not found/i);
});

test("sortBooks orders reading, finished desc, want by creation, abandoned", () => {
  const sorted = sortBooks([
    book({ title: "want-new", status: "want", createdAt: "2026-03-01T00:00:00.000Z" }),
    book({ id: "b0000000-0000-4000-8000-000000000001", title: "finished-old", status: "finished", finishedOn: "2025-01-01" }),
    book({ title: "abandoned", status: "abandoned", createdAt: "2026-01-01T00:00:00.000Z" }),
    book({ title: "reading", status: "reading", createdAt: "2026-05-01T00:00:00.000Z" }),
    book({ id: "b0000000-0000-4000-8000-000000000002", title: "want-old", status: "want", createdAt: "2026-01-01T00:00:00.000Z" }),
    book({ id: "b0000000-0000-4000-8000-000000000003", title: "finished-new", status: "finished", finishedOn: "2026-02-01" }),
    book({ id: "b0000000-0000-4000-8000-000000000004", title: "finished-undated", status: "finished", finishedOn: "" }),
  ]);
  assert.deepEqual(
    sorted.map((item) => item.title),
    [
      "reading",
      "finished-new",
      "finished-old",
      "finished-undated",
      "want-old",
      "want-new",
      "abandoned",
    ],
  );
  assert.deepEqual(
    sortBooks([
      book({ title: "new", status: "want", createdAt: "2026-03-01T00:00:00.000Z" }),
      book({ title: "old", status: "want", createdAt: "2026-01-01T00:00:00.000Z" }),
    ]).map((item) => item.title),
    ["old", "new"],
  );
  assert.doesNotThrow(() => sortBooks([book({ id: "b0000000-0000-4000-8000-000000000005" })]));
});

test("filterBooks maps filters and sorts results", () => {
  const books = [
    book({ title: "read", status: "reading" }),
    book({ title: "done", status: "finished", finishedOn: "2026-01-01" }),
    book({ title: "wish", status: "want" }),
    book({ title: "dropped", status: "abandoned" }),
  ];
  assert.deepEqual(filterBooks(books, "reading").map((b) => b.title), ["read"]);
  assert.deepEqual(filterBooks(books, "finished").map((b) => b.title), ["done"]);
  assert.deepEqual(filterBooks(books, "want").map((b) => b.title), ["wish"]);
  assert.deepEqual(
    filterBooks(books, "all").map((b) => b.title),
    ["read", "done", "wish", "dropped"],
  );
  assert.throws(() => filterBooks(books, "unknown"), /Unknown book filter/i);
});

test("defaultFilter chooses Reading when reading books exist, else All", () => {
  assert.equal(defaultFilter([]), "all");
  assert.equal(defaultFilter([book({ status: "want" })]), "all");
  assert.equal(
    defaultFilter([book({ status: "want" }), book({ status: "reading" })]),
    "reading",
  );
  assert.equal(defaultFilter([book({ status: "finished" })]), "all");
});

test("counts computes overview stats for the local year", () => {
  const books = [
    book({ status: "reading" }),
    book({ status: "reading" }),
    book({ status: "want" }),
    book({ status: "finished", finishedOn: "2026-01-02" }),
    book({ status: "finished", finishedOn: "2026-12-31" }),
    book({ status: "finished", finishedOn: "2025-12-31" }),
    book({ status: "finished", finishedOn: "" }),
    book({ status: "abandoned" }),
  ];
  assert.deepEqual(counts(books, TODAY), {
    reading: 2,
    finishedThisYear: 2,
    want: 1,
  });
  assert.throws(() => counts(books, "15/06/2026"), /Invalid local date/i);
});

test("serializeBackup and parseBackup round-trip and reject bad input", () => {
  const data = dataWith([
    book({ status: "finished", finishedOn: "2026-06-01", rating: 5 }),
  ]);
  const text = serializeBackup(data);
  assert.match(text, /\n$/);
  assert.deepEqual(parseBackup(text), data);
  assert.throws(() => parseBackup(""), /empty/i);
  assert.throws(() => parseBackup("{" ), /not valid JSON/i);
  assert.throws(() => parseBackup("[]"), /JSON object/i);
  assert.throws(
    () => parseBackup(JSON.stringify({ version: 1, books: [book({ status: "lost" })] })),
    /status/i,
  );
  assert.throws(() => serializeBackup({ version: 9, books: [] }), /version/i);
});
