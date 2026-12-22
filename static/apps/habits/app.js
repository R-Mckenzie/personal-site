import {
  localDate,
  isValidDate,
  validateData,
  toggleDate,
  currentStreak,
  bestStreak,
  heatmapWeeks,
  formatDate,
} from "./habits.js";

const KEY = "habits.v1";
const $ = (selector) => document.querySelector(selector);
const main = $("main");
const habitDialog = $("#habit-dialog");
const habitForm = $("#habit-form");
const habitName = $("#habit-name");
const habitError = $("#habit-error");
const habitDelete = $("#habit-delete");
const confirmDialog = $("#confirm-dialog");
const confirmCancel = $("#confirm-cancel");
const confirmDelete = $("#confirm-delete");
const backupDialog = $("#backup-dialog");
const restoreFile = $("#restore-file");
const backupError = $("#backup-error");
const backupStatus = $("#backup-status");
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let today = localDate();
let data = { version: 1, habits: [], checks: {} };
let editingId = null;
let deletingId = null;
let storageWarning = "";
let announceTimer = 0;

// Load saved data, validating it before trusting it. If storage is missing or
// damaged, keep the app usable for this session instead of blocking it.
try {
  const saved = localStorage.getItem(KEY);
  if (saved !== null) {
    try {
      data = validateData(JSON.parse(saved));
    } catch {
      storageWarning =
        "Saved data could not be read. Starting with an empty list for this session; your saved copy stays untouched until you make an edit.";
    }
  }
  try {
    localStorage.setItem(`${KEY}.probe`, "1");
    localStorage.removeItem(`${KEY}.probe`);
  } catch {
    storageWarning =
      "Browser storage is unavailable or full. Changes are kept for this session only. Download a backup before closing this page.";
  }
} catch {
  storageWarning =
    "Browser storage is unavailable. Changes are kept for this session only. Download a backup before closing this page.";
}

function syncWarning() {
  const warning = $("#warning");
  warning.textContent = storageWarning;
  warning.hidden = !storageWarning;
}

function announce(message) {
  const notice = $("#notice");
  clearTimeout(announceTimer);
  notice.textContent = "";
  if (!message) return;
  announceTimer = setTimeout(() => {
    notice.textContent = message;
  }, 30);
}

function save(message = "Saved in this browser.", focusKey) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    storageWarning = "";
  } catch {
    storageWarning =
      "Browser storage is unavailable or full. Changes are kept for this session only. Download a backup before closing this page.";
  }
  render(focusKey);
  announce(storageWarning ? "" : message);
}

function pluralDays(count) {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

function heatmapHtml(habit) {
  const dates = data.checks[habit.id] || [];
  const checkedDates = new Set(dates);
  const weeks = heatmapWeeks(today, 12);
  const monthLabels = weeks.map((week, index) => {
    const month = formatDate(week[0].date, { month: "short" });
    if (index === 0) return month;
    const previous = formatDate(weeks[index - 1][0].date, { month: "short" });
    return month === previous ? "" : month;
  });

  const columns = weeks
    .map((week, weekIndex) => {
      const days = week
        .map((day) => {
          if (day.future) {
            return '<span class="cell future" aria-hidden="true"></span>';
          }
          const checked = checkedDates.has(day.date);
          const isToday = day.date === today;
          const description = `${formatDate(day.date)}${isToday ? " (today)" : ""}: ${checked ? "checked" : "not checked"}. Toggle check-in.`;
          const focusKey = `cell:${habit.id}:${day.date}`;
          return `<button type="button" class="cell${checked ? " checked" : ""}" data-action="cell" data-habit="${esc(habit.id)}" data-date="${day.date}" data-focus-key="${esc(focusKey)}" aria-pressed="${checked}" aria-label="${esc(description)}"><span aria-hidden="true">${checked ? "✓" : Number(day.date.slice(8))}</span></button>`;
        })
        .join("");
      return `<div class="week"><span class="month" aria-hidden="true">${esc(monthLabels[weekIndex])}</span>${days}</div>`;
    })
    .join("");

  return `<div class="heatmap-wrap">
    <div class="heatmap-scroll" tabindex="0" role="region" aria-label="${esc(`Check-in history for ${habit.name}, last 12 weeks. Scroll sideways for earlier weeks.`)}">
      <div class="heatmap-inner">
        <div class="weekdays" aria-hidden="true">
          <span></span>${WEEKDAYS.map((day) => `<span>${day}</span>`).join("")}
        </div>
        <div class="weeks">${columns}</div>
      </div>
    </div>
    <p class="legend">
      <span><span class="swatch checked" aria-hidden="true">✓</span> Checked</span>
      <span><span class="swatch" aria-hidden="true"></span> Not checked</span>
    </p>
    <p class="hint">Each column is a week, Monday to Sunday. Select any day up to today to add or remove a check-in.</p>
  </div>`;
}

function activeCard(habit) {
  const dates = data.checks[habit.id] || [];
  const checked = dates.includes(today);
  const current = currentStreak(dates, today);
  const best = bestStreak(dates);
  const titleId = `habit-title-${habit.id}`;
  return `<article class="habit" aria-labelledby="${esc(titleId)}">
    <div class="habit-head">
      <label class="check-hit">
        <input class="check" type="checkbox" data-habit="${esc(habit.id)}" data-focus-key="${esc(`check:${habit.id}`)}" aria-label="${esc(`Check in for ${habit.name} today, ${formatDate(today)}`)}"${checked ? " checked" : ""} />
      </label>
      <div class="habit-info">
        <h3 id="${esc(titleId)}">${esc(habit.name)}</h3>
        <p class="meta">
          <span class="state">${checked ? "Checked in today" : "Not checked in today"}</span>
          <span aria-hidden="true"> · </span>
          <span>Current streak: <strong>${pluralDays(current)}</strong></span>
          <span aria-hidden="true"> · </span>
          <span>Best streak: <strong>${pluralDays(best)}</strong></span>
        </p>
      </div>
      <div class="habit-actions">
        <button type="button" data-action="edit" data-id="${esc(habit.id)}" data-focus-key="${esc(`edit:${habit.id}`)}" aria-label="${esc(`Edit ${habit.name}`)}">Edit</button>
        <button type="button" data-action="archive" data-id="${esc(habit.id)}" data-focus-key="${esc(`archive:${habit.id}`)}" aria-label="${esc(`Archive ${habit.name}`)}">Archive</button>
      </div>
    </div>
    ${heatmapHtml(habit)}
  </article>`;
}

function archivedCard(habit) {
  const dates = data.checks[habit.id] || [];
  const best = bestStreak(dates);
  const titleId = `habit-title-${habit.id}`;
  return `<article class="habit archived" aria-labelledby="${esc(titleId)}">
    <div class="habit-head">
      <div class="habit-info">
        <h3 id="${esc(titleId)}">${esc(habit.name)}</h3>
        <p class="meta">
          <span class="state">Archived — history kept</span>
          <span aria-hidden="true"> · </span>
          <span>Best streak: <strong>${pluralDays(best)}</strong></span>
        </p>
      </div>
      <div class="habit-actions">
        <button type="button" data-action="edit" data-id="${esc(habit.id)}" data-focus-key="${esc(`edit:${habit.id}`)}" aria-label="${esc(`Edit ${habit.name}`)}">Edit</button>
        <button type="button" data-action="restore" data-id="${esc(habit.id)}" data-focus-key="${esc(`restore:${habit.id}`)}" aria-label="${esc(`Restore ${habit.name} to today's list`)}">Restore</button>
        <button type="button" class="danger" data-action="delete" data-id="${esc(habit.id)}" data-focus-key="${esc(`delete:${habit.id}`)}" aria-label="${esc(`Delete ${habit.name} permanently`)}">Delete permanently</button>
      </div>
    </div>
    ${heatmapHtml(habit)}
  </article>`;
}

function render(focusKey) {
  const restoreKey =
    focusKey === undefined
      ? document.activeElement?.closest?.("[data-focus-key]")?.dataset.focusKey
      : focusKey;

  const active = data.habits.filter((habit) => !habit.archived);
  const archived = data.habits.filter((habit) => habit.archived);

  const todaySection = `<section aria-labelledby="today-heading">
    <div class="toolbar">
      <h2 id="today-heading">Today</h2>
      <span class="today-date">${esc(formatDate(today))}</span>
    </div>
    ${
      active.length
        ? active.map(activeCard).join("")
        : `<div class="empty">
            <h3>${data.habits.length ? "No active habits" : "No habits yet"}</h3>
            <p>${
              data.habits.length
                ? "Restore an archived habit below or create a new one to start checking in."
                : "Add a daily habit and check in once a day. Your streaks and 12-week history stay in this browser."
            }</p>
            <button type="button" class="primary" data-action="new">+ New habit</button>
          </div>`
    }
  </section>`;

  const archivedSection = archived.length
    ? `<section aria-labelledby="archived-heading">
        <div class="toolbar">
          <h2 id="archived-heading">Archived</h2>
          <span class="today-date">${archived.length} ${archived.length === 1 ? "habit" : "habits"}</span>
        </div>
        <p class="hint">Archived habits keep their check-in history. Restore one to bring it back to today’s list.</p>
        ${archived.map(archivedCard).join("")}
      </section>`
    : "";

  main.innerHTML = todaySection + archivedSection;
  syncWarning();

  if (restoreKey) {
    const target = [...document.querySelectorAll("[data-focus-key]")].find(
      (node) => node.dataset.focusKey === restoreKey,
    );
    if (target) target.focus({ preventScroll: true });
  }
}

function openHabitDialog(id) {
  const habit = id ? data.habits.find((item) => item.id === id) : null;
  editingId = habit ? habit.id : null;
  $("#habit-title").textContent = habit ? "Edit habit" : "New habit";
  habitName.value = habit?.name ?? "";
  habitDelete.hidden = !habit;
  habitError.textContent = "";
  habitDialog.showModal();
  habitName.focus();
  habitName.select();
}

function askDelete(id) {
  const habit = data.habits.find((item) => item.id === id);
  if (!habit) return;
  deletingId = habit.id;
  $("#confirm-text").textContent = `“${habit.name}” and all of its check-in history will be permanently deleted. This cannot be undone.`;
  confirmDialog.showModal();
  confirmCancel.focus();
}

function setArchived(id, archived) {
  const habit = data.habits.find((item) => item.id === id);
  if (!habit) return;
  habit.archived = archived;
  if (archived) {
    save(`Archived ${habit.name}. History kept.`, `restore:${habit.id}`);
  } else {
    save(`Restored ${habit.name} to today’s list.`, `archive:${habit.id}`);
  }
}

function toggleCell(habitId, date) {
  if (localDate() !== today) {
    today = localDate();
    render();
  }
  const habit = data.habits.find((item) => item.id === habitId);
  if (!habit || !isValidDate(date) || date > today) return;
  const next = toggleDate(data.checks[habitId] || [], date);
  data.checks[habitId] = next;
  const checked = next.includes(date);
  const when = date === today ? "today" : `on ${formatDate(date)}`;
  save(
    `${checked ? "Checked in" : "Removed check-in"} for ${habit.name} ${when}.`,
  );
}

function openBackup() {
  backupError.textContent = "";
  backupStatus.textContent = "";
  restoreFile.value = "";
  backupDialog.showModal();
  $("#download-backup").focus();
}

function downloadBackup() {
  backupError.textContent = "";
  backupStatus.textContent = "";
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `habits-${today}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  backupStatus.textContent = "Backup downloaded.";
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id, habit, date } = button.dataset;
  switch (action) {
    case "new":
      openHabitDialog(null);
      break;
    case "edit":
      openHabitDialog(id);
      break;
    case "archive":
      setArchived(id, true);
      break;
    case "restore":
      setArchived(id, false);
      break;
    case "delete":
      askDelete(id);
      break;
    case "cell":
      toggleCell(habit, date);
      break;
    case "backup":
      openBackup();
      break;
    default:
      break;
  }
});

main.addEventListener("change", (event) => {
  const input = event.target.closest('input[type="checkbox"][data-habit]');
  if (!input) return;
  checkDayRollover();
  toggleCell(input.dataset.habit, today);
});

habitName.addEventListener("input", () => {
  habitError.textContent = "";
});

habitForm.addEventListener("submit", (event) => {
  event.preventDefault();
  habitError.textContent = "";
  const name = habitName.value.trim();
  if (!name) {
    habitError.textContent = "Enter a name for this habit.";
    habitName.focus();
    return;
  }
  if (name.length > 100) {
    habitError.textContent = "Keep the habit name to 100 characters or fewer.";
    habitName.focus();
    return;
  }
  if (editingId) {
    const habit = data.habits.find((item) => item.id === editingId);
    if (!habit) {
      habitError.textContent = "That habit no longer exists.";
      return;
    }
    const changed = habit.name !== name;
    habit.name = name;
    habitDialog.close();
    save(changed ? "Habit renamed." : "Habit saved.");
  } else {
    const id = uid();
    data.habits.push({
      id,
      name,
      createdOn: today,
      archived: false,
    });
    data.checks[id] = [];
    habitDialog.close();
    save("Habit added.");
  }
});

$("#habit-cancel").addEventListener("click", () => habitDialog.close());
habitDelete.addEventListener("click", () => {
  const id = editingId;
  if (!id) return;
  habitDialog.close();
  askDelete(id);
});

confirmCancel.addEventListener("click", () => confirmDialog.close());
confirmDelete.addEventListener("click", () => {
  const id = deletingId;
  if (!id) return;
  const habit = data.habits.find((item) => item.id === id);
  confirmDialog.close();
  data.habits = data.habits.filter((item) => item.id !== id);
  delete data.checks[id];
  save(`Deleted ${habit?.name ?? "habit"} permanently.`);
  $("#new-habit").focus();
});
confirmDialog.addEventListener("close", () => {
  deletingId = null;
});

$("#download-backup").addEventListener("click", downloadBackup);
$("#backup-close").addEventListener("click", () => backupDialog.close());
restoreFile.addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  backupError.textContent = "";
  backupStatus.textContent = "";
  try {
    const text = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw Error("The file is not valid JSON.");
    }
    const restored = validateData(parsed);
    const hasData =
      data.habits.length > 0 ||
      Object.values(data.checks).some((dates) => dates.length > 0);
    if (
      hasData &&
      !confirm("Replace all current habits and check-ins with this backup?")
    ) {
      return;
    }
    data = restored;
    backupDialog.close();
    save(
      `Backup restored (${restored.habits.length} ${restored.habits.length === 1 ? "habit" : "habits"}).`,
    );
  } catch (error) {
    backupError.textContent =
      "Could not restore backup: " +
      (error instanceof Error ? error.message : "invalid file.");
  } finally {
    input.value = "";
  }
});

function checkDayRollover() {
  const next = localDate();
  if (next !== today) {
    today = next;
    render();
    announce(`Today is now ${formatDate(today)}.`);
  }
}

window.addEventListener("focus", checkDayRollover);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkDayRollover();
});
window.addEventListener("pageshow", checkDayRollover);
setInterval(checkDayRollover, 30000);

render();
