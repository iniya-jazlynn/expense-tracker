const STORAGE_KEY = "simple_expenses_v1";

const form = document.getElementById("expense-form");
const amountInput = document.getElementById("amount");
const descInput = document.getElementById("description");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");

const totalAmountEl = document.getElementById("total-amount");
const countEl = document.getElementById("expense-count");
const listEl = document.getElementById("expense-list");
const emptyEl = document.getElementById("empty-state");
const controlsEl = document.getElementById("controls");
const footerEl = document.getElementById("footer");
const filterCategoryEl = document.getElementById("filter-category");
const filterMonthEl = document.getElementById("filter-month");
const exportBtn = document.getElementById("export-btn");
const clearBtn = document.getElementById("clear-btn");

let expenses = loadExpenses();
let confirmClear = false;

dateInput.value = getTodayISO();
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const amount = Number.parseFloat(amountInput.value);
  const description = descInput.value.trim();
  const category = categoryInput.value;
  const date = dateInput.value || getTodayISO();

  if (!Number.isFinite(amount) || amount <= 0 || !description) {
    return;
  }

  expenses.unshift({
    id: generateId(),
    amount: Math.round(amount * 100) / 100,
    description,
    category,
    date,
    createdAt: Date.now(),
  });

  saveExpenses();
  resetClearConfirm();

  amountInput.value = "";
  descInput.value = "";
  amountInput.focus();

  render();
});

filterCategoryEl.addEventListener("change", render);
filterMonthEl.addEventListener("change", render);

listEl.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-delete-id]");
  if (!btn) return;

  const id = btn.getAttribute("data-delete-id");
  expenses = expenses.filter((item) => item.id !== id);
  saveExpenses();
  resetClearConfirm();
  render();
});

exportBtn.addEventListener("click", () => {
  const visible = getFilteredExpenses();
  if (visible.length === 0) return;

  const header = ["Date", "Category", "Description", "Amount"];
  const rows = visible.map((item) => [
    item.date,
    item.category,
    escapeCsv(item.description),
    item.amount.toFixed(2),
  ]);

  const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `expenses-${getTodayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

clearBtn.addEventListener("click", () => {
  if (!confirmClear) {
    confirmClear = true;
    clearBtn.textContent = "Click again to confirm";
    return;
  }

  expenses = [];
  saveExpenses();
  resetClearConfirm();
  filterCategoryEl.value = "all";
  filterMonthEl.value = "all";
  render();
});

function render() {
  updateMonthFilterOptions();

  const hasAny = expenses.length > 0;
  controlsEl.hidden = !hasAny;
  footerEl.hidden = !hasAny;

  const visible = getFilteredExpenses().sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  const total = visible.reduce((sum, item) => sum + item.amount, 0);
  totalAmountEl.textContent = formatCurrency(total);
  countEl.textContent = `${visible.length} ${visible.length === 1 ? "expense" : "expenses"}`;

  listEl.innerHTML = "";
  emptyEl.hidden = visible.length > 0;
  emptyEl.textContent = hasAny
    ? "No expenses match this filter."
    : "No expenses yet. Add one above.";

  for (const item of visible) {
    const li = document.createElement("li");
    li.className = "expense-item";

    const info = document.createElement("div");
    info.className = "expense-info";

    const desc = document.createElement("div");
    desc.className = "expense-desc";
    desc.textContent = item.description;

    const meta = document.createElement("div");
    meta.className = "expense-meta";
    meta.textContent = `${item.category} · ${formatDate(item.date)}`;

    info.append(desc, meta);

    const right = document.createElement("div");
    right.className = "expense-right";

    const amount = document.createElement("span");
    amount.className = "expense-amount";
    amount.textContent = formatCurrency(item.amount);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete-btn";
    del.setAttribute("data-delete-id", item.id);
    del.setAttribute("aria-label", `Delete ${item.description}`);
    del.textContent = "×";

    right.append(amount, del);
    li.append(info, right);
    listEl.appendChild(li);
  }
}

function getFilteredExpenses() {
  const category = filterCategoryEl.value;
  const month = filterMonthEl.value;

  return expenses.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (month !== "all" && !item.date.startsWith(month)) return false;
    return true;
  });
}

function updateMonthFilterOptions() {
  const currentSelection = filterMonthEl.value;
  const months = Array.from(
    new Set(expenses.map((item) => item.date.slice(0, 7)))
  ).sort((a, b) => b.localeCompare(a));

  filterMonthEl.innerHTML = '<option value="all">All time</option>';

  for (const month of months) {
    const opt = document.createElement("option");
    opt.value = month;
    opt.textContent = formatMonthLabel(month);
    filterMonthEl.appendChild(opt);
  }

  filterMonthEl.value = months.includes(currentSelection) ? currentSelection : "all";
}

function resetClearConfirm() {
  confirmClear = false;
  clearBtn.textContent = "Clear all";
}

function loadExpenses() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveExpenses() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function getTodayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function formatDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}

function escapeCsv(value) {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
