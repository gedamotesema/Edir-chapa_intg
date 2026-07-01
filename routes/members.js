const express = require("express");
const db = require("../db");
const adminAuth = require("../middleware/adminAuth");
const { currentMonthKey } = require("../helpers");
const { memberSummary, ensureContributions } = require("../contributions");

const router = express.Router();

function normalizePhone(phone) {
  // Normalize Ethiopian numbers to a consistent "09XXXXXXXX" style for matching.
  let p = (phone || "").replace(/\s|-/g, "");
  if (p.startsWith("+251")) p = "0" + p.slice(4);
  if (p.startsWith("251")) p = "0" + p.slice(3);
  return p;
}

// ---------- Admin: list all members with a contribution summary ----------
router.get("/", adminAuth, (req, res) => {
  const dbObj = db.load();
  const members = dbObj.members.map((m) => {
    const summary = memberSummary(dbObj, m);
    return {
      ...m,
      unpaid_count: summary.unpaid_count,
      unpaid_total: summary.unpaid_total,
    };
  });
  db.save(dbObj); // memberSummary may have created missing contribution rows
  res.json({ members, current_month: currentMonthKey() });
});

// ---------- Admin: create a member ----------
router.post("/", adminAuth, (req, res) => {
  const { full_name, phone, email, monthly_amount, join_month } = req.body;
  if (!full_name || !phone || !monthly_amount) {
    return res.status(400).json({ error: "full_name, phone and monthly_amount are required" });
  }
  const dbObj = db.load();
  const phoneNorm = normalizePhone(phone);
  if (dbObj.members.find((m) => normalizePhone(m.phone) === phoneNorm)) {
    return res.status(409).json({ error: "A member with this phone number already exists" });
  }
  const member = {
    id: db.nextId(dbObj),
    full_name,
    phone: phoneNorm,
    email: email || "",
    monthly_amount: Number(monthly_amount),
    join_month: join_month || currentMonthKey(),
    active: true,
    created_at: new Date().toISOString(),
  };
  dbObj.members.push(member);
  db.save(dbObj);
  res.status(201).json({ member });
});

// ---------- Admin: update a member ----------
router.put("/:id", adminAuth, (req, res) => {
  const dbObj = db.load();
  const member = dbObj.members.find((m) => m.id === Number(req.params.id));
  if (!member) return res.status(404).json({ error: "Member not found" });
  const { full_name, phone, email, monthly_amount, active } = req.body;
  if (full_name !== undefined) member.full_name = full_name;
  if (phone !== undefined) member.phone = normalizePhone(phone);
  if (email !== undefined) member.email = email;
  if (monthly_amount !== undefined) member.monthly_amount = Number(monthly_amount);
  if (active !== undefined) member.active = Boolean(active);
  db.save(dbObj);
  res.json({ member });
});

// ---------- Admin: delete a member ----------
router.delete("/:id", adminAuth, (req, res) => {
  const dbObj = db.load();
  const before = dbObj.members.length;
  dbObj.members = dbObj.members.filter((m) => m.id !== Number(req.params.id));
  if (dbObj.members.length === before) return res.status(404).json({ error: "Member not found" });
  dbObj.contributions = dbObj.contributions.filter((c) => c.member_id !== Number(req.params.id));
  db.save(dbObj);
  res.json({ ok: true });
});

// ---------- Admin: view one member's full contribution history ----------
router.get("/:id/contributions", adminAuth, (req, res) => {
  const dbObj = db.load();
  const member = dbObj.members.find((m) => m.id === Number(req.params.id));
  if (!member) return res.status(404).json({ error: "Member not found" });
  const summary = memberSummary(dbObj, member);
  db.save(dbObj);
  res.json(summary);
});

// ---------- Admin: mark a contribution as paid manually (e.g. cash) ----------
router.post("/:id/contributions/:month/mark-paid", adminAuth, (req, res) => {
  const dbObj = db.load();
  const member = dbObj.members.find((m) => m.id === Number(req.params.id));
  if (!member) return res.status(404).json({ error: "Member not found" });
  ensureContributions(dbObj, member);
  const contribution = dbObj.contributions.find(
    (c) => c.member_id === member.id && c.month === req.params.month
  );
  if (!contribution) return res.status(404).json({ error: "Contribution month not found" });
  contribution.status = "paid";
  contribution.paid_at = new Date().toISOString();
  contribution.paid_via = req.body.via || "cash";
  db.save(dbObj);
  res.json({ contribution });
});

// ---------- Public: a member looks themselves up by phone ----------
router.get("/lookup", (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone) return res.status(400).json({ error: "phone is required" });
  const dbObj = db.load();
  const member = dbObj.members.find((m) => m.phone === phone);
  if (!member) return res.status(404).json({ error: "No member found with that phone number" });
  const summary = memberSummary(dbObj, member);
  db.save(dbObj);
  res.json(summary);
});

module.exports = router;
