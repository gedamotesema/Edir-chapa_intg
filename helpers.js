// Month helpers. We represent months as "YYYY-MM" strings throughout the app.

function monthKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function currentMonthKey() {
  return monthKey(new Date());
}

// Returns an array of "YYYY-MM" strings from `startMonthKey` up to and
// including the current month (inclusive), in order.
function monthsBetween(startMonthKey) {
  const [sy, sm] = startMonthKey.split("-").map(Number);
  const start = new Date(sy, sm - 1, 1);
  const end = new Date();
  const months = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor <= end) {
    months.push(monthKey(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

function monthLabel(monthKeyStr) {
  const [y, m] = monthKeyStr.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString("en-US", { month: "long", year: "numeric" });
}

module.exports = { monthKey, currentMonthKey, monthsBetween, monthLabel };
