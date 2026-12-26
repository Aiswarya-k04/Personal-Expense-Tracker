const SUPABASE_URL = "https://mjpurmeaubxevkattrel.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_mqgSsYBtYpUq4sWY4B0hlQ_PJeokvnA";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const CATEGORY_COLORS = {
  "Food & Dining": "#7a1c2e",
  Transport: "#9c6644",
  Shopping: "#6d3b47",
  "Bills & Utilities": "#a44a3f",
  Entertainment: "#8c4a60",
  Health: "#4a6b5d",
  Other: "#7d6b66",
};

const state = {
  user: null,
  expenses: [],
  monthlyBudget: 1000,
  authMode: "login", // "login" | "register"
  isLoadingData: false,
};

// Auth DOM elements
const authSection = document.getElementById("authSection");
const appDashboard = document.getElementById("appDashboard");
const userControls = document.getElementById("userControls");
const userEmailEl = document.getElementById("userEmail");
const signOutBtn = document.getElementById("signOutBtn");

const loginTabBtn = document.getElementById("loginTabBtn");
const registerTabBtn = document.getElementById("registerTabBtn");
const authForm = document.getElementById("authForm");
const authEmailInput = document.getElementById("authEmail");
const authPasswordInput = document.getElementById("authPassword");
const confirmPasswordGroup = document.getElementById("confirmPasswordGroup");
const authConfirmPasswordInput = document.getElementById("authConfirmPassword");
const authMessageEl = document.getElementById("authMessage");
const authSubmitBtn = document.getElementById("authSubmitBtn");

// Expense DOM elements
const expenseForm = document.getElementById("expenseForm");
const formTitle = document.getElementById("formTitle");
const editingIdInput = document.getElementById("editingId");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const dateInput = document.getElementById("date");
const categoryInput = document.getElementById("category");
const notesInput = document.getElementById("notes");
const formError = document.getElementById("formError");
const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const totalSpentEl = document.getElementById("totalSpent");
const totalCountMetaEl = document.getElementById("totalCountMeta");
const monthSpentEl = document.getElementById("monthSpent");
const monthLabelEl = document.getElementById("monthLabel");
const budgetRemainingEl = document.getElementById("budgetRemaining");
const budgetProgressEl = document.getElementById("budgetProgress");
const budgetMetaEl = document.getElementById("budgetMeta");
const topCategoryEl = document.getElementById("topCategory");
const topCategoryAmountEl = document.getElementById("topCategoryAmount");

const categoryBreakdownEl = document.getElementById("categoryBreakdown");
const expenseListEl = document.getElementById("expenseList");
const filteredTotalMetaEl = document.getElementById("filteredTotalMeta");

const searchInput = document.getElementById("searchInput");
const filterCategory = document.getElementById("filterCategory");
const filterMonth = document.getElementById("filterMonth");
const sortBy = document.getElementById("sortBy");

const exportCsvBtn = document.getElementById("exportCsvBtn");
const clearAllBtn = document.getElementById("clearAllBtn");
const editBudgetBtn = document.getElementById("editBudgetBtn");
const budgetModal = document.getElementById("budgetModal");
const budgetForm = document.getElementById("budgetForm");
const budgetInput = document.getElementById("budgetInput");
const closeBudgetModal = document.getElementById("closeBudgetModal");

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCurrentMonthISO() {
  return getTodayISO().slice(0, 7);
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isRegister = mode === "register";
  loginTabBtn.classList.toggle("active", !isRegister);
  loginTabBtn.setAttribute("aria-selected", String(!isRegister));
  registerTabBtn.classList.toggle("active", isRegister);
  registerTabBtn.setAttribute("aria-selected", String(isRegister));

  confirmPasswordGroup.classList.toggle("hidden", !isRegister);
  authConfirmPasswordInput.required = isRegister;
  authPasswordInput.autocomplete = isRegister ? "new-password" : "current-password";
  authSubmitBtn.textContent = isRegister ? "Create Account" : "Sign In";
  clearAuthMessage();
}

function showAuthMessage(text, type = "error") {
  authMessageEl.textContent = text;
  authMessageEl.className = `auth-message ${type}`;
}

function clearAuthMessage() {
  authMessageEl.textContent = "";
  authMessageEl.className = "auth-message hidden";
}

function updateAuthUI() {
  const isLoggedIn = Boolean(state.user);
  authSection.classList.toggle("hidden", isLoggedIn);
  appDashboard.classList.toggle("hidden", !isLoggedIn);
  userControls.classList.toggle("hidden", !isLoggedIn);

  if (isLoggedIn) {
    userEmailEl.textContent = state.user.email || "Signed in";
  } else {
    userEmailEl.textContent = "";
    state.expenses = [];
    state.monthlyBudget = 1000;
    resetForm();
  }
}

async function loadUserData() {
  if (!state.user) return;
  state.isLoadingData = true;
  expenseListEl.innerHTML = `<div class="empty-state"><p>Loading your expenses...</p></div>`;

  try {
    const [expensesRes, settingsRes] = await Promise.all([
      supabaseClient
        .from("expenses")
        .select("id, description, amount, date, category, notes, created_at")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabaseClient
        .from("user_settings")
        .select("monthly_budget")
        .eq("user_id", state.user.id)
        .maybeSingle(),
    ]);

    if (expensesRes.error) throw expensesRes.error;
    if (settingsRes.error) throw settingsRes.error;

    state.expenses = (expensesRes.data || []).map((row) => ({
      id: row.id,
      description: row.description,
      amount: Number(row.amount),
      date: row.date,
      category: row.category,
      notes: row.notes || "",
      createdAt: new Date(row.created_at).getTime(),
    }));

    state.monthlyBudget = settingsRes.data
      ? Number(settingsRes.data.monthly_budget)
      : 1000;
  } catch (err) {
    console.error("Failed to load user data:", err);
    showError(err.message || "Could not load expenses from Supabase.");
  } finally {
    state.isLoadingData = false;
    render();
  }
}

function getFilteredExpenses() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedCategory = filterCategory.value;
  const selectedMonth = filterMonth.value;
  const sort = sortBy.value;

  const filtered = state.expenses.filter((item) => {
    if (selectedCategory !== "all" && item.category !== selectedCategory) {
      return false;
    }
    if (selectedMonth && !item.date.startsWith(selectedMonth)) {
      return false;
    }
    if (query) {
      const haystack = `${item.description} ${item.notes || ""}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (sort) {
      case "date-asc":
        return a.date.localeCompare(b.date) || a.createdAt - b.createdAt;
      case "amount-desc":
        return b.amount - a.amount;
      case "amount-asc":
        return a.amount - b.amount;
      case "date-desc":
      default:
        return b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
    }
  });

  return filtered;
}

function renderSummary() {
  const total = state.expenses.reduce((sum, item) => sum + item.amount, 0);
  totalSpentEl.textContent = formatCurrency(total);
  totalCountMetaEl.textContent = `${state.expenses.length} ${
    state.expenses.length === 1 ? "transaction" : "transactions"
  }`;

  const currentMonth = getCurrentMonthISO();
  const monthDate = new Date(`${currentMonth}-01T00:00:00`);
  monthLabelEl.textContent = monthDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const monthTotal = state.expenses
    .filter((item) => item.date.startsWith(currentMonth))
    .reduce((sum, item) => sum + item.amount, 0);
  monthSpentEl.textContent = formatCurrency(monthTotal);

  const remaining = state.monthlyBudget - monthTotal;
  const ratio = state.monthlyBudget > 0 ? (monthTotal / state.monthlyBudget) * 100 : 0;

  budgetRemainingEl.textContent =
    remaining >= 0
      ? `${formatCurrency(remaining)} left`
      : `${formatCurrency(Math.abs(remaining))} over`;
  budgetMetaEl.textContent = `Budget: ${formatCurrency(state.monthlyBudget)}`;

  budgetProgressEl.style.width = `${Math.min(100, Math.max(0, ratio))}%`;
  budgetProgressEl.classList.remove("warning", "over");
  if (ratio >= 100) {
    budgetProgressEl.classList.add("over");
  } else if (ratio >= 80) {
    budgetProgressEl.classList.add("warning");
  }

  const totalsByCategory = {};
  for (const item of state.expenses) {
    totalsByCategory[item.category] = (totalsByCategory[item.category] || 0) + item.amount;
  }
  const topEntry = Object.entries(totalsByCategory).sort((a, b) => b[1] - a[1])[0];
  if (topEntry) {
    topCategoryEl.textContent = topEntry[0];
    topCategoryAmountEl.textContent = formatCurrency(topEntry[1]);
  } else {
    topCategoryEl.textContent = "—";
    topCategoryAmountEl.textContent = "$0.00";
  }
}

function renderBreakdown(filteredExpenses) {
  if (filteredExpenses.length === 0) {
    categoryBreakdownEl.innerHTML = `<p class="empty-text">No expenses match the current filter.</p>`;
    return;
  }

  const grandTotal = filteredExpenses.reduce((sum, item) => sum + item.amount, 0);
  const byCategory = {};
  for (const item of filteredExpenses) {
    byCategory[item.category] = (byCategory[item.category] || 0) + item.amount;
  }

  const sorted = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  categoryBreakdownEl.innerHTML = sorted
    .map(([category, amount]) => {
      const pct = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;
      const color = CATEGORY_COLORS[category] || "#64748b";
      return `
        <div class="breakdown-item">
          <div class="breakdown-top">
            <span class="breakdown-name">
              <span class="cat-dot" style="background-color: ${color}"></span>
              ${escapeHtml(category)}
            </span>
            <span><strong>${formatCurrency(amount)}</strong> (${pct}%)</span>
          </div>
          <div class="breakdown-bar-track">
            <div class="breakdown-bar-fill" style="width: ${pct}%; background-color: ${color}"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderExpenseList(filteredExpenses) {
  const filteredTotal = filteredExpenses.reduce((sum, item) => sum + item.amount, 0);
  filteredTotalMetaEl.textContent = `${filteredExpenses.length} ${
    filteredExpenses.length === 1 ? "item" : "items"
  } • ${formatCurrency(filteredTotal)}`;

  if (filteredExpenses.length === 0) {
    const emptyMsg =
      state.expenses.length === 0
        ? "No expenses recorded yet."
        : "No expenses match your filters.";
    const emptySub =
      state.expenses.length === 0
        ? "Add your first expense using the form."
        : "Try clearing your search or category filter.";
    expenseListEl.innerHTML = `
      <div class="empty-state">
        <p>${emptyMsg}</p>
        <span>${emptySub}</span>
      </div>
    `;
    return;
  }

  expenseListEl.innerHTML = filteredExpenses
    .map((item) => {
      const color = CATEGORY_COLORS[item.category] || "#64748b";
      const formattedDate = new Date(`${item.date}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const notesHtml = item.notes ? ` • ${escapeHtml(item.notes)}` : "";
      return `
        <article class="expense-item" data-id="${escapeHtml(item.id)}">
          <div class="expense-info">
            <div class="expense-title-row">
              <span class="expense-desc">${escapeHtml(item.description)}</span>
              <span class="category-badge" style="background-color: ${color}">
                ${escapeHtml(item.category)}
              </span>
            </div>
            <div class="expense-meta">${formattedDate}${notesHtml}</div>
          </div>
          <div class="expense-right">
            <span class="expense-amount">${formatCurrency(item.amount)}</span>
            <div class="expense-actions">
              <button type="button" class="icon-btn edit-btn" data-id="${escapeHtml(item.id)}">Edit</button>
              <button type="button" class="icon-btn delete delete-btn" data-id="${escapeHtml(item.id)}">Delete</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function render() {
  if (!state.user) return;
  const filtered = getFilteredExpenses();
  renderSummary();
  renderBreakdown(filtered);
  renderExpenseList(filtered);
}

function resetForm() {
  editingIdInput.value = "";
  expenseForm.reset();
  dateInput.value = getTodayISO();
  formTitle.textContent = "Add Expense";
  submitBtn.textContent = "Add Expense";
  cancelEditBtn.classList.add("hidden");
  formError.classList.add("hidden");
  formError.textContent = "";
}

function showError(message) {
  formError.textContent = message;
  formError.classList.remove("hidden");
}

// Auth Event Listeners
loginTabBtn.addEventListener("click", () => setAuthMode("login"));
registerTabBtn.addEventListener("click", () => setAuthMode("register"));

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearAuthMessage();

  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;
  const confirmPassword = authConfirmPasswordInput.value;

  if (!email) {
    showAuthMessage("Please enter your email address.");
    authEmailInput.focus();
    return;
  }
  if (password.length < 6) {
    showAuthMessage("Password must be at least 6 characters.");
    authPasswordInput.focus();
    return;
  }
  if (state.authMode === "register" && password !== confirmPassword) {
    showAuthMessage("Passwords do not match.");
    authConfirmPasswordInput.focus();
    return;
  }

  authSubmitBtn.disabled = true;
  authSubmitBtn.textContent =
    state.authMode === "register" ? "Creating account..." : "Signing in...";

  try {
    if (state.authMode === "register") {
      const { data, error } = await supabaseClient.auth.signUp({ email, password });
      if (error) throw error;

      if (data.session) {
        state.user = data.session.user;
        updateAuthUI();
        await loadUserData();
      } else {
        showAuthMessage(
          "Account created! Please check your email to confirm your address before signing in.",
          "success"
        );
        authForm.reset();
      }
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;

      state.user = data.user;
      updateAuthUI();
      await loadUserData();
    }
  } catch (err) {
    showAuthMessage(err.message || "Authentication failed. Please try again.");
  } finally {
    authSubmitBtn.disabled = false;
    authSubmitBtn.textContent =
      state.authMode === "register" ? "Create Account" : "Sign In";
  }
});

signOutBtn.addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  state.user = null;
  updateAuthUI();
});

// Expense CRUD Event Listeners
expenseForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.user) return;

  const description = descriptionInput.value.trim();
  const amount = Number(amountInput.value);
  const date = dateInput.value;
  const category = categoryInput.value;
  const notes = notesInput.value.trim();

  if (!description) {
    showError("Please enter a description.");
    descriptionInput.focus();
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showError("Please enter an amount greater than 0.");
    amountInput.focus();
    return;
  }
  if (!date) {
    showError("Please select a valid date.");
    dateInput.focus();
    return;
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  const editingId = editingIdInput.value;

  submitBtn.disabled = true;
  submitBtn.textContent = editingId ? "Saving..." : "Adding...";

  try {
    if (editingId) {
      const { data, error } = await supabaseClient
        .from("expenses")
        .update({
          description,
          amount: roundedAmount,
          date,
          category,
          notes,
        })
        .eq("id", editingId)
        .eq("user_id", state.user.id)
        .select("id, description, amount, date, category, notes, created_at")
        .single();

      if (error) throw error;

      const index = state.expenses.findIndex((item) => item.id === editingId);
      if (index !== -1 && data) {
        state.expenses[index] = {
          id: data.id,
          description: data.description,
          amount: Number(data.amount),
          date: data.date,
          category: data.category,
          notes: data.notes || "",
          createdAt: new Date(data.created_at).getTime(),
        };
      }
    } else {
      const { data, error } = await supabaseClient
        .from("expenses")
        .insert({
          user_id: state.user.id,
          description,
          amount: roundedAmount,
          date,
          category,
          notes,
        })
        .select("id, description, amount, date, category, notes, created_at")
        .single();

      if (error) throw error;

      if (data) {
        state.expenses.unshift({
          id: data.id,
          description: data.description,
          amount: Number(data.amount),
          date: data.date,
          category: data.category,
          notes: data.notes || "",
          createdAt: new Date(data.created_at).getTime(),
        });
      }
    }

    resetForm();
    render();
  } catch (err) {
    showError(err.message || "Could not save expense.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingIdInput.value ? "Save Changes" : "Add Expense";
  }
});

cancelEditBtn.addEventListener("click", resetForm);

expenseListEl.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-btn");
  if (editBtn) {
    const id = editBtn.dataset.id;
    const item = state.expenses.find((exp) => exp.id === id);
    if (!item) return;

    editingIdInput.value = item.id;
    descriptionInput.value = item.description;
    amountInput.value = item.amount;
    dateInput.value = item.date;
    categoryInput.value = item.category;
    notesInput.value = item.notes || "";

    formTitle.textContent = "Edit Expense";
    submitBtn.textContent = "Save Changes";
    cancelEditBtn.classList.remove("hidden");
    formError.classList.add("hidden");
    descriptionInput.focus();
    return;
  }

  const deleteBtn = e.target.closest(".delete-btn");
  if (deleteBtn && state.user) {
    const id = deleteBtn.dataset.id;
    deleteBtn.disabled = true;

    try {
      const { error } = await supabaseClient
        .from("expenses")
        .delete()
        .eq("id", id)
        .eq("user_id", state.user.id);

      if (error) throw error;

      state.expenses = state.expenses.filter((exp) => exp.id !== id);
      if (editingIdInput.value === id) {
        resetForm();
      }
      render();
    } catch (err) {
      alert(err.message || "Could not delete expense.");
      deleteBtn.disabled = false;
    }
  }
});

[searchInput, filterCategory, filterMonth, sortBy].forEach((el) => {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
});

exportCsvBtn.addEventListener("click", () => {
  const rows = getFilteredExpenses();
  if (rows.length === 0) {
    alert("There are no expenses to export.");
    return;
  }

  const csvEscape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const header = ["Date", "Description", "Category", "Amount", "Notes"].join(",");
  const lines = rows.map((r) =>
    [r.date, r.description, r.category, r.amount.toFixed(2), r.notes || ""]
      .map(csvEscape)
      .join(",")
  );
  const csvContent = [header, ...lines].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `expenses-${getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
});

clearAllBtn.addEventListener("click", async () => {
  if (!state.user || state.expenses.length === 0) return;
  if (!confirm("Delete all recorded expenses? This cannot be undone.")) return;

  try {
    const { error } = await supabaseClient
      .from("expenses")
      .delete()
      .eq("user_id", state.user.id);

    if (error) throw error;

    state.expenses = [];
    resetForm();
    render();
  } catch (err) {
    alert(err.message || "Could not clear expenses.");
  }
});

editBudgetBtn.addEventListener("click", () => {
  budgetInput.value = state.monthlyBudget;
  budgetModal.classList.remove("hidden");
  budgetInput.focus();
});

closeBudgetModal.addEventListener("click", () => {
  budgetModal.classList.add("hidden");
});

budgetModal.addEventListener("click", (e) => {
  if (e.target === budgetModal) {
    budgetModal.classList.add("hidden");
  }
});

budgetForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const nextBudget = Number(budgetInput.value);
  if (!Number.isFinite(nextBudget) || nextBudget <= 0) return;

  const roundedBudget = Math.round(nextBudget * 100) / 100;
  try {
    const { error } = await supabaseClient.from("user_settings").upsert(
      {
        user_id: state.user.id,
        monthly_budget: roundedBudget,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) throw error;

    state.monthlyBudget = roundedBudget;
    budgetModal.classList.add("hidden");
    render();
  } catch (err) {
    alert(err.message || "Could not update budget.");
  }
});

// Initialize auth state
async function init() {
  dateInput.value = getTodayISO();

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();

  state.user = session ? session.user : null;
  updateAuthUI();
  if (state.user) {
    await loadUserData();
  }

  supabaseClient.auth.onAuthStateChange(async (_event, nextSession) => {
    const prevUserId = state.user ? state.user.id : null;
    const nextUserId = nextSession && nextSession.user ? nextSession.user.id : null;

    state.user = nextSession ? nextSession.user : null;
    if (prevUserId !== nextUserId) {
      updateAuthUI();
      if (state.user) {
        await loadUserData();
      }
    }
  });
}

init();
