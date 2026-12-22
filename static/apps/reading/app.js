import {
  STATUSES,
  STATUS_LABELS,
  FILTERS,
  FILTER_LABELS,
  STORAGE_KEY,
  LIMITS,
  localDate,
  isDateString,
  formatDate,
  validate,
  filterBooks,
  defaultFilter,
  counts,
  addBook,
  editBook,
  deleteBook,
  rateBook,
  serializeBackup,
  parseBackup,
  applyStatusDates,
  emptyData,
} from "./reading.js";

const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");

const bookDialog = $("#book-dialog");
const bookForm = $("#book-form");
const bookError = $("#book-form-error");
const confirmDialog = $("#confirm-dialog");
const confirmForm = $("#confirm-form");
const backupDialog = $("#backup-dialog");
const statusEl = $("#status");

let data = emptyData();
let snapshot = null;
let storageOk = true;
let filter = "all";
let editingId = null;
let lastStatus = "want";
let pendingConfirm = null;

function announce(message, kind = "saved") {
  statusEl.className = `notice ${kind}`;
  statusEl.textContent = message;
}

function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    storageOk = false;
    snapshot = null;
    data = emptyData();
    return "Browser storage is unavailable. Changes stay in this session only — export a backup to keep them.";
  }
  snapshot = raw;
  if (raw === null) {
    data = emptyData();
    return "";
  }
  try {
    const parsed = JSON.parse(raw);
    validate(parsed);
    data = parsed;
    return "";
  } catch {
    data = emptyData();
    return "Saved data could not be read. Starting with an empty log; restore a backup if you have one.";
  }
}

/**
 * Apply a validated data update to the in-memory view first, then try to
 * persist it. Storage failures keep the session view and return a warning.
 */
function persist(next, successMessage, focusSelector = null) {
  validate(next);
  let warning = "";
  if (storageOk) {
    let stored;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      storageOk = false;
      warning =
        "Browser storage is unavailable. This change is kept for this session only — export a backup.";
    }
    if (storageOk && stored !== snapshot) {
      throw Error("Data changed in another tab. Reload before editing.");
    }
    if (storageOk) {
      const json = JSON.stringify(next);
      try {
        localStorage.setItem(STORAGE_KEY, json);
        snapshot = json;
      } catch (err) {
        const quota =
          err &&
          (err.name === "QuotaExceededError" ||
            err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
            err.code === 22 ||
            err.code === 1014);
        warning = quota
          ? "Browser storage is full. This change is kept for this session only — export a backup to keep it."
          : "Browser storage is unavailable. This change is kept for this session only — export a backup.";
        if (!quota) storageOk = false;
      }
    }
  } else {
    warning =
      "Browser storage is unavailable. This change is kept for this session only — export a backup.";
  }
  data = next;
  render(focusSelector);
  if (warning) announce(warning, "warn");
  else if (successMessage) announce(successMessage, "saved");
}

function renderStats() {
  const result = counts(data.books, localDate());
  $("#stat-reading").textContent = result.reading;
  $("#stat-finished").textContent = result.finishedThisYear;
  $("#stat-want").textContent = result.want;
}

function renderFilters() {
  $("#filters").innerHTML = FILTERS.map(
    (value) =>
      `<button type="button" data-action="filter" data-filter="${value}" aria-pressed="${
        filter === value
      }">${FILTER_LABELS[value]}</button>`,
  ).join("");
}

function bookCard(book) {
  const title = esc(book.title);
  const statusLabel = STATUS_LABELS[book.status];
  const dates = [];
  if (book.startedOn) {
    dates.push(
      `Started <time datetime="${book.startedOn}">${esc(formatDate(book.startedOn))}</time>`,
    );
  }
  if (book.finishedOn) {
    dates.push(
      `Finished <time datetime="${book.finishedOn}">${esc(formatDate(book.finishedOn))}</time>`,
    );
  }
  const stars = [1, 2, 3, 4, 5]
    .map((star) => {
      const active = book.rating >= star;
      return `<button type="button" class="star" data-action="rate" data-id="${
        book.id
      }" data-rating="${star}" aria-pressed="${
        book.rating === star
      }" aria-label="${star} out of 5 stars">${active ? "★" : "☆"}</button>`;
    })
    .join("");
  return `<article class="book" data-id="${book.id}" aria-labelledby="book-title-${book.id}">
      <div class="book-head">
        <div class="book-heading">
          <h3 id="book-title-${book.id}">${title}</h3>
          ${book.author ? `<p class="author">${esc(book.author)}</p>` : ""}
        </div>
        <span class="status status-${book.status}">${statusLabel}</span>
      </div>
      ${
        dates.length
          ? `<p class="dates">${dates.join(
              '<span aria-hidden="true"> · </span>',
            )}</p>`
          : ""
      }
      ${
        book.takeaway
          ? `<div class="takeaway"><span class="takeaway-label">Takeaway</span><p>${esc(
              book.takeaway,
            )}</p></div>`
          : ""
      }
      <div class="book-foot">
        <div class="rating" role="group" aria-label="Rating for ${title}">
          <div class="stars">${stars}</div>
          <span class="rating-value">${
            book.rating ? `${book.rating} out of 5` : "Unrated"
          }</span>
          <button type="button" class="clear-rating" data-action="rate" data-id="${
            book.id
          }" data-rating="0" aria-label="Clear rating" ${
            book.rating ? "" : "disabled"
          }>Clear</button>
        </div>
        <div class="book-actions">
          <button type="button" data-action="edit" data-id="${book.id}">Edit</button>
          <button type="button" class="danger" data-action="delete" data-id="${book.id}">Delete</button>
        </div>
      </div>
    </article>`;
}

function emptyState() {
  if (!data.books.length) {
    return `<div class="empty">
        <h3>No books yet</h3>
        <p>Add a book to start your reading log. Everything stays in this browser.</p>
        <button type="button" class="primary" data-action="add">+ Add book</button>
      </div>`;
  }
  const copy = {
    reading: "No books are marked as reading right now.",
    finished: "No finished books yet.",
    want: "Nothing on your want-to-read list yet.",
  };
  return `<div class="empty">
      <h3>Nothing here</h3>
      <p>${copy[filter] || "No books to show."}</p>
      <button type="button" data-action="filter" data-filter="all">Show all books</button>
    </div>`;
}

function render(focusSelector = null) {
  const active = document.activeElement;
  let restore = null;
  if (!focusSelector && active?.closest?.("main") && active.dataset?.action) {
    const { action, id, rating, filter: activeFilter } = active.dataset;
    if (action === "filter" && activeFilter) {
      restore = `[data-action="filter"][data-filter="${activeFilter}"]`;
    } else if (action === "rate" && id) {
      restore = `[data-action="rate"][data-id="${id}"][data-rating="${
        rating ?? "0"
      }"]`;
    } else if (id) {
      restore = `[data-action="${action}"][data-id="${id}"]`;
    }
  }

  renderStats();
  renderFilters();
  const books = filterBooks(data.books, filter);
  $("#book-list").innerHTML = books.length
    ? books.map(bookCard).join("")
    : emptyState();

  const target =
    (focusSelector && $(focusSelector)) ||
    (restore && $(restore)) ||
    (focusSelector && $('[data-action="add"]'));
  if (target && !target.disabled) target.focus({ preventScroll: true });
}

function showBookError(message) {
  bookError.textContent = message;
}

function setFormValue(name, value) {
  const field = bookForm.elements.namedItem(name);
  if (field) field.value = value;
}

function openBookDialog(book = null) {
  editingId = book ? book.id : null;
  const defaults = {
    title: book?.title ?? "",
    author: book?.author ?? "",
    status: book?.status ?? "want",
    startedOn: book?.startedOn ?? "",
    finishedOn: book?.finishedOn ?? "",
    rating: String(book?.rating ?? 0),
    takeaway: book?.takeaway ?? "",
  };
  setFormValue("title", defaults.title);
  setFormValue("author", defaults.author);
  setFormValue("status", defaults.status);
  setFormValue("startedOn", defaults.startedOn);
  setFormValue("finishedOn", defaults.finishedOn);
  setFormValue("rating", defaults.rating);
  setFormValue("takeaway", defaults.takeaway);
  lastStatus = defaults.status;
  showBookError("");
  $("#book-dialog-title").textContent = book ? "Edit book" : "Add book";
  bookDialog.showModal();
  bookForm.elements.namedItem("title").focus();
}

function requestCloseBookDialog() {
  if (bookDialog.open) bookDialog.close();
}

bookForm.elements.namedItem("status").addEventListener("change", (event) => {
  const status = event.target.value;
  const updated = applyStatusDates(
    {
      status,
      startedOn: bookForm.elements.namedItem("startedOn").value,
      finishedOn: bookForm.elements.namedItem("finishedOn").value,
    },
    localDate(),
    lastStatus,
  );
  setFormValue("startedOn", updated.startedOn);
  setFormValue("finishedOn", updated.finishedOn);
  lastStatus = status;
});

bookForm.addEventListener("input", () => {
  if (bookError.textContent) showBookError("");
});

bookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showBookError("");
  const form = Object.fromEntries(new FormData(bookForm));
  const title = String(form.title ?? "").trim();
  const author = String(form.author ?? "").trim();
  const takeaway = String(form.takeaway ?? "").trim();
  const status = String(form.status ?? "");
  const startedOn = String(form.startedOn ?? "");
  const finishedOn = String(form.finishedOn ?? "");
  const rating = Number(form.rating);

  if (!title) return showBookError("Enter a title.");
  if (title.length > LIMITS.title) {
    return showBookError(
      `Keep the title to ${LIMITS.title} characters or fewer.`,
    );
  }
  if (author.length > LIMITS.author) {
    return showBookError(
      `Keep the author to ${LIMITS.author} characters or fewer.`,
    );
  }
  if (takeaway.length > LIMITS.takeaway) {
    return showBookError(
      `Keep the takeaway to ${LIMITS.takeaway} characters or fewer.`,
    );
  }
  if (!STATUSES.includes(status)) return showBookError("Choose a status.");
  if (startedOn && !isDateString(startedOn)) {
    return showBookError("Enter a valid start date.");
  }
  if (finishedOn && !isDateString(finishedOn)) {
    return showBookError("Enter a valid finish date.");
  }
  if (startedOn && finishedOn && finishedOn < startedOn) {
    return showBookError("Finished date cannot be before started date.");
  }
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
    return showBookError("Choose a rating from 0 to 5.");
  }

  const today = localDate();
  const fields = { title, author, status, startedOn, finishedOn, rating, takeaway };
  const existing = editingId
    ? data.books.find((book) => book.id === editingId)
    : null;
  let next;
  let bookId;
  try {
    if (existing) {
      bookId = existing.id;
      next = editBook(data, existing.id, fields, today);
    } else {
      bookId = newId();
      next = addBook(data, fields, {
        id: bookId,
        createdAt: new Date().toISOString(),
        today,
      });
    }
  } catch (err) {
    return showBookError(err.message || "Could not save this book.");
  }

  const savedBook = next.books.find((book) => book.id === bookId);
  if (filter !== "all" && filter !== savedBook.status) {
    filter = savedBook.status === "abandoned" ? "all" : savedBook.status;
  }
  bookDialog.close();
  try {
    persist(
      next,
      existing ? "Book updated." : "Book added.",
      `[data-action="edit"][data-id="${bookId}"]`,
    );
  } catch (err) {
    announce(err.message || "Could not save this book.", "error");
  }
});

function handleRate(id, rating) {
  try {
    const next = rateBook(data, id, rating);
    const focus =
      rating === 0
        ? `[data-action="rate"][data-id="${id}"][data-rating="1"]`
        : `[data-action="rate"][data-id="${id}"][data-rating="${rating}"]`;
    persist(
      next,
      rating === 0 ? "Rating cleared." : `Rated ${rating} out of 5.`,
      focus,
    );
  } catch (err) {
    announce(err.message || "Could not update the rating.", "error");
  }
}

function confirmAction({ title, message, confirmLabel, danger = false, onConfirm }) {
  pendingConfirm = onConfirm;
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  const submit = $("#confirm-submit");
  submit.textContent = confirmLabel;
  submit.className = danger ? "danger" : "primary";
  if (!confirmDialog.open) confirmDialog.showModal();
  confirmDialog.querySelector('[data-action="confirm-cancel"]').focus();
}

function cancelConfirm() {
  pendingConfirm = null;
  if (confirmDialog.open) confirmDialog.close();
}

confirmForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const action = pendingConfirm;
  pendingConfirm = null;
  confirmDialog.close();
  if (action) {
    try {
      action();
    } catch (err) {
      announce(err.message || "Could not complete that action.", "error");
    }
  }
});

confirmDialog.addEventListener("close", () => {
  pendingConfirm = null;
});

function openDelete(book) {
  confirmAction({
    title: "Delete book?",
    message: `Remove “${book.title}” from your Reading Log? This cannot be undone.`,
    confirmLabel: "Delete book",
    danger: true,
    onConfirm: () => {
      const next = deleteBook(data, book.id);
      const focus = `[data-action="filter"][data-filter="${filter}"]`;
      persist(next, `Deleted “${book.title}”.`, focus);
    },
  });
}

function openBackupDialog() {
  $("#backup-error").textContent = "";
  $("#backup-status").textContent = "";
  const input = $("#import-file");
  input.value = "";
  backupDialog.showModal();
  $("#download-backup").focus();
}

function exportBackup() {
  const errorEl = $("#backup-error");
  const statusLine = $("#backup-status");
  errorEl.textContent = "";
  statusLine.textContent = "";
  try {
    const body = serializeBackup(data);
    const url = URL.createObjectURL(
      new Blob([body], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `reading-log-${localDate()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusLine.textContent = "Backup downloaded.";
  } catch {
    errorEl.textContent = "Could not create the backup.";
  }
}

function askRestore(parsed) {
  const count = parsed.books.length;
  const existing = data.books.length;
  backupDialog.close();
  confirmAction({
    title: "Replace books with this backup?",
    message: `Replace your ${existing} saved ${
      existing === 1 ? "book" : "books"
    } with ${count} ${count === 1 ? "book" : "books"} from this backup?`,
    confirmLabel: "Restore backup",
    danger: false,
    onConfirm: () => {
      filter = defaultFilter(parsed.books);
      persist(
        parsed,
        `Backup restored: ${count} ${count === 1 ? "book" : "books"} loaded.`,
        `[data-action="filter"][data-filter="${filter}"]`,
      );
    },
  });
}

$("#import-file").addEventListener("change", async (event) => {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  const errorEl = $("#backup-error");
  errorEl.textContent = "";
  $("#backup-status").textContent = "";
  try {
    const text = await file.text();
    const parsed = parseBackup(text);
    input.value = "";
    if (backupDialog.open) askRestore(parsed);
  } catch (err) {
    input.value = "";
    errorEl.textContent =
      err.message || "Could not restore that backup. Check the file.";
  }
});

bookDialog
  .querySelector('[data-action="close-book"]')
  .addEventListener("click", requestCloseBookDialog);

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id, rating, filter: chosenFilter } = button.dataset;
  switch (action) {
    case "add":
      openBookDialog();
      break;
    case "backup":
      openBackupDialog();
      break;
    case "filter":
      if (!FILTERS.includes(chosenFilter)) return;
      filter = chosenFilter;
      render(
        `[data-action="filter"][data-filter="${chosenFilter}"]`,
      );
      break;
    case "edit": {
      const book = data.books.find((item) => item.id === id);
      if (book) openBookDialog(book);
      break;
    }
    case "delete": {
      const book = data.books.find((item) => item.id === id);
      if (book) openDelete(book);
      break;
    }
    case "rate":
      handleRate(id, Number(rating));
      break;
    case "close-backup":
      if (backupDialog.open) backupDialog.close();
      break;
    case "download-backup":
      exportBackup();
      break;
    case "confirm-cancel":
      cancelConfirm();
      break;
    default:
      break;
  }
});

const loadMessage = load();
filter = defaultFilter(data.books);
render();
if (loadMessage) announce(loadMessage, "warn");
