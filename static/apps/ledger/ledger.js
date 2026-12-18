export const kinds = [
  "Expense",
  "Income",
  "Repayment",
  "Deposit",
  "Withdrawal",
];
export const categories = [
  "Groceries",
  "Eating out",
  "Transport",
  "Bills",
  "Council tax",
  "Insurance",
  "Subscriptions",
  "Entertainment",
  "Mortgage",
  "Personal loan",
  "Other",
];
export function shift(month, n) {
  const d = new Date(month + "-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export function planTotals(plan) {
  let income = 0;
  let expenses = 0;
  for (const line of plan) {
    if (line.kind === "Income") income += line.amount;
    else expenses += line.amount;
  }
  return { income, expenses, net: income - expenses };
}
export function totals(entries, month) {
  const result = {
    Income: 0,
    Expense: 0,
    Repayment: 0,
    Deposit: 0,
    Withdrawal: 0,
  };
  for (const e of entries)
    if (e.date.startsWith(month)) result[e.kind] += e.amount;
  const spending = result.Expense + result.Repayment;
  const saved = result.Deposit - result.Withdrawal;
  return {
    ...result,
    spending,
    saved,
    available: result.Income - spending - saved,
  };
}
export function balance(data, item) {
  return data.entries.reduce(
    (sum, e) =>
      sum +
      (e.link !== item.id
        ? 0
        : e.kind === "Repayment"
          ? -e.capital
          : e.kind === "Deposit"
            ? e.amount
            : -e.amount),
    item.opening,
  );
}
export function pending(entries, month) {
  const confirmed = new Set(
    entries.filter((e) => e.date.startsWith(month)).map((e) => e.source),
  );
  const last = new Date(Date.parse(shift(month, 1) + "-01") - 86400000)
    .toISOString()
    .slice(0, 10);
  return entries
    .filter(
      (e) => e.repeat && e.date.slice(0, 7) < month && !confirmed.has(e.id),
    )
    .map((e) => {
      const date = month + e.date.slice(7);
      return {
        ...e,
        date: date > last ? last : date,
        source: e.id,
        id: "",
        repeat: false,
      };
    });
}
export function budgets(data, month) {
  const limits = new Map();
  for (const b of [...data.limits].sort((a, b) =>
    a.month.localeCompare(b.month),
  )) {
    if (b.month <= month) limits.set(b.category, b);
  }
  return [...limits.values()]
    .filter((b) => b.amount)
    .map((b) => ({
      ...b,
      spent: data.entries.reduce(
        (sum, e) =>
          sum +
          (e.date.startsWith(month) &&
          e.category === b.category &&
          ["Expense", "Repayment"].includes(e.kind)
            ? e.amount
            : 0),
        0,
      ),
    }));
}
function validDate(s) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export function validate(data) {
  const money = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e12;
  const name = (s) => typeof s === "string" && s.trim() && s.length <= 100;
  const ids = new Set();
  const unique = (id) =>
    typeof id === "string" &&
    /^[a-f0-9-]{36}$/.test(id) &&
    !ids.has(id) &&
    ids.add(id);
  const check = (ok, msg = "Invalid Ledger data.") => {
    if (!ok) throw Error(msg);
  };
  check(
    data.version === 1 &&
      [data.entries, data.items, data.limits].every(Array.isArray),
  );
  if (data.plan !== undefined) {
    check(Array.isArray(data.plan));
    for (const line of data.plan)
      check(
        unique(line.id) &&
          name(line.name) &&
          ["Income", "Expense"].includes(line.kind) &&
          money(line.amount) &&
          line.amount > 0,
      );
  }
  for (const i of data.items) {
    check(
      unique(i.id) &&
        name(i.name) &&
        ["Mortgage", "Personal loan", "Savings"].includes(i.type) &&
        money(i.opening) &&
        money(i.target) &&
        money(i.regular) &&
        Number.isFinite(i.rate) &&
        i.rate >= 0 &&
        Number.isInteger(i.day) &&
        i.day >= 1 &&
        i.day <= 31 &&
        [i.start, i.end, i.fixed].every((d) => d === "" || validDate(d)),
    );
  }
  for (const e of data.entries) {
    check(
      unique(e.id) &&
        name(e.name) &&
        validDate(e.date) &&
        kinds.includes(e.kind) &&
        money(e.amount) &&
        e.amount &&
        typeof e.repeat === "boolean" &&
        typeof e.source === "string" &&
        typeof e.link === "string" &&
        money(e.capital) &&
        e.capital <= e.amount &&
        name(e.category),
    );
    if (["Income", "Expense"].includes(e.kind)) check(!e.link);
    else
      check(
        data.items.some(
          (i) =>
            e.link === i.id &&
            (i.type === "Savings") === (e.kind !== "Repayment"),
        ),
        "Choose a matching loan or savings pot first.",
      );
  }
  for (const b of data.limits)
    check(
      unique(b.id) &&
        name(b.category) &&
        money(b.amount) &&
        validDate(b.month + "-01"),
    );
  for (const i of data.items)
    check(
      balance(data, i) >= 0,
      "This would make the balance negative. Check the opening balance and entries.",
    );
}
