const lookupCard = document.getElementById("lookupCard");
const ledgerCard = document.getElementById("ledgerCard");
const allPaidState = document.getElementById("allPaidState");
const lookupError = document.getElementById("lookupError");
const payError = document.getElementById("payError");

document.getElementById("todayLabel").textContent = new Date().toLocaleDateString("en-US", {
  month: "long",
  year: "numeric",
});

let currentMember = null;
let currentContributions = [];
let selectedMonths = new Set();

function monthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
}

function showError(el, msg) {
  el.innerHTML = msg ? `<div class="error-banner">${msg}</div>` : "";
}

async function lookup() {
  const phone = document.getElementById("phoneInput").value.trim();
  showError(lookupError, "");
  if (!phone) return showError(lookupError, "Please enter your phone number.");

  const btn = document.getElementById("lookupBtn");
  btn.disabled = true;
  btn.textContent = "Searching…";
  try {
    const res = await fetch(`/api/members/lookup?phone=${encodeURIComponent(phone)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Lookup failed");

    currentMember = data.member;
    currentContributions = data.contributions;
    renderLedger();
  } catch (err) {
    showError(lookupError, err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Find my record";
  }
}

function renderLedger() {
  lookupCard.style.display = "none";
  document.getElementById("memberName").textContent = currentMember.full_name;

  const unpaid = currentContributions.filter((c) => c.status === "pending");
  if (unpaid.length === 0) {
    allPaidState.style.display = "block";
    ledgerCard.style.display = "none";
    return;
  }

  ledgerCard.style.display = "block";
  const list = document.getElementById("monthsList");
  list.innerHTML = "";
  selectedMonths = new Set();

  for (const c of currentContributions) {
    const row = document.createElement("div");
    row.className = "month-row";
    const paid = c.status === "paid";

    row.innerHTML = `
      <input type="checkbox" class="row-check" data-month="${c.month}" ${paid ? "disabled checked" : ""} />
      <div class="month-name">${monthLabel(c.month)}</div>
      <div class="amount">${c.amount} ETB</div>
      <div class="stamp ${paid ? "" : "pending"}">${paid ? "paid" : "pending"}</div>
    `;
    list.appendChild(row);
  }

  list.querySelectorAll('input[type="checkbox"]:not([disabled])').forEach((cb) => {
    cb.addEventListener("change", () => {
      if (cb.checked) selectedMonths.add(cb.dataset.month);
      else selectedMonths.delete(cb.dataset.month);
      updateTotal();
    });
    cb.checked = true;
    selectedMonths.add(cb.dataset.month);
  });

  updateTotal();
}

function updateTotal() {
  const total = currentContributions
    .filter((c) => selectedMonths.has(c.month))
    .reduce((sum, c) => sum + c.amount, 0);
  document.getElementById("totalValue").textContent = `${total} ETB`;
  document.getElementById("payBtn").disabled = total === 0;
}

async function pay() {
  showError(payError, "");
  const btn = document.getElementById("payBtn");
  btn.disabled = true;
  btn.textContent = "Redirecting to Chapa…";
  try {
    const res = await fetch("/api/payments/initialize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: currentMember.phone,
        months: Array.from(selectedMonths),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not start payment");
    window.location.href = data.checkout_url;
  } catch (err) {
    showError(payError, err.message);
    btn.disabled = false;
    btn.textContent = "Pay with Chapa";
  }
}

document.getElementById("lookupBtn").addEventListener("click", lookup);
document.getElementById("phoneInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") lookup();
});
document.getElementById("payBtn").addEventListener("click", pay);

// Load the Edir's name for the header, from the health endpoint.
fetch("/health")
  .then((r) => r.json())
  .then((d) => {
    document.getElementById("edirName").textContent = d.edir;
    document.title = `${d.edir} — Contributions`;
  })
  .catch(() => {});
