import test from "node:test";
import assert from "node:assert/strict";
import {
  KEY,
  MAX_BACKUP_CHARS,
  MAX_BLOCKS,
  MAX_BLOCK_TEXT,
  MAX_NOTE_TEXT,
  MAX_PRIORITIES,
  MAX_PRIORITY_TEXT,
  cleanDay,
  dateFromString,
  emptyDay,
  isEmptyDay,
  isValidDate,
  isValidTime,
  latestDate,
  localDateString,
  nextBlockRange,
  parseBackup,
  serialize,
  shiftDate,
  todayLocal,
  validate,
  withDay,
} from "./daybreak.js";

const day = (overrides = {}) => ({
  priorities: [],
  blocks: [],
  wentWell: "",
  changeTomorrow: "",
  ...overrides,
});

const sample = () => ({
  version: 1,
  days: {
    "2026-12-22": {
      priorities: [
        { id: "p1", text: "Write the plan", done: true },
        { id: "p2", text: "Walk at lunch", done: false },
      ],
      blocks: [
        { id: "b1", start: "09:00", end: "10:30", text: "Deep work" },
        { id: "b2", start: "13:00", end: "13:45", text: "Walk" },
      ],
      wentWell: "Started before checking messages.",
      changeTomorrow: "Leave the phone in the kitchen.",
    },
  },
});

test("storage key is versioned", () => {
  assert.equal(KEY, "daybreak.v1");
});

test("dates and times validate strictly", () => {
  assert.equal(isValidDate("2024-02-29"), true);
  assert.equal(isValidDate("2023-02-29"), false);
  assert.equal(isValidDate("2024-02-30"), false);
  assert.equal(isValidDate("2024-13-01"), false);
  assert.equal(isValidDate("2024-00-10"), false);
  assert.equal(isValidDate("2024-1-1"), false);
  assert.equal(isValidDate("0000-01-01"), false);
  assert.equal(isValidDate("2026-12-22"), true);
  assert.equal(isValidDate(20261222), false);

  assert.equal(isValidTime("00:00"), true);
  assert.equal(isValidTime("23:59"), true);
  assert.equal(isValidTime("24:00"), false);
  assert.equal(isValidTime("12:60"), false);
  assert.equal(isValidTime("9:00"), false);
  assert.equal(isValidTime("12:00:00"), false);
  assert.equal(isValidTime(null), false);
});

test("local calendar dates avoid UTC slicing", () => {
  assert.equal(localDateString(new Date(2024, 0, 1, 0, 30)), "2024-01-01");
  assert.equal(localDateString(new Date(2024, 11, 31, 23, 30)), "2024-12-31");
  assert.equal(todayLocal(new Date(2024, 6, 4, 12)), "2024-07-04");
  const date = dateFromString("2024-02-29");
  assert.equal(date.getFullYear(), 2024);
  assert.equal(date.getMonth(), 1);
  assert.equal(date.getDate(), 29);
  assert.equal(localDateString(date), "2024-02-29");
});

test("date navigation moves whole local days", () => {
  assert.equal(shiftDate("2024-02-28", 1), "2024-02-29");
  assert.equal(shiftDate("2024-02-29", 1), "2024-03-01");
  assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
  assert.equal(shiftDate("2025-03-01", -1), "2025-02-28");
  assert.equal(shiftDate("2025-12-31", 1), "2026-01-01");
  assert.equal(shiftDate("2026-01-01", -1), "2025-12-31");
  assert.equal(shiftDate("2024-03-31", 1), "2024-04-01");
  assert.equal(shiftDate("2024-10-27", 1), "2024-10-28");
  assert.throws(() => shiftDate("2024-02-30", 1), /Invalid date/);
});

test("new time blocks follow on from the last block", () => {
  assert.deepEqual(nextBlockRange([]), { start: "09:00", end: "10:00" });
  assert.deepEqual(nextBlockRange([{ end: "17:30" }]), {
    start: "17:30",
    end: "18:30",
  });
  assert.deepEqual(nextBlockRange([{ end: "23:30" }]), {
    start: "23:30",
    end: "23:59",
  });
  assert.deepEqual(nextBlockRange([{ end: "23:59" }]), {
    start: "09:00",
    end: "10:00",
  });
  assert.deepEqual(nextBlockRange([{ end: "nope" }]), {
    start: "09:00",
    end: "10:00",
  });
});

test("empty days are recognised before and after cleaning", () => {
  assert.equal(isEmptyDay(emptyDay()), true);
  assert.equal(isEmptyDay(null), true);
  assert.equal(isEmptyDay(day({ wentWell: "  \n " })), true);
  assert.equal(
    isEmptyDay(
      day({
        priorities: [{ id: "p1", text: "  ", done: true }],
        blocks: [{ id: "b1", start: "09:00", end: "10:00", text: "" }],
      }),
    ),
    true,
  );
  assert.equal(isEmptyDay(day({ wentWell: "A small win" })), false);
  assert.equal(
    isEmptyDay(day({ priorities: [{ id: "p1", text: "Ship it", done: false }] })),
    false,
  );
});

test("cleaning drops blank rows and trims text", () => {
  const cleaned = cleanDay(
    day({
      priorities: [
        { id: "p1", text: "  Ship it  ", done: 1 },
        { id: "p2", text: "   ", done: true },
      ],
      blocks: [
        { id: "b1", start: "09:00", end: "10:00", text: "  Deep work " },
        { id: "b2", start: "bad", end: "bad", text: "   " },
      ],
      wentWell: "  Good day \n",
      changeTomorrow: "  Less email  ",
    }),
  );
  assert.deepEqual(cleaned, {
    priorities: [{ id: "p1", text: "Ship it", done: true }],
    blocks: [{ id: "b1", start: "09:00", end: "10:00", text: "Deep work" }],
    wentWell: "Good day",
    changeTomorrow: "Less email",
  });
  assert.equal(cleanDay(undefined).wentWell, "");
});

test("validate accepts a full backup and returns a normalised copy", () => {
  const input = sample();
  input.days["2026-12-22"].priorities[0].text = "  Write the plan  ";
  const result = validate(input);
  assert.deepEqual(result, {
    version: 1,
    days: {
      "2026-12-22": {
        ...input.days["2026-12-22"],
        priorities: [
          { id: "p1", text: "Write the plan", done: true },
          { id: "p2", text: "Walk at lunch", done: false },
        ],
      },
    },
  });
  assert.notEqual(result, input);
  assert.notEqual(result.days, input.days);
});

test("validate drops empty day records", () => {
  const input = {
    version: 1,
    days: {
      "2026-12-22": day(),
      "2026-12-23": day({ wentWell: "  " }),
      "2026-12-24": day({ changeTomorrow: "Call earlier" }),
    },
  };
  const result = validate(input);
  assert.deepEqual(Object.keys(result.days), ["2026-12-24"]);
  assert.equal(result.days["2026-12-24"].changeTomorrow, "Call earlier");
});

test("validate rejects malformed shapes", () => {
  const bad = [
    [null, /JSON object/],
    [[], /JSON object/],
    ["{}", /JSON object/],
    [{ version: 2, days: {} }, /version/],
    [{ version: 1 }, /version and days/],
    [{ version: 1, days: {}, extra: true }, /version and days/],
    [{ version: 1, days: [] }, /days map/],
    [{ version: 1, days: { "2026-02-30": day() } }, /Invalid date/],
    [
      {
        version: 1,
        days: JSON.parse(
          '{"__proto__":{"priorities":[],"blocks":[],"wentWell":"","changeTomorrow":""}}',
        ),
      },
      /Invalid date/,
    ],
    [{ version: 1, days: { "2026-12-22": [] } }, /Invalid record/],
    [{ version: 1, days: { "2026-12-22": { priorities: [], blocks: [] } } }, /Invalid record/],
    [
      {
        version: 1,
        days: { "2026-12-22": { ...day(), extra: 1 } },
      },
      /Invalid record/,
    ],
  ];
  for (const [input, pattern] of bad) {
    assert.throws(() => validate(input), pattern);
  }
});

test("validate enforces priority rules", () => {
  const withPriorities = (priorities) => ({
    version: 1,
    days: { "2026-12-22": day({ priorities }) },
  });
  assert.doesNotThrow(() =>
    validate(
      withPriorities(
        Array.from({ length: MAX_PRIORITIES }, (_, i) => ({
          id: `p${i}`,
          text: `Priority ${i}`,
          done: false,
        })),
      ),
    ),
  );
  assert.throws(
    () =>
      validate(
        withPriorities(
          Array.from({ length: MAX_PRIORITIES + 1 }, (_, i) => ({
            id: `p${i}`,
            text: `Priority ${i}`,
            done: false,
          })),
        ),
      ),
    /more than 3 priorities/,
  );
  const badPriorities = [
    [[{ id: "p1", text: "", done: false }], /needs text/],
    [[{ id: "p1", text: "   ", done: false }], /needs text/],
    [[{ id: "p1", text: 42, done: false }], /needs text/],
    [
      [{ id: "p1", text: "x".repeat(MAX_PRIORITY_TEXT + 1), done: false }],
      /longer/,
    ],
    [[{ id: "p1", text: "Ok", done: "yes" }], /done state/],
    [[{ id: "", text: "Ok", done: false }], /valid id/],
    [[{ id: "p1", text: "Ok" }], /malformed/],
    [[{ id: "p1", text: "Ok", done: false, extra: 1 }], /malformed/],
    [
      [
        { id: "same", text: "One", done: false },
        { id: "same", text: "Two", done: false },
      ],
      /duplicates/,
    ],
  ];
  for (const [priorities, pattern] of badPriorities) {
    assert.throws(() => validate(withPriorities(priorities)), pattern);
  }
});

test("validate enforces time block rules", () => {
  const withBlocks = (blocks) => ({
    version: 1,
    days: { "2026-12-22": day({ blocks }) },
  });
  const block = (overrides = {}) => ({
    id: "b1",
    start: "09:00",
    end: "10:00",
    text: "Deep work",
    ...overrides,
  });
  assert.doesNotThrow(() => validate(withBlocks([block()])));
  assert.throws(
    () => validate(withBlocks([block({ start: "24:00" })])),
    /invalid start or end/,
  );
  assert.throws(
    () => validate(withBlocks([block({ end: "9:00" })])),
    /invalid start or end/,
  );
  assert.throws(
    () => validate(withBlocks([block({ start: "10:00", end: "10:00" })])),
    /end after it starts/,
  );
  assert.throws(
    () => validate(withBlocks([block({ start: "10:00", end: "09:00" })])),
    /end after it starts/,
  );
  assert.throws(
    () => validate(withBlocks([block({ text: "  " })])),
    /needs a label/,
  );
  assert.throws(
    () => validate(withBlocks([block({ text: "x".repeat(MAX_BLOCK_TEXT + 1) })])),
    /longer/,
  );
  assert.throws(
    () => validate(withBlocks([block({ extra: true })])),
    /malformed/,
  );
  assert.throws(
    () =>
      validate(
        withBlocks(
          Array.from({ length: MAX_BLOCKS + 1 }, (_, i) => ({
            ...block(),
            id: `b${i}`,
            start: "09:00",
            end: "10:00",
          })),
        ),
      ),
    /more than 48 time blocks/,
  );
});

test("validate enforces evening notes and unique ids across days", () => {
  const badNotes = [
    day({ wentWell: 42 }),
    day({ wentWell: "x".repeat(MAX_NOTE_TEXT + 1) }),
    day({ changeTomorrow: ["nope"] }),
    day({ changeTomorrow: "x".repeat(MAX_NOTE_TEXT + 1) }),
  ];
  for (const record of badNotes) {
    assert.throws(
      () => validate({ version: 1, days: { "2026-12-22": record } }),
      /must be text/,
    );
  }
  assert.throws(
    () =>
      validate({
        version: 1,
        days: {
          "2026-12-22": day({ priorities: [{ id: "same", text: "One", done: false }] }),
          "2026-12-23": day({ blocks: [{ id: "same", start: "09:00", end: "10:00", text: "Two" }] }),
        },
      }),
    /duplicates/,
  );
});

test("withDay saves changes and deletes days that become empty", () => {
  const original = validate(sample());
  const added = withDay(original, "2026-12-23", {
    priorities: [{ id: "p3", text: "Rest", done: false }],
    blocks: [],
    wentWell: "",
    changeTomorrow: "",
  });
  assert.equal(Object.keys(added.days).length, 2);
  assert.equal(original.days["2026-12-23"], undefined);

  const cleared = withDay(added, "2026-12-23", {
    priorities: [{ id: "p3", text: "   ", done: false }],
    blocks: [{ id: "b3", start: "bad", end: "bad", text: "  " }],
    wentWell: " ",
    changeTomorrow: "\n",
  });
  assert.equal(cleared.days["2026-12-23"], undefined);
  assert.equal(Object.keys(cleared.days).length, 1);

  assert.throws(
    () =>
      withDay(original, "2026-12-23", {
        priorities: [],
        blocks: [{ id: "b3", start: "11:00", end: "10:00", text: "Oops" }],
        wentWell: "",
        changeTomorrow: "",
      }),
    /end after it starts/,
  );
  assert.throws(() => withDay(original, "2026-02-30", day()), /Invalid date/);
});

test("backup parsing accepts valid JSON with an optional BOM", () => {
  const input = sample();
  assert.deepEqual(parseBackup(JSON.stringify(input)), validate(input));
  assert.deepEqual(parseBackup(`\uFEFF${JSON.stringify(input)}`), validate(input));
  assert.deepEqual(parseBackup(serialize(input)), validate(input));
});

test("backup parsing rejects malformed or oversized input", () => {
  assert.throws(() => parseBackup(""), /empty/i);
  assert.throws(() => parseBackup("   \n"), /empty/i);
  assert.throws(() => parseBackup("{nope"), /not valid JSON/);
  assert.throws(() => parseBackup(42), /JSON text/);
  assert.throws(
    () => parseBackup("a".repeat(MAX_BACKUP_CHARS + 1)),
    /too large/,
  );
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({
          version: 1,
          days: {
            "2026-12-22": day({
              blocks: [{ id: "b1", start: "22:00", end: "21:00", text: "Backwards" }],
            }),
          },
        }),
      ),
    /end after it starts/,
  );
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({
          version: 1,
          days: {
            "2026-12-22": day({
              priorities: [{ id: "p1", text: "One", done: false }],
              blocks: [{ id: "p1", start: "09:00", end: "10:00", text: "One" }],
            }),
          },
        }),
      ),
    /duplicates/,
  );
  assert.throws(() => parseBackup(JSON.stringify({ ...sample(), version: 2 })), /version/);
});

test("latestDate picks the newest valid day", () => {
  assert.equal(latestDate({}), null);
  assert.equal(latestDate(null), null);
  assert.equal(
    latestDate({ "2026-12-21": {}, "2026-12-23": {}, "2026-12-22": {} }),
    "2026-12-23",
  );
  assert.equal(latestDate({ nope: {}, "2026-02-30": {} }), null);
});
