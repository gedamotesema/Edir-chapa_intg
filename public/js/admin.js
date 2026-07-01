let adminPassword = sessionStorage.getItem("edir_admin_pw") || "";
let members = [];
let currentMonth = "";

const loginCard = document.getElementById("loginCard");
const dashboard = document.getElementById("dashboard");
const logoutBtn = document.getElementById("logoutBtn");

function authHeaders() {
  return { "Content-Type": "application/json", "x-admin-password": adminPassword };
}

function showError(elId, msg) {
  document.getElementById(elId).innerHTML = msg ? `<div class="error-banner">${msg}</div>` : "";
}

function monthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
}

async function tryEnter() {
  showError("loginError", "");
  const res = await fetch("/api/members", { headers: authHeaders() });
  if (res.status === 401) {
    showError("loginError", "Incorrect password.");
    return false;
  }
  const data = await res.json();
  members = data.members;
  currentMonth = data.current_month;
  loginCard.style.display = "none";
  dashboard.style.display = "block";
  logoutBtn.style.display = "inline-block";
  sessionStorage.setItem("edir_admin_pw", adminPassword);
  renderAll();
  return true;
}

document.getElementById("loginBtn").addEventListener("click", () => {
  adminPassword = document.getElementById("pwInput").value;
  tryEnter();
});
document.getElementById("pwInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("loginBtn").click();
});
logoutBtn.addEventListener("click", () => {
  sessionStorage.removeItem("edir_admin_pw");
  location.reload();
});

function renderAll() {
  renderSummary();
  renderTable();
}

function renderSummary() {
  const totalMembers = members.length;
  const totalOwed = members.reduce((s, m) => s + m.unpaid_total, 0);
  const fullyPaid = members.filter((m) => m.unpaid_count === 0).length;
  const cards = [
    { label: "Members", num: totalMembers },
    { label: "Fully paid up", num: fullyPaid },
    { label: "Outstanding (ETB)", num: totalOwed },
    { label: "This month", num: monthLabel(currentMonth) },
  ];
  document.getElementById("summaryCards").innerHTML = cards
    .map((c) => `<div class="card"><div class="num">${c.num}</div><div class="label">${c.label}</div></div>`)
    .join("");
}

function renderTable() {
  const rows = document.getElementById("memberRows");
  if (members.length === 0) {
    rows.innerHTML = `<tr><td colspan="6" class="empty-state">No members yet — add your first one.</td></tr>`;
    return;
  }
  rows.innerHTML = members
    .map(
      (m) => `
    <tr>
      <td>${m.full_name}</td>
      <td>${m.phone}</td>
      <td>${m.monthly_amount} ETB</td>
      <td>${
        m.unpaid_count === 0
          ? `<span class="pill clear">clear</span>`
          : `<span class="pill owe">${m.unpaid_count} owed · ${m.unpaid_total} ETB</span>`
      }</td>
      <td>${monthLabel(m.join_month)}</td>
      <td>
        <button class="link-btn" data-view="${m.id}">View</button>
        <button class="link-btn" data-edit="${m.id}">Edit</button>
        <button class="link-btn" data-del="${m.id}" style="color:#a8432a;">Delete</button>
      </td>
    </tr>`
    )
    .join("");

  rows.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => openDetail(b.dataset.view)));
  rows.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openEdit(b.dataset.edit)));
  rows.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => deleteMember(b.dataset.del)));
}

// -------- Add / Edit modal --------
const memberModal = document.getElementById("memberModal");

function openAdd() {
  document.getElementById("modalTitle").textContent = "Add member";
  document.getElementById("editId").value = "";
  document.getElementById("mFullName").value = "";
  document.getElementById("mPhone").value = "";
  document.getElementById("mEmail").value = "";
  document.getElementById("mAmount").value = "";
  document.getElementById("mJoin").value = currentMonth;
  showError("modalError", "");
  memberModal.style.display = "flex";
}

function openEdit(id) {
  const m = members.find((x) => x.id === Number(id));
  if (!m) return;
  document.getElementById("modalTitle").textContent = "Edit member";
  document.getElementById("editId").value = m.id;
  document.getElementById("mFullName").value = m.full_name;
  document.getElementById("mPhone").value = m.phone;
  document.getElementById("mEmail").value = m.email || "";
  document.getElementById("mAmount").value = m.monthly_amount;
  document.getElementById("mJoin").value = m.join_month;
  showError("modalError", "");
  memberModal.style.display = "flex";
}

document.getElementById("addMemberBtn").addEventListener("click", openAdd);
document.getElementById("modalCancel").addEventListener("click", () => (memberModal.style.display = "none"));

document.getElementById("modalSave").addEventListener("click", async () => {
  const id = document.getElementById("editId").value;
  const payload = {
    full_name: document.getElementById("mFullName").value.trim(),
    phone: document.getElementById("mPhone").value.trim(),
    email: document.getElementById("mEmail").value.trim(),
    monthly_amount: Number(document.getElementById("mAmount").value),
    join_month: document.getElementById("mJoin").value || currentMonth,
  };
  if (!payload.full_name || !payload.phone || !payload.monthly_amount) {
    return showError("modalError", "Name, phone and monthly amount are required.");
  }
  const url = id ? `/api/members/${id}` : "/api/members";
  const method = id ? "PUT" : "POST";
  const res = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(payload) });
  const data = await res.json();
  if (!res.ok) return showError("modalError", data.error || "Could not save member.");
  memberModal.style.display = "none";
  await refresh();
});

async function deleteMember(id) {
  const m = members.find((x) => x.id === Number(id));
  if (!confirm(`Remove ${m?.full_name || "this member"} from the register? This cannot be undone.`)) return;
  const res = await fetch(`/api/members/${id}`, { method: "DELETE", headers: authHeaders() });
  if (res.ok) await refresh();
}

// -------- Detail modal --------
const detailModal = document.getElementById("detailModal");

async function openDetail(id) {
  const res = await fetch(`/api/members/${id}/contributions`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) return;
  document.getElementById("detailName").textContent = data.member.full_name;
  document.getElementById("detailMonths").innerHTML = data.contributions
    .map(
      (c) => `
    <div class="month-row">
      <div class="month-name">${monthLabel(c.month)}</div>
      <div class="amount">${c.amount} ETB</div>
      ${
        c.status === "paid"
          ? `<div class="stamp">${c.paid_via || "paid"}</div>`
          : `<button class="link-btn" data-mark="${c.month}" data-member="${data.member.id}">Mark cash paid</button>`
      }
    </div>`
    )
    .join("");

  detailModal.querySelectorAll("[data-mark]").forEach((b) =>
    b.addEventListener("click", async () => {
      await fetch(`/api/members/${b.dataset.member}/contributions/${b.dataset.mark}/mark-paid`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ via: "cash" }),
      });
      await refresh();
      openDetail(id);
    })
  );

  detailModal.style.display = "flex";
}

document.getElementById("detailClose").addEventListener("click", () => (detailModal.style.display = "none"));

async function refresh() {
  const res = await fetch("/api/members", { headers: authHeaders() });
  const data = await res.json();
  members = data.members;
  currentMonth = data.current_month;
  renderAll();
}

// Auto sign-in if we already have a password stored this session
if (adminPassword) tryEnter();

fetch("/health").then((r) => r.json()).then((d) => {
  document.getElementById("edirName").textContent = d.edir;
  document.title = `Admin — ${d.edir}`;
}).catch(() => {});
