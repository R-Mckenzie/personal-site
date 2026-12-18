import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  budgets,
  pending,
  planTotals,
  totals,
  validate,
} from "../static/apps/canny/ledger.js";
const month = "2024-01";
const date = month + "-31";
const entries = [
  { date, kind: "Income", amount: 250000 },
  { date, kind: "Expense", amount: 1001, category: "Food" },
  { date, kind: "Repayment", amount: 78500, capital: 30000, link: "loan" },
  { date, kind: "Deposit", amount: 40000, link: "pot" },
  { date, kind: "Withdrawal", amount: 5000, link: "pot" },
  { date: "2024-02-01", kind: "Expense", category: "Food", amount: 700 },
];
test("Only capital reduces debt, and savings transfers affect available cash separately", () => {
  const t = totals(entries, month);
  assert.equal(t.spending, 79501);
  assert.equal(t.saved, 35000);
  assert.equal(t.available, 135499);
  assert.equal(
    balance({ entries }, { id: "loan", opening: 12450000 }),
    12420000,
  );
  assert.equal(balance({ entries }, { id: "pot", opening: 0 }), 35000);
});
test("Recurring entries clamp to month end and confirmation clears the reminder", () => {
  const original = { date, id: "a", repeat: true };
  const [feb] = pending([original], "2024-02");
  assert.equal(feb.date, "2024-02-29");
  assert.deepEqual(pending([original, feb], "2024-02"), []);
  assert.equal(pending([original, feb], "2024-03")[0].date, "2024-03-31");
});
test("Limits carry forward, spending resets, stopping a limit preserves history", () => {
  const data = {
    entries,
    limits: [
      { month, category: "Food", amount: 5000 },
      { month: "2024-03", category: "Food", amount: 0 },
    ],
  };
  assert.equal(budgets(data, month)[0].spent, 1001);
  assert.equal(budgets(data, "2024-02")[0].spent, 700);
  assert.deepEqual(budgets(data, "2024-03"), []);
});
test("Reject incomplete backup records", () => {
  assert.throws(() => validate({ version: 1, entries, limits: [], items: [] }));
});

test("An undated plan balances income and expenses to the penny", () => {
  const plan = [
    { kind: "Income", amount: 10000 },
    { kind: "Income", amount: 1001 },
    { kind: "Expense", amount: 10000 },
  ];
  assert.deepEqual(planTotals(plan), { income: 11001, expenses: 10000, net: 1001 });
  plan.push({ kind: "Expense", amount: 1001 });
  assert.equal(planTotals(plan).net, 0);
  plan.pop();
  plan.shift();
  assert.equal(planTotals(plan).net, -8999);
});
test("Accept old backups and validate plan items on restore", () => {
  const data = { version: 1, entries: [], limits: [], items: [] };
  validate(data);
  const line = { id: crypto.randomUUID(), kind: "Income", name: "Pay", amount: 120000 };
  validate({ ...data, plan: [line] });
  for (const change of [{ kind: "Deposit" }, { amount: -1 }, { name: " " }])
    assert.throws(() => validate({ ...data, plan: [{ ...line, ...change }] }));
});
