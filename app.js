const STORAGE_KEY = "simple_expenses_v1";

const CATEGORIES = ["Food", "Transport", "Shopping", "Bills", "Other"];
const PAYMENT_MODES = ["UPI", "Cash", "Card"];
const CATEGORY_COLORS = {
  Food: "#2f6f5e",
  Transport: "#3d5a80",
  Shopping: "#8c5a3c",
  Bills: "#6b5b7b",
  Other: "#8a8a82",
};

const form = document.getElementById("expense-form");
const amountInput = document.getElementById("amount");
const descInput = document.getElementById("description");
const categoryInput = document.getElementById("category");
const paymentModeInput = document.getElementById("payment-mode");
const dateInput = document.getElementById("date");

const totalAmountEl = document.getElementById("total-amount");
const countEl = document.getElementById("expense-count");
const listEl = document.getElementById("expense-list");
const emptyEl = document.getElementById("empty-state");
const controlsEl = document.getElementById("controls");
const searchInput = document.getElementById("search-input");
const filterCategoryEl = document.getElementById("filter-category");
const filterMonthEl = document.getElementById("filter-month");
const summaryEl = document.getElementById("category-summary");
const breakdownBarEl = document.getElementById("breakdown-bar");
const breakdownPillsEl = document.getElementById("breakdown-pills");
const footerEl = document.getElementById("footer");
const exportBtn = document.getElementById("export-btn");
const clearBtn = document.getElementById("clear-btn");

let expenses = loadExpenses();
let confirmClear = false;
let editingId = null;

dateInput.value = getTodayISO();
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const amount = Number.parseFloat(amountInput.value);
  const description = descInput.value.trim();
  const category = categoryInput.value;
  const paymentMode = paymentModeInput.value;
  const date = dateInput.value || getTodayISO();

  if (!Number.isFinite(amount) || amount <= 0 || !description) {
    return;
  }

  expenses.unshift({
    id: generateId(),
    amount: roundCurrency(amount),
    description,
    category,
    paymentMode,
    date,
    createdAt: Date.now(),
  });

  saveExpenses();
  resetClearConfirm();
  editingId = null;

  amountInput.value = "";
  descInput.value = "";
  amountInput.focus();

  render();
});

searchInput.addEventListener("input", () => {
  editingId = null;
  render();
});
filterCategoryEl.addEventListener("change", () => {
  editingId = null;
  render();
});
filterMonthEl.addEventListener("change", () => {
  editingId = null;
  render();
});

listEl.addEventListener("click", (event) => {
  const deleteBtn = event.target.closest("[data-delete-id]");
  if (deleteBtn) {
    const id = deleteBtn.getAttribute("data-delete-id");
    expenses = expenses.filter((item) => item.id !== id);
    if (editingId === id) editingId = null;
    saveExpenses();
    resetClearConfirm();
    render();
    return;
  }

  const cancelBtn = event.target.closest("[data-cancel-edit]");
  if (cancelBtn) {
    editingId = null;
    render();
    return;
  }

  const row = event.target.closest("[data-expense-id]");
  if (!row) return;

  const id = row.getAttribute("data-expense-id");
  if (editingId === id) return;

  editingId = id;
  render();

  const editDesc = listEl.querySelector(`[data-edit-desc="${id}"]`);
  if (editDesc) editDesc.focus();
});

listEl.addEventListener("submit", (event) => {
  const editForm = event.target.closest("[data-edit-form]");
  if (!editForm) return;
  event.preventDefault();

  const id = editForm.getAttribute("data-edit-form");
  const amount = Number.parseFloat(editForm.elements.amount.value);
  const description = editForm.elements.description.value.trim();
  const category = editForm.elements.category.value;
  const paymentMode = editForm.elements.paymentMode.value;
  const date = editForm.elements.date.value;

  if (!Number.isFinite(amount) || amount <= 0 || !description || !date) {
    return;
  }

  expenses = expenses.map((item) =>
    item.id === id
      ? {
          ...item,
          amount: roundCurrency(amount),
          description,
          category,
          paymentMode,
          date,
        }
      : item
  );

  editingId = null;
  saveExpenses();
  resetClearConfirm();
  render();
});

listEl.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && editingId !== null) {
    editingId = null;
    render();
  }
});

exportBtn.addEventListener("click", () => {
  const visible = getSortedFilteredExpenses();
  if (visible.length === 0) return;

  const header = ["Date", "Category", "Payment Mode", "Description", "Amount (₹)"];
  const rows = visible.map((item) => [
    item.date,
    item.category,
    item.paymentMode || "",
    escapeCsv(item.description),
    escapeCsv(formatCurrency(item.amount)),
  ]);

  const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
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
  editingId = null;
  saveExpenses();
  resetClearConfirm();
  searchInput.value = "";
  filterCategoryEl.value = "all";
  filterMonthEl.value = "all";
  render();
});

function render() {
  updateMonthFilterOptions();

  const hasAny = expenses.length > 0;
  controlsEl.hidden = !hasAny;
  footerEl.hidden = !hasAny;

  const visible = getSortedFilteredExpenses();
  const total = visible.reduce((sum, item) => sum + item.amount, 0);
  totalAmountEl.textContent = formatCurrency(total);
  countEl.textContent = `${visible.length} ${visible.length === 1 ? "expense" : "expenses"}`;

  renderCategorySummary(visible, total);

  listEl.innerHTML = "";
  emptyEl.hidden = visible.length > 0;
  emptyEl.textContent = hasAny
    ? "No expenses match this filter."
    : "No expenses yet. Add one above.";

  for (const item of visible) {
    if (item.id === editingId) {
      listEl.appendChild(createEditRow(item));
    } else {
      listEl.appendChild(createDisplayRow(item));
    }
  }
}

function createDisplayRow(item) {
  const li = document.createElement("li");
  li.className = "expense-item";
  li.setAttribute("data-expense-id", item.id);
  li.title = "Click to edit";

  const info = document.createElement("div");
  info.className = "expense-info";

  const desc = document.createElement("div");
  desc.className = "expense-desc";
  desc.textContent = item.description;

  const meta = document.createElement("div");
  meta.className = "expense-meta";

  const catDate = document.createElement("span");
  catDate.textContent = `${item.category} · ${formatDate(item.date)}`;
  meta.appendChild(catDate);

  if (item.paymentMode) {
    const modeTag = document.createElement("span");
    modeTag.className = "mode-tag";
    modeTag.textContent = item.paymentMode;
    meta.appendChild(modeTag);
  }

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
  return li;
}

function createEditRow(item) {
  const li = document.createElement("li");
  li.className = "expense-item is-editing";
  li.setAttribute("data-expense-id", item.id);

  const editForm = document.createElement("form");
  editForm.className = "edit-form";
  editForm.setAttribute("data-edit-form", item.id);

  const amountWrap = document.createElement("div");
  amountWrap.className = "input-group amount-group";
  const prefix = document.createElement("span");
  prefix.className = "currency-prefix";
  prefix.textContent = "₹";
  const amtInput = document.createElement("input");
  amtInput.type = "number";
  amtInput.name = "amount";
  amtInput.step = "0.01";
  amtInput.min = "0.01";
  amtInput.placeholder = "0.00";
  amtInput.value = item.amount.toFixed(2);
  amtInput.required = true;
  amtInput.setAttribute("aria-label", "Amount in Rupees");
  amountWrap.append(prefix, amtInput);

  const descWrap = document.createElement("div");
  descWrap.className = "input-group edit-desc-group";
  const dInput = document.createElement("input");
  dInput.type = "text";
  dInput.name = "description";
  dInput.maxLength = 80;
  dInput.value = item.description;
  dInput.required = true;
  dInput.setAttribute("data-edit-desc", item.id);
  dInput.setAttribute("aria-label", "Description");
  descWrap.appendChild(dInput);

  const catSelect = createSelect("category", CATEGORIES, item.category, "Category");
  const modeSelect = createSelect(
    "paymentMode",
    PAYMENT_MODES,
    item.paymentMode || "UPI",
    "Payment mode"
  );

  const dDate = document.createElement("input");
  dDate.type = "date";
  dDate.name = "date";
  dDate.value = item.date;
  dDate.required = true;
  dDate.setAttribute("aria-label", "Date");

  const actions = document.createElement("div");
  actions.className = "edit-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "mini-btn";
  cancelBtn.setAttribute("data-cancel-edit", "");
  cancelBtn.textContent = "Cancel";

  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "mini-btn primary";
  saveBtn.textContent = "Save";

  actions.append(cancelBtn, saveBtn);
  editForm.append(amountWrap, descWrap, catSelect, modeSelect, dDate, actions);
  li.appendChild(editForm);
  return li;
}

function createSelect(name, options, selectedValue, label) {
  const select = document.createElement("select");
  select.name = name;
  select.setAttribute("aria-label", label);
  const allOptions = options.includes(selectedValue)
    ? options
    : [selectedValue, ...options];
  for (const val of allOptions) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = val;
    if (val === selectedValue) opt.selected = true;
    select.appendChild(opt);
  }
  return select;
}

function renderCategorySummary(visible, total) {
  breakdownBarEl.innerHTML = "";
  breakdownPillsEl.innerHTML = "";

  if (visible.length === 0 || total <= 0) {
    summaryEl.hidden = true;
    return;
  }

  summaryEl.hidden = false;

  const totalsByCategory = new Map();
  for (const item of visible) {
    totalsByCategory.set(
      item.category,
      (totalsByCategory.get(item.category) || 0) + item.amount
    );
  }

  const entries = Array.from(totalsByCategory.entries()).sort((a, b) => b[1] - a[1]);

  for (const [category, amount] of entries) {
    const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.Other;
    const pct = (amount / total) * 100;

    const segment = document.createElement("div");
    segment.className = "breakdown-segment";
    segment.style.width = `${pct}%`;
    segment.style.backgroundColor = color;
    segment.title = `${category}: ${formatCurrency(amount)} (${Math.round(pct)}%)`;
    breakdownBarEl.appendChild(segment);

    const pill = document.createElement("span");
    pill.className = "breakdown-pill";

    const dot = document.createElement("span");
    dot.className = "pill-dot";
    dot.style.backgroundColor = color;

    const label = document.createElement("span");
    label.textContent = category;

    const val = document.createElement("strong");
    val.textContent = formatCurrency(amount);

    pill.append(dot, label, val);
    breakdownPillsEl.appendChild(pill);
  }
}

function getSortedFilteredExpenses() {
  const query = searchInput.value.trim().toLowerCase();
  const category = filterCategoryEl.value;
  const month = filterMonthEl.value;

  return expenses
    .filter((item) => {
      if (query && !item.description.toLowerCase().includes(query)) return false;
      if (category !== "all" && item.category !== category) return false;
      if (month !== "all" && !item.date.startsWith(month)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

function updateMonthFilterOptions() {
  const currentSelection = filterMonthEl.value;
  const months = Array.from(
    new Set(expenses.map((item) => (item.date || "").slice(0, 7)).filter(Boolean))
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
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        id: String(item.id || generateId()),
        amount: Number(item.amount) || 0,
        description: String(item.description || ""),
        category: String(item.category || "Other"),
        paymentMode: item.paymentMode ? String(item.paymentMode) : "",
        date: String(item.date || getTodayISO()),
        createdAt: Number(item.createdAt) || 0,
      }))
      .filter((item) => item.amount > 0 && item.description);
  } catch {
    return [];
  }
}

function saveExpenses() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}

function getTodayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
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
