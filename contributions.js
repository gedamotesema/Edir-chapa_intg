const { monthsBetween, currentMonthKey } = require("./helpers");

// Makes sure a "contribution" row exists for every month between the
// member's join date and the current month. New rows start as "pending".
// Safe to call repeatedly (idempotent).
function ensureContributions(dbObj, member) {
  const months = monthsBetween(member.join_month);
  for (const month of months) {
    const exists = dbObj.contributions.find(
      (c) => c.member_id === member.id && c.month === month
    );
    if (!exists) {
      dbObj.contributions.push({
        id: dbObj.nextId++,
        member_id: member.id,
        month,
        amount: member.monthly_amount,
        status: "pending", // pending | paid | waived
        tx_ref: null,
        paid_at: null,
        paid_via: null, // "chapa" | "cash" | "waived"
      });
    }
  }
}

function memberContributions(dbObj, memberId) {
  return dbObj.contributions
    .filter((c) => c.member_id === memberId)
    .sort((a, b) => (a.month < b.month ? -1 : 1));
}

function memberSummary(dbObj, member) {
  ensureContributions(dbObj, member);
  const rows = memberContributions(dbObj, member.id);
  const unpaid = rows.filter((r) => r.status === "pending");
  return {
    member,
    contributions: rows,
    unpaid_count: unpaid.length,
    unpaid_total: unpaid.reduce((sum, r) => sum + r.amount, 0),
    current_month: currentMonthKey(),
  };
}

module.exports = { ensureContributions, memberContributions, memberSummary };
