import {
  kinds,
  categories,
  shift,
  totals,
  planTotals,
  balance,
  pending,
  budgets,
  validate,
} from "./ledger.js";
const $ = (s) => document.querySelector(s);
const dialog = $("dialog"),
  form = $("form");
const key = "ledger.v1";
const legacyKey = "canny.v1";
const today = () => new Date().toLocaleDateString("sv-SE");
let month = today().slice(0, 7),
  tab = "Monthly plan",
  snapshot,
  data;
const tabs = ["Monthly plan", "Overview", "Transactions", "Budgets", "Loans", "Savings"];
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});
const cash = (n) => gbp.format(n / 100);
const pounds = (n) => (n == null ? "" : (n / 100).toFixed(2));
const pennies = (s) => Math.round(Number(s) * 100);
const label = (date, opts) =>
  new Date(date + "T12:00").toLocaleDateString("en-GB", opts);
const btn = (text, action, id = "", cls = "link") =>
  `<button type="button" class="${cls}" ${action === "prev" ? 'aria-label="Previous month"' : action === "next" ? 'aria-label="Next month"' : ""} data-action="${action}" data-id="${id}">${text}</button>`;
const row = (a, b) => `<div class="row"><div>${a}</div><div>${b}</div></div>`;
const heading = (title, action) => row(`<h2>${title}</h2>`, action);
const stat = (title, n) =>
  `<div class="${n < 0 ? "bad" : ""}">${title}<b>${cash(n)}</b></div>`;
const bar = (value, max) =>
  `<progress aria-label="Progress" value="${Math.max(0, value)}" max="${max}"></progress>`;
const sorted = () =>
  [...data.entries].reverse().sort((a, b) => b.date.localeCompare(a.date));
const findItem = (id) => data.items.find((i) => i.id === id);
function save(next) {
  validate(next);
  next.plan ??= [];
  if (localStorage.getItem(key) !== snapshot)
    throw Error("Data changed in another tab. Reload before editing.");
  const json = JSON.stringify(next);
  localStorage.setItem(key, json);
  snapshot = json;
  data = next;
  dialog.close();
  render();
}
function list(entries) {
  return (
    entries
      .map(
        (e) =>
          `<div class="item">${row(`<strong>${esc(e.name)}</strong><small>${label(e.date)} · ${esc(findItem(e.link)?.name || e.category)} · ${e.kind}${e.repeat ? " · Monthly" : ""}${e.kind === "Repayment" ? " · Capital " + cash(e.capital) : ""}</small>`, cash(["Income", "Withdrawal"].includes(e.kind) ? e.amount : -e.amount) + btn("Edit", "entry", e.id))}</div>`,
      )
      .join("") || "<p>No entries yet.</p>"
  );
}
function monthlyPlan() {
  const { income, expenses, net } = planTotals(data.plan);
  const peak = Math.max(1, income, expenses);
  function column(kind, title, total, hint) {
    const lines = data.plan.filter((line) => line.kind === kind);
    return `<section>
      ${heading(title, btn("+ Add " + kind.toLowerCase(), "plan", kind, "primary"))}
      <strong class="plan-total">${cash(total)}</strong>
      <div class="track"><div style="width:${(100 * total) / peak}%"></div></div>
      ${lines.map((line) => `<div class="item">${row(esc(line.name), cash(line.amount) + btn("Edit", "plan", line.id))}</div>`).join("") || `<p>${hint}</p>`}
    </section>`;
  }
  return `<section class="summary">
    ${row(`<h2>${net < 0 ? "Monthly shortfall" : net > 0 ? "Left each month" : "Monthly balance"}</h2>`, `<strong class="plan-total ${net < 0 ? "bad" : ""}">${cash(net)}</strong>`)}
    <p>Enter typical monthly amounts. Your plan is separate from recorded transactions.</p>
  </section>
  <div class="pair plan">
    ${column("Income", "Income", income, "Add take-home pay or other income.")}
    ${column("Expense", "Expenses", expenses, "Add rent, bills, groceries or loan payments.")}
  </div>`;
}
function chart() {
  const series = Array.from({ length: 12 }, (_, j) => {
    const m = shift(month, j - 11);
    return { ...totals(data.entries, m), m };
  });
  const peak = Math.max(1, ...series.flatMap((t) => [t.Income, t.spending]));
  return `<section><h2>Last 12 months</h2><p><i></i>Income &nbsp; <i class="out"></i>Expenditure</p><div class="chart">${series
    .map((t) => {
      const desc = `${t.m} · Income ${cash(t.Income)} · Expenditure ${cash(t.spending)}`;
      return `<div class="month" role="img" aria-label="${desc}" title="${desc}"><div class="bars"><i style="height:${(100 * t.Income) / peak}%"></i><i style="height:${(100 * t.spending) / peak}%"></i></div><small>${label(t.m + "-01", { month: "short" }).slice(0, 3)}</small></div>`;
    })
    .join("")}</div></section>`;
}
function budgetPanel() {
  return `<section>${heading("Monthly budgets", btn("+ Set limit", "limit"))}${
    budgets(data, month)
      .map(
        (b) =>
          `<div class="item ${b.spent > b.amount ? "bad" : ""}">${row(esc(b.category), cash(b.spent) + " / " + cash(b.amount))}${bar(b.spent, b.amount)}${row((b.spent > b.amount ? "Over by " : "Left ") + cash(Math.abs(b.spent - b.amount)), btn("Edit", "limit", b.id))}</div>`,
      )
      .join("") || "<p>Set a category limit to see how much you have left.</p>"
  }</section>`;
}
function portfolio(saving) {
  const items = data.items.filter((i) => (i.type === "Savings") === saving);
  const total = items.reduce((sum, i) => sum + balance(data, i), 0);
  return (
    `<section>${heading(saving ? "Savings" : "Loans", btn(saving ? "+ New pot" : "+ New loan", "item"))}<p>Current ${saving ? "savings" : "debt"} · ${cash(total)}</p></section>` +
    items
      .map((i) => {
        const value = balance(data, i);
        return `<article>${heading(esc(i.name), btn("Edit", "item", i.id))}
 ${row(i.type, `<strong>${cash(value)}${saving ? "" : " outstanding"}</strong>`)}
 ${i.target ? bar(saving ? value : i.target - value, i.target) + row(saving ? "Target" : "Original loan", cash(i.target)) : ""}
 ${saving ? "" : row("Interest rate", i.rate + "%") + row("Payment day", i.day)}
 ${i.regular ? row("Monthly", cash(i.regular)) : ""}
 ${i.start ? row("Started", label(i.start)) : ""}
 ${i.fixed ? row("Fixed rate ends", label(i.fixed)) : ""}
 ${i.end ? row(saving ? "Target date" : "Term ends", label(i.end)) : ""}
 <div class="actions">${saving ? btn("Withdraw", "Withdrawal", i.id) : ""}${btn(saving ? "+ Deposit" : "+ Payment", saving ? "Deposit" : "Repayment", i.id, "primary")}</div>
 <details class="item"><summary>History</summary>${list(sorted().filter((e) => e.link === i.id))}</details></article>`;
      })
      .join("")
  );
}
function render() {
  $("nav").innerHTML = tabs
    .map((t) =>
      btn(t, "tab", t, "").replace(
        "<button",
        t === tab ? '<button aria-current="page"' : "<button",
      ),
    )
    .join("");
  const main = $("main");
  const lastBackup =
    localStorage.getItem("ledger.lastBackup") ||
    localStorage.getItem("canny.lastBackup");
  $("header button").textContent =
    (data.entries.length || data.plan.length) && (!lastBackup || lastBackup < today().slice(0, 7))
      ? "Data & backups · Due"
      : "Data & backups";
  $(".masthead + button").hidden = tab === "Monthly plan";
  if (tab === "Monthly plan") {
    main.innerHTML = monthlyPlan();
    return;
  }
  if (["Savings", "Loans"].includes(tab)) {
    main.innerHTML = portfolio(tab === "Savings");
    return;
  }
  const t = totals(data.entries, month);
  const entries = sorted().filter((e) => e.date.startsWith(month));
  const reminders = pending(data.entries, month);
  const period = `<div class="period">${btn("←", "prev", "", "")}<strong>${label(month + "-01", { month: "long", year: "numeric" })}</strong>${btn("→", "next", "", "")}</div>`;
  const upcoming = reminders.length
    ? `<section><h2>Awaiting confirmation</h2>${reminders.map((e) => row(esc(e.name) + " · " + label(e.date), cash(e.amount) + btn("Review", "review", e.source))).join("")}</section>`
    : "";
  const stats = `<div class="stats">${stat("Income", t.Income)}${stat("Expenditure", t.spending)}${stat("Available", t.available)}</div>`;
  const sum = (saving) =>
    data.items
      .filter((i) => (i.type === "Savings") === saving)
      .reduce((a, i) => a + balance(data, i), 0);
  const overview = `<div class="pair"><section><h2>Monthly activity</h2>${row("Expenses", cash(t.Expense))}${row("Loan payments", cash(t.Repayment))}${row("Net saved", cash(t.saved))}</section><section><h2>Current balances</h2>${row("Savings", cash(sum(true)))}${row("Debt", cash(sum(false)))}</section></div>${chart()}${budgetPanel()}<section>${heading("Recent entries", btn("View all", "tab", "Transactions"))}${list(entries.slice(0, 5))}</section>`;
  main.innerHTML =
    period +
    (tab === "Budgets"
      ? budgetPanel()
      : stats +
        upcoming +
        (tab === "Overview"
          ? overview
          : `<section><h2>Transactions</h2>${list(entries)}</section>`));
}

function field(title, name, value = "", type = "text", attrs = "required") {
  return `<label>${title}<input name="${name}" type="${type}" value="${esc(value)}" ${type === "text" ? 'maxlength="100"' : ""} ${attrs}></label>`;
}
const money = (title, name, value, required = false) =>
  field(
    title + " (£)",
    name,
    pounds(value),
    "number",
    `step="0.01" inputmode="decimal" min="${required ? "0.01" : "0"}" ${required ? "required" : ""}`,
  );
const select = (title, name, options, value) =>
  `<label>${title}<select name="${name}" required>${options.map(([v, l]) => `<option value="${esc(v)}" ${value === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
function category(value) {
  const names = new Set([
    ...categories,
    ...data.entries.map((e) => e.category),
    ...data.limits.map((b) => b.category),
  ]);
  return (
    field("Category", "category", value, "text", 'required list="categories"') +
    `<datalist id="categories">${[...names].map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>`
  );
}
function openForm(title, html, submit, remove) {
  form.innerHTML = `<h2 id="title">${title}</h2>${html}<p class="bad" role="alert"></p><div class="actions">${remove ? btn("Delete", "delete", "", "bad") : ""}${btn(submit ? "Cancel" : "Close", "close")}${submit ? '<button class="primary">Save</button>' : ""}</div>`;
  const run = (fn) => {
    try {
      fn();
    } catch (err) {
      form.querySelector("[role=alert]").textContent = err.message;
    }
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (submit) run(() => submit(Object.fromEntries(new FormData(form))));
  };
  if (remove)
    form.querySelector("[data-action=delete]").onclick = () => {
      if (confirm("Delete this record?")) run(remove);
    };
  dialog.showModal();
}
function update(collection, id, record) {
  const next = structuredClone(data);
  if (!record) {
    next[collection] = next[collection].filter((r) => r.id !== id);
    if (collection === "entries")
      for (const e of next.entries) if (e.source === id) e.source = "";
  } else if (id)
    next[collection] = next[collection].map((r) =>
      r.id === id ? { ...record, id } : r,
    );
  else next[collection].push({ ...record, id: crypto.randomUUID() });
  save(next);
}
function planForm(id) {
  const line = data.plan.find((item) => item.id === id);
  const kind = line?.kind ?? id;
  openForm(
    (line ? "Edit " : "Add ") + kind.toLowerCase(),
    field("Description", "name", line?.name) +
      money("Monthly amount", "amount", line?.amount, true),
    (f) => {
      if (!f.name.trim()) throw Error("Enter a description.");
      update("plan", line?.id, {
        kind,
        name: f.name.trim(),
        amount: pennies(f.amount),
      });
    },
    line ? () => update("plan", line.id) : null,
  );
}
function entry(e = {}) {
  openForm(
    e.id ? "Edit entry" : "Add entry",
    select(
      "Type",
      "kind",
      kinds.map((k) => [k, k]),
      e.kind,
    ) +
      money("Amount", "amount", e.amount, true) +
      field("Description", "name", e.name) +
      field(
        "Date",
        "date",
        e.date || (today().startsWith(month) ? today() : month + "-01"),
        "date",
      ) +
      '<div id="extra"></div>' +
      (e.source
        ? "<p>Monthly occurrence</p>"
        : `<label><input name="repeat" type="checkbox" ${e.repeat ? "checked" : ""}> Remind me monthly</label><small>Review each month before it counts. Edit this original entry to stop reminders.</small>`),
    (f) => {
      const item = findItem(f.link);
      const cat = f.category?.trim() ?? item?.type ?? f.kind;
      if (!cat) throw Error("Enter a category.");
      update("entries", e.id, {
        kind: f.kind,
        name: f.name.trim(),
        date: f.date,
        category: cat,
        amount: pennies(f.amount),
        capital: pennies(f.capital || 0),
        link: f.link || "",
        repeat: !!f.repeat,
        source: e.source || "",
      });
      month = f.date.slice(0, 7);
      render();
    },
    e.id ? () => update("entries", e.id) : null,
  );
  const kind = form.elements.kind;
  kind.onchange = () => {
    const k = kind.value;
    const loan = k === "Repayment";
    const items = data.items.filter((i) => (i.type !== "Savings") === loan);
    $("#extra").innerHTML =
      k === "Expense"
        ? category(e.kind === "Expense" ? e.category : "")
        : k === "Income"
          ? ""
          : items.length
            ? select(
                loan ? "Loan" : "Savings pot",
                "link",
                items.map((i) => [i.id, i.name]),
                e.link,
              ) +
              (loan
                ? field(
                    "Capital repaid (£)",
                    "capital",
                    pounds(e.capital),
                    "number",
                    'min="0" step="0.01" required',
                  ) +
                  "<small>Only capital reduces debt. The full payment counts as expenditure.</small>"
                : "")
            : `<p>Add a ${loan ? "loan in Loans" : "pot in Savings"} first.</p>`;
    form.querySelector("button.primary").disabled =
      !["Expense", "Income"].includes(k) && !items.length;
  };
  kind.onchange();
}
function itemForm(i = {}) {
  const saving = tab === "Savings";
  const linked = data.entries.filter((e) => e.link === i.id);
  const delta = i.id ? balance(data, i) - i.opening : 0;
  openForm(
    (i.id ? "Edit " : "New ") + (saving ? "savings pot" : "loan"),
    (saving
      ? ""
      : select(
          "Type",
          "type",
          [
            ["Personal loan", "Personal loan"],
            ["Mortgage", "Mortgage"],
          ],
          i.type,
        )) +
      field("Name", "name", i.name) +
      money("Current balance", "balance", i.id ? balance(data, i) : 0) +
      "<small>Balance corrections leave recorded transactions unchanged.</small>" +
      money(saving ? "Target" : "Original loan", "target", i.target, !saving) +
      money(
        saving ? "Monthly contribution" : "Monthly payment",
        "regular",
        i.regular,
      ) +
      (saving
        ? ""
        : field(
            "Annual interest (%)",
            "rate",
            i.rate ?? 0,
            "number",
            'step="0.001" min="0" required',
          ) +
          field(
            "Payment day",
            "day",
            i.day ?? 1,
            "number",
            'min="1" max="31" required',
          ) +
          field("Start date", "start", i.start, "date", "") +
          field("Fixed rate ends", "fixed", i.fixed, "date", "")) +
      field(saving ? "Target date" : "Term ends", "end", i.end, "date", ""),
    (f) =>
      update("items", i.id, {
        name: f.name.trim(),
        type: f.type || "Savings",
        opening: pennies(f.balance) - delta,
        target: pennies(f.target),
        regular: pennies(f.regular),
        rate: Number(f.rate || 0),
        day: Number(f.day || 1),
        start: f.start || "",
        end: f.end,
        fixed: f.fixed || "",
      }),
    i.id && !linked.length ? () => update("items", i.id) : null,
  );
}
function limitForm(id) {
  const b = data.limits.find((b) => b.id === id);
  openForm(
    "Monthly limit",
    (b ? `<p>${esc(b.category)}</p>` : category("")) +
      money("Limit", "amount", b?.amount) +
      "<small>Applies from this month until changed. Enter zero to stop.</small>",
    (f) => {
      const category = b?.category || f.category.trim();
      const existing = data.limits.find(
        (l) => l.month === month && l.category === category,
      );
      update("limits", existing?.id, {
        category,
        month,
        amount: pennies(f.amount),
      });
    },
  );
}
function download(ext, body) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], {
      type: ext === "json" ? "application/json" : "text/csv",
    }),
  );
  a.download = `ledger-${today()}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function backup() {
  openForm(
    "Data & backups",
    "<p>Records stay in this browser. Backup files contain unencrypted financial details. Keep them somewhere private.</p>" +
      btn("Download JSON", "json", "", "primary") +
      btn("Export transactions CSV", "csv") +
      '<label>Restore JSON backup<input type="file" accept=".json"></label>',
  );
  form.querySelector("input").onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const next = JSON.parse(await file.text());
      validate(next);
      if (
        dialog.open &&
        event.target.isConnected &&
        confirm("Replace all Ledger records with this backup?")
      )
        save(next);
    } catch {
      form.querySelector("[role=alert]").textContent =
        "Could not restore the backup. Check the file and reload before retrying.";
    }
  };
}
function csv() {
  const rows = [
    [
      "Date",
      "Type",
      "Description",
      "Category",
      "Loan or pot",
      "Amount GBP",
      "Capital GBP",
    ],
    ...sorted().map((e) => [
      e.date,
      e.kind,
      e.name,
      e.category,
      findItem(e.link)?.name || "",
      pounds(e.amount),
      pounds(e.capital),
    ]),
  ];
  download(
    "csv",
    rows
      .map((r) =>
        r
          .map(
            (s) =>
              '"' +
              (/^\s*[=+@-]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n"),
  );
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  switch (action) {
    case "close":
      dialog.close();
      return;
    case "backup":
      return backup();
    case "json":
      download("json", JSON.stringify(data));
      localStorage.setItem("ledger.lastBackup", today().slice(0, 7));
      return render();
    case "csv":
      return csv();
    case "tab":
      tab = id;
      break;
    case "next":
    case "prev":
      month = shift(month, action === "next" ? 1 : -1);
      break;
    case "plan":
      return planForm(id);
    case "entry":
      return entry(data.entries.find((e) => e.id === id));
    case "review":
      return entry(pending(data.entries, month).find((e) => e.source === id));
    case "item":
      return itemForm(findItem(id));
    case "limit":
      return limitForm(id);
    case "Withdrawal":
    case "Deposit":
    case "Repayment": {
      const i = findItem(id);
      return entry({
        kind: action,
        link: id,
        name: i.name,
        amount: action === "Withdrawal" ? undefined : i.regular || undefined,
        date: today(),
      });
    }
    default:
      return;
  }
  render();
});
try {
  snapshot = localStorage.getItem(key);
  if (snapshot === null) {
    snapshot = localStorage.getItem(legacyKey);
    if (snapshot !== null) localStorage.setItem(key, snapshot);
  }
  data =
    snapshot === null
      ? { version: 1, entries: [], items: [], limits: [] }
      : JSON.parse(snapshot);
  validate(data);
  data.plan ??= [];
  render();
} catch {
  $("main").textContent =
    "Unable to read Ledger data. Check browser storage access before reloading.";
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
}
