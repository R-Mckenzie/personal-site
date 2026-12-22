import {
  KEY,
  MAX_BACKUP_CHARS,
  MAX_BLOCKS,
  MAX_BLOCK_TEXT,
  MAX_NOTE_TEXT,
  MAX_PRIORITIES,
  MAX_PRIORITY_TEXT,
  dateFromString,
  emptyDay,
  isValidDate,
  isValidTime,
  latestDate,
  newId,
  nextBlockRange,
  parseBackup,
  serialize,
  shiftDate,
  todayLocal,
  withDay,
} from "./daybreak.js";

const $ = (selector) => document.querySelector(selector);
const SAVE_DELAY = 600;

const els = {
  dateTitle: $("#date-title"),
  dateLong: $("#date-long"),
  dateInput: $("#date-input"),
  prevDay: $("#prev-day"),
  nextDay: $("#next-day"),
  todayBtn: $("#today-btn"),
  status: $("#save-status"),
  priorityList: $("#priority-list"),
  priorityCount: $("#priority-count"),
  priorityHint: $("#priority-hint"),
  addPriority: $("#add-priority"),
  blockList: $("#block-list"),
  blockCount: $("#block-count"),
  blockHint: $("#block-hint"),
  addBlock: $("#add-block"),
  wentWell: $("#went-well"),
  changeTomorrow: $("#change-tomorrow"),
  openBackup: $("#open-backup"),
  backupDialog: $("#backup-dialog"),
  exportData: $("#export-data"),
  importData: $("#import-data"),
  importFile: $("#import-file"),
  closeBackup: $("#close-backup"),
  backupError: $("#backup-error"),
  backupNote: $("#backup-note"),
};

let data = { version: 1, days: {} };
let currentDate = todayLocal();
let draft = emptyDay();
let dirty = false;
let timer = null;

function cloneDay(day) {
  return {
    priorities: (day?.priorities || []).map((item) => ({ ...item })),
    blocks: (day?.blocks || []).map((item) => ({ ...item })),
    wentWell: day?.wentWell || "",
    changeTomorrow: day?.changeTomorrow || "",
  };
}

function setStatus(text, kind = "") {
  els.status.textContent = text;
  if (kind) els.status.dataset.kind = kind;
  else delete els.status.dataset.kind;
}

function persist(next) {
  try {
    const json = JSON.stringify(next);
    localStorage.setItem(KEY, json);
    if (localStorage.getItem(KEY) !== json)
      throw Error("Storage verification failed.");
    return true;
  } catch {
    return false;
  }
}

function candidate() {
  return withDay(data, currentDate, draft);
}

function saveNow() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (!dirty) return true;

  let next;
  try {
    next = candidate();
  } catch (error) {
    updateBlockErrors();
    setStatus(`Not saved — ${error.message}`, "error");
    return false;
  }

  data = next;
  dirty = false;
  if (persist(next)) setStatus("Saved", "saved");
  else
    setStatus(
      "Not saved to this browser — storage is unavailable or full. Changes stay for this session; export a backup.",
      "error",
    );
  updateBlockErrors();
  return true;
}

function scheduleSave() {
  dirty = true;
  setStatus("Saving…", "pending");
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    saveNow();
  }, SAVE_DELAY);
}

function openDate(date) {
  if (!isValidDate(date)) {
    els.dateInput.value = currentDate;
    return;
  }
  if (date === currentDate) {
    renderDate();
    return;
  }
  if (!saveNow()) {
    els.dateInput.value = currentDate;
    return;
  }
  currentDate = date;
  draft = cloneDay(data.days[currentDate] || emptyDay());
  dirty = false;
  renderDay();
}

function blockError(block) {
  if (!block.text.trim()) return "";
  if (!isValidTime(block.start) || !isValidTime(block.end))
    return "Choose a valid start and end time.";
  if (block.start >= block.end)
    return "End time must be after the start time.";
  return "";
}

function setBlockError(li, block) {
  const message = blockError(block);
  const error = li.querySelector(".field-error");
  if (error) error.textContent = message;
  const start = li.querySelector(".block-start");
  const end = li.querySelector(".block-end");
  if (message) {
    start.setAttribute("aria-invalid", "true");
    end.setAttribute("aria-invalid", "true");
  } else {
    start.removeAttribute("aria-invalid");
    end.removeAttribute("aria-invalid");
  }
}

function updateBlockErrors() {
  for (const li of els.blockList.querySelectorAll(".block")) {
    const block = draft.blocks.find((item) => item.id === li.dataset.id);
    if (block) setBlockError(li, block);
  }
}

function makeButton(text, className, ariaLabel) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  return button;
}

function focusEntry(list, id, selector) {
  const item = [...list.children].find((node) => node.dataset.id === id);
  item?.querySelector(selector)?.focus();
}

function renderDate() {
  const today = todayLocal();
  const relative =
    currentDate === today
      ? "Today"
      : currentDate === shiftDate(today, -1)
        ? "Yesterday"
        : currentDate === shiftDate(today, 1)
          ? "Tomorrow"
          : "Selected day";
  els.dateTitle.textContent = relative;
  const date = dateFromString(currentDate);
  els.dateLong.textContent = date
    ? date.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : currentDate;
  els.dateInput.value = currentDate;
  if (currentDate === today) els.todayBtn.setAttribute("aria-current", "date");
  else els.todayBtn.removeAttribute("aria-current");
}

function renderPriorities() {
  els.priorityList.replaceChildren();
  draft.priorities.forEach((priority, index) => {
    const li = document.createElement("li");
    li.className = `entry priority${priority.done ? " done" : ""}`;
    li.dataset.id = priority.id;

    const check = document.createElement("label");
    check.className = "check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "priority-done";
    checkbox.checked = priority.done;
    checkbox.dataset.id = priority.id;
    checkbox.setAttribute("aria-label", `Priority ${index + 1} done`);
    check.append(checkbox);

    const text = document.createElement("input");
    text.type = "text";
    text.className = "priority-text";
    text.maxLength = MAX_PRIORITY_TEXT;
    text.value = priority.text;
    text.placeholder = `Priority ${index + 1}`;
    text.autocomplete = "off";
    text.dataset.id = priority.id;
    text.setAttribute("aria-label", `Priority ${index + 1}`);

    const remove = makeButton(
      "Remove",
      "remove",
      `Remove priority ${index + 1}`,
    );
    remove.dataset.id = priority.id;

    li.append(check, text, remove);
    els.priorityList.append(li);
  });
}

function renderBlocks() {
  els.blockList.replaceChildren();
  draft.blocks.forEach((block, index) => {
    const li = document.createElement("li");
    li.className = "entry block";
    li.dataset.id = block.id;

    const head = document.createElement("div");
    head.className = "block-head";
    const name = document.createElement("span");
    name.className = "block-name";
    name.textContent = `Block ${index + 1}`;
    const remove = makeButton(
      "Remove",
      "remove",
      `Remove time block ${index + 1}`,
    );
    remove.dataset.id = block.id;
    head.append(name, remove);

    const errorId = `block-error-${index}`;
    const fields = document.createElement("div");
    fields.className = "block-fields";

    const startLabel = document.createElement("label");
    startLabel.append("Start");
    const start = document.createElement("input");
    start.type = "time";
    start.className = "block-start";
    start.step = "60";
    start.value = block.start;
    start.dataset.id = block.id;
    start.setAttribute("aria-label", `Block ${index + 1} start time`);
    start.setAttribute("aria-describedby", errorId);
    startLabel.append(start);

    const endLabel = document.createElement("label");
    endLabel.append("End");
    const end = document.createElement("input");
    end.type = "time";
    end.className = "block-end";
    end.step = "60";
    end.value = block.end;
    end.dataset.id = block.id;
    end.setAttribute("aria-label", `Block ${index + 1} end time`);
    end.setAttribute("aria-describedby", errorId);
    endLabel.append(end);

    const textLabel = document.createElement("label");
    textLabel.className = "block-label";
    textLabel.append("Label");
    const text = document.createElement("input");
    text.type = "text";
    text.className = "block-text";
    text.maxLength = MAX_BLOCK_TEXT;
    text.value = block.text;
    text.placeholder = "What is this time for?";
    text.autocomplete = "off";
    text.dataset.id = block.id;
    text.setAttribute("aria-label", `Block ${index + 1} label`);
    textLabel.append(text);

    fields.append(startLabel, endLabel, textLabel);

    const error = document.createElement("p");
    error.className = "field-error";
    error.id = errorId;

    li.append(head, fields, error);
    setBlockError(li, block);
    els.blockList.append(li);
  });
}

function renderMeta() {
  const added = draft.priorities.length;
  els.priorityCount.textContent = `${added} of ${MAX_PRIORITIES} added`;
  const prioritiesFull = added >= MAX_PRIORITIES;
  els.addPriority.disabled = prioritiesFull;
  els.priorityHint.textContent = prioritiesFull
    ? "Three is the limit for today. Remove one to add another."
    : "Up to three priorities.";

  const blocks = draft.blocks.length;
  els.blockCount.textContent =
    blocks === 0 ? "No blocks" : `${blocks} block${blocks === 1 ? "" : "s"}`;
  const blocksFull = blocks >= MAX_BLOCKS;
  els.addBlock.disabled = blocksFull;
  els.blockHint.textContent = blocksFull
    ? "That is the most time blocks for one day."
    : "A block is saved once it has a label and ends after it starts.";
}

function renderDay() {
  renderDate();
  renderPriorities();
  renderBlocks();
  els.wentWell.value = draft.wentWell;
  els.changeTomorrow.value = draft.changeTomorrow;
  renderMeta();
}

els.dateInput.max = "9999-12-31";
els.dateInput.min = "0001-01-01";
els.wentWell.maxLength = MAX_NOTE_TEXT;
els.changeTomorrow.maxLength = MAX_NOTE_TEXT;

els.prevDay.addEventListener("click", () =>
  openDate(shiftDate(currentDate, -1)),
);
els.nextDay.addEventListener("click", () =>
  openDate(shiftDate(currentDate, 1)),
);
els.todayBtn.addEventListener("click", () => openDate(todayLocal()));
els.dateInput.addEventListener("change", () => {
  const value = els.dateInput.value;
  if (!isValidDate(value)) {
    els.dateInput.value = currentDate;
    return;
  }
  openDate(value);
});

els.addPriority.addEventListener("click", () => {
  if (draft.priorities.length >= MAX_PRIORITIES) return;
  const priority = { id: newId(), text: "", done: false };
  draft.priorities.push(priority);
  renderPriorities();
  renderMeta();
  focusEntry(els.priorityList, priority.id, ".priority-text");
});

els.priorityList.addEventListener("input", (event) => {
  const input = event.target.closest(".priority-text");
  if (!input) return;
  const priority = draft.priorities.find((item) => item.id === input.dataset.id);
  if (!priority) return;
  priority.text = input.value;
  scheduleSave();
});

els.priorityList.addEventListener("change", (event) => {
  const checkbox = event.target.closest(".priority-done");
  if (!checkbox) return;
  const priority = draft.priorities.find(
    (item) => item.id === checkbox.dataset.id,
  );
  if (!priority) return;
  priority.done = checkbox.checked;
  checkbox
    .closest(".priority")
    .classList.toggle("done", checkbox.checked);
  scheduleSave();
});

els.priorityList.addEventListener("click", (event) => {
  const button = event.target.closest("button.remove");
  if (!button) return;
  draft.priorities = draft.priorities.filter(
    (item) => item.id !== button.dataset.id,
  );
  renderPriorities();
  renderMeta();
  scheduleSave();
  els.addPriority.focus();
});

els.addBlock.addEventListener("click", () => {
  if (draft.blocks.length >= MAX_BLOCKS) return;
  const { start, end } = nextBlockRange(draft.blocks);
  const block = { id: newId(), start, end, text: "" };
  draft.blocks.push(block);
  renderBlocks();
  renderMeta();
  focusEntry(els.blockList, block.id, ".block-text");
});

function editBlock(event) {
  const target = event.target;
  const li = target.closest(".block");
  if (!li) return;
  const block = draft.blocks.find((item) => item.id === li.dataset.id);
  if (!block) return;
  if (target.classList.contains("block-start")) block.start = target.value;
  else if (target.classList.contains("block-end")) block.end = target.value;
  else if (target.classList.contains("block-text")) block.text = target.value;
  else return;
  setBlockError(li, block);
  scheduleSave();
}

els.blockList.addEventListener("input", editBlock);
els.blockList.addEventListener("change", editBlock);

els.blockList.addEventListener("click", (event) => {
  const button = event.target.closest("button.remove");
  if (!button) return;
  draft.blocks = draft.blocks.filter(
    (item) => item.id !== button.dataset.id,
  );
  renderBlocks();
  renderMeta();
  scheduleSave();
  els.addBlock.focus();
});

els.wentWell.addEventListener("input", () => {
  draft.wentWell = els.wentWell.value;
  scheduleSave();
});

els.changeTomorrow.addEventListener("input", () => {
  draft.changeTomorrow = els.changeTomorrow.value;
  scheduleSave();
});

function clearBackupMessages() {
  els.backupError.textContent = "";
  els.backupNote.textContent = "";
}

function openBackup() {
  clearBackupMessages();
  if (!els.backupDialog.open) els.backupDialog.showModal();
}

els.openBackup.addEventListener("click", openBackup);
els.closeBackup.addEventListener("click", () => els.backupDialog.close());
els.backupDialog.addEventListener("click", (event) => {
  if (event.target === els.backupDialog) els.backupDialog.close();
});

els.exportData.addEventListener("click", () => {
  clearBackupMessages();
  let next;
  try {
    next = candidate();
  } catch (error) {
    els.backupError.textContent = `Could not export: ${error.message}`;
    return;
  }
  const blob = new Blob([serialize(next)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `daybreak-${todayLocal()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  els.backupNote.textContent = "Backup downloaded.";
});

function applyImport(next) {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  data = next;
  dirty = false;
  const today = todayLocal();
  currentDate = data.days[today] ? today : latestDate(data.days) || today;
  draft = cloneDay(data.days[currentDate] || emptyDay());
  renderDay();
  if (persist(data)) setStatus("Backup restored. Saved", "saved");
  else
    setStatus(
      "Backup loaded for this session — storage is unavailable or full. Export a backup to keep a copy.",
      "error",
    );
}

els.importData.addEventListener("click", () => els.importFile.click());
els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files?.[0];
  els.importFile.value = "";
  if (!file) return;
  clearBackupMessages();
  if (file.size > MAX_BACKUP_CHARS) {
    els.backupError.textContent =
      "Could not import backup: Backup file is too large.";
    return;
  }
  let next;
  try {
    next = parseBackup(await file.text());
  } catch (error) {
    els.backupError.textContent = `Could not import backup: ${error.message}`;
    return;
  }
  if (!els.backupDialog.open) return;
  if (
    !window.confirm(
      "Replace all Daybreak days in this browser with this backup? This cannot be undone.",
    )
  )
    return;
  applyImport(next);
  els.backupNote.textContent = "Backup restored.";
});

window.addEventListener("pagehide", () => {
  if (dirty) saveNow();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (dirty) saveNow();
  } else {
    renderDate();
  }
});

function init() {
  let raw = null;
  let storageUnavailable = false;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    storageUnavailable = true;
  }

  let loaded = false;
  let loadIssue = "";
  if (!storageUnavailable && raw !== null) {
    try {
      data = parseBackup(raw);
      loaded = true;
      const canonical = JSON.stringify(data);
      if (canonical !== raw) {
        try {
          localStorage.setItem(KEY, canonical);
        } catch {
          storageUnavailable = true;
        }
      }
    } catch {
      data = { version: 1, days: {} };
      loadIssue =
        "Stored Daybreak data could not be read. Starting with an empty plan; restore a backup if you have one.";
    }
  }

  currentDate = todayLocal();
  draft = cloneDay(data.days[currentDate] || emptyDay());
  renderDay();

  if (storageUnavailable) {
    setStatus(
      "Browser storage is unavailable — changes stay in this session only. Export a backup to keep a copy.",
      "error",
    );
  } else if (loadIssue) {
    setStatus(loadIssue, "error");
  } else if (loaded) {
    setStatus("Saved", "saved");
  } else {
    setStatus("Changes save automatically in this browser.", "saved");
  }
}

init();
