import assert from "node:assert/strict";
import test from "node:test";
import {
  localDate,
  isValidDate,
  addDays,
  dayOfWeek,
  toggleDate,
  currentStreak,
  bestStreak,
  heatmapWeeks,
  validateData,
} from "./habits.js";

const ID1 = "123e4567-e89b-42d3-a456-426614174000";
const ID2 = "223e4567-e89b-42d3-a456-426614174001";

test("localDate uses local calendar components, not UTC slicing", () => {
  // In America/New_York this instant is 1 Jan local but 2 Jan in UTC.
  const instant = new Date(2026, 0, 1, 20, 30);
  assert.equal(localDate(instant), "2026-01-01");
  const end = new Date(2026, 11, 31, 23, 59, 59);
  assert.equal(localDate(end), "2026-12-31");
});

test("isValidDate checks real calendar dates including leap years", () => {
  for (const value of [
    "2024-02-29",
    "2000-02-29",
    "2026-12-31",
    "2026-01-01",
  ])
    assert.equal(isValidDate(value), true, value);
  for (const value of [
    "2025-02-29",
    "1900-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-1-01",
    "2026-01-1",
    "2026-01-01T00:00",
    "",
    null,
    20260101,
  ])
    assert.equal(isValidDate(value), false, String(value));
});

test("date arithmetic is calendar based and DST safe", () => {
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2024-02-29", 1), "2024-03-01");
  assert.equal(addDays("2025-12-31", 1), "2026-01-01");
  assert.equal(addDays("2026-03-08", 1), "2026-03-09");
  assert.equal(addDays("2026-11-01", 1), "2026-11-02");
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(addDays("2026-01-01", 0), "2026-01-01");
  assert.equal(dayOfWeek("2026-12-21"), 1); // Monday
  assert.equal(dayOfWeek("2026-12-27"), 0); // Sunday
});

test("toggleDate adds, removes and keeps dates sorted and unique", () => {
  assert.deepEqual(toggleDate([], "2026-12-22"), ["2026-12-22"]);
  assert.deepEqual(toggleDate(["2026-12-20", "2026-12-22"], "2026-12-21"), [
    "2026-12-20",
    "2026-12-21",
    "2026-12-22",
  ]);
  assert.deepEqual(toggleDate(["2026-12-20", "2026-12-21"], "2026-12-21"), [
    "2026-12-20",
  ]);
  assert.throws(() => toggleDate([], "2026-02-30"));
});

test("currentStreak ends today or yesterday when today is unchecked", () => {
  const today = "2026-12-22";
  assert.equal(currentStreak([], today), 0);
  assert.equal(currentStreak(["2026-12-19"], today), 0);
  assert.equal(currentStreak(["2026-12-22"], today), 1);
  assert.equal(
    currentStreak(["2026-12-20", "2026-12-21", "2026-12-22"], today),
    3,
  );
  // Today not checked yet: streak ending yesterday still counts.
  assert.equal(
    currentStreak(["2026-12-19", "2026-12-20", "2026-12-21"], today),
    3,
  );
  assert.equal(currentStreak(["2026-12-21"], today), 1);
  // A gap before yesterday breaks the current streak.
  assert.equal(
    currentStreak(["2026-12-18", "2026-12-19", "2026-12-20"], today),
    0,
  );
  // Unsorted input and dates across month/year boundaries.
  assert.equal(
    currentStreak(["2026-01-03", "2025-12-31", "2026-01-01", "2026-01-02"], "2026-01-03"),
    4,
  );
  assert.equal(currentStreak(["2025-12-31", "2026-01-01"], "2026-01-02"), 2);
});

test("bestStreak finds the longest run across all dates", () => {
  assert.equal(bestStreak([]), 0);
  assert.equal(bestStreak(["2026-01-01"]), 1);
  assert.equal(
    bestStreak([
      "2026-01-10",
      "2026-01-01",
      "2026-01-03",
      "2026-01-02",
      "2026-01-04",
      "2026-01-08",
      "2026-01-09",
      "2026-01-01",
    ]),
    4,
  );
  assert.equal(bestStreak(["2025-12-31", "2026-01-01", "2026-01-02"]), 3);
  assert.equal(bestStreak(["2024-02-28", "2024-02-29", "2024-03-01"]), 3);
});

test("heatmapWeeks returns 12 Monday-start weeks ending with today", () => {
  const today = "2026-12-22"; // Tuesday
  const weeks = heatmapWeeks(today, 12);
  assert.equal(weeks.length, 12);
  assert.equal(weeks.flat().length, 84);
  assert.equal(weeks[0][0].date, "2026-10-05");
  assert.equal(dayOfWeek(weeks[0][0].date), 1);
  assert.equal(weeks[11][0].date, "2026-12-21");
  assert.equal(weeks[11][1].date, "2026-12-22");
  assert.equal(weeks[11][1].future, false);
  assert.equal(weeks[11][2].future, true);
  assert.equal(weeks[11][6].future, true);
  assert.equal(weeks[10][6].future, false);
  assert.equal(weeks.flat().filter((d) => d.future).length, 5);
  // Sunday edge: no future cells in the current week.
  const sunday = heatmapWeeks("2026-12-27", 12);
  assert.equal(sunday[11][6].date, "2026-12-27");
  assert.equal(sunday.flat().filter((d) => d.future).length, 0);
});

test("validateData accepts valid data and returns a normalized clone", () => {
  const input = {
    version: 1,
    habits: [
      { id: ID1, name: "Walk", createdOn: "2026-12-01", archived: false },
      { id: ID2, name: "Read", createdOn: "2024-02-29", archived: true },
    ],
    checks: {
      [ID1]: ["2026-12-20", "2026-12-21", "2026-12-22"],
      [ID2]: [],
    },
  };
  const result = validateData(input);
  assert.deepEqual(result, input);
  assert.notEqual(result, input);
  assert.notEqual(result.habits, input.habits);
  assert.notEqual(result.checks[ID1], input.checks[ID1]);
  assert.deepEqual(validateData({ version: 1, habits: [], checks: {} }), {
    version: 1,
    habits: [],
    checks: {},
  });
});

test("validateData rejects malformed or unsafe backups", () => {
  const base = () => ({
    version: 1,
    habits: [
      { id: ID1, name: "Walk", createdOn: "2026-12-01", archived: false },
    ],
    checks: { [ID1]: ["2026-12-20"] },
  });
  const invalid = (mutate, label) => {
    const input = base();
    mutate(input);
    assert.throws(() => validateData(input), Error, label);
  };

  for (const value of [
    null,
    undefined,
    [],
    "text",
    { version: 2, habits: [], checks: {} },
    { version: "1", habits: [], checks: {} },
    { habits: [], checks: {} },
    { version: 1, habits: {}, checks: {} },
    { version: 1, habits: [], checks: [] },
    { version: 1, habits: [] },
  ]) {
    assert.throws(() => validateData(value), Error, JSON.stringify(value));
  }

  invalid((d) => (d.habits[0].id = "not-a-uuid"), "bad uuid");
  invalid(
    (d) => {
      d.habits.push({ ...d.habits[0], id: ID1.toUpperCase() });
      d.checks[ID1.toUpperCase()] = [];
    },
    "duplicate uuid",
  );
  invalid((d) => (d.habits[0].name = ""), "empty name");
  invalid((d) => (d.habits[0].name = "   "), "blank name");
  invalid((d) => (d.habits[0].name = " Walk"), "leading space");
  invalid((d) => (d.habits[0].name = "Walk "), "trailing space");
  invalid((d) => (d.habits[0].name = "x".repeat(101)), "long name");
  invalid((d) => (d.habits[0].name = 42), "non-string name");
  invalid((d) => (d.habits[0].createdOn = "2026-02-30"), "bad createdOn");
  invalid((d) => (d.habits[0].archived = "false"), "non-boolean archived");
  invalid((d) => (d.habits[0] = null), "null habit");
  invalid((d) => (d.checks = []), "checks array");
  invalid((d) => (d.checks[ID1] = "2026-12-20"), "dates not array");
  invalid((d) => (d.checks[ID1] = ["2026-02-30"]), "bad check date");
  invalid(
    (d) => (d.checks[ID1] = ["2026-12-21", "2026-12-20"]),
    "unsorted dates",
  );
  invalid(
    (d) => (d.checks[ID1] = ["2026-12-20", "2026-12-20"]),
    "duplicate dates",
  );
  invalid((d) => (d.checks[ID2] = ["2026-12-20"]), "unknown habit key");
  invalid((d) => delete d.checks[ID1], "missing habit checks");
  invalid((d) => (d.checks[ID1] = ["2026-12-20", 5]), "non-string date");
});
