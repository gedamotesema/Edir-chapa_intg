const express = require("express");
const crypto = require("crypto");
const db = require("../db");
const chapa = require("../chapa");
const { ensureContributions } = require("../contributions");

const router = express.Router();

function buildTxRef(memberId) {
  return `EDIR-${memberId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

// ---------- Public: start a payment for one or more unpaid months ----------
router.post("/initialize", async (req, res) => {
  try {
    const { phone, months } = req.body;
    if (!phone || !Array.isArray(months) || months.length === 0) {
      return res.status(400).json({ error: "phone and a non-empty months[] array are required" });
    }

    const dbObj = db.load();
    const phoneNorm = (phone || "").replace(/\s|-/g, "").replace(/^\+251/, "0").replace(/^251/, "0");
    const member = dbObj.members.find((m) => m.phone === phoneNorm);
    if (!member) return res.status(404).json({ error: "Member not found" });

    ensureContributions(dbObj, member);

    const targetRows = dbObj.contributions.filter(
      (c) => c.member_id === member.id && months.includes(c.month) && c.status === "pending"
    );
    if (targetRows.length === 0) {
      return res.status(400).json({ error: "None of the selected months are payable" });
    }

    const amount = targetRows.reduce((sum, r) => sum + r.amount, 0);
    const tx_ref = buildTxRef(member.id);
    const baseUrl = process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;
    const [firstName, ...rest] = member.full_name.split(" ");
    const lastName = rest.join(" ") || firstName;

    const { checkout_url } = await chapa.initializeTransaction({
      amount,
      currency: process.env.CURRENCY || "ETB",
      email: member.email || `member${member.id}@example.com`,
      first_name: firstName,
      last_name: lastName,
      phone_number: member.phone,
      tx_ref,
      callback_url: `${baseUrl}/api/payments/webhook`,
      return_url: `${baseUrl}/payment-result.html?tx_ref=${tx_ref}`,
      title: process.env.EDIR_NAME || "Edir",
      description: `${process.env.EDIR_NAME || "Edir"} contribution for ${targetRows
        .map((r) => r.month)
        .join(" and ")}`.replace(/[^a-zA-Z0-9\-_. ]/g, ""),
    });

    dbObj.payments.push({
      id: db.nextId(dbObj),
      tx_ref,
      member_id: member.id,
      months: targetRows.map((r) => r.month),
      amount,
      status: "pending",
      created_at: new Date().toISOString(),
    });
    db.save(dbObj);

    res.json({ checkout_url, tx_ref });
  } catch (err) {
    console.error("initialize error:", err.response?.data || err.message);
    res.status(500).json({ error: err.message || "Failed to start payment" });
  }
});

// Shared logic: verify a tx_ref with Chapa and, if successful, mark the
// covered months paid. Idempotent — safe to call from both the webhook and
// the manual "check status" endpoint.
async function verifyAndApply(tx_ref) {
  const dbObj = db.load();
  const payment = dbObj.payments.find((p) => p.tx_ref === tx_ref);
  if (!payment) return { ok: false, reason: "unknown_tx_ref" };

  if (payment.status === "success") {
    return { ok: true, alreadyProcessed: true, payment };
  }

  const verification = await chapa.verifyTransaction(tx_ref);
  const success = verification?.status === "success" && verification?.data?.status === "success";

  if (success) {
    payment.status = "success";
    payment.verified_at = new Date().toISOString();
    for (const c of dbObj.contributions) {
      if (c.member_id === payment.member_id && payment.months.includes(c.month)) {
        c.status = "paid";
        c.paid_at = new Date().toISOString();
        c.paid_via = "chapa";
        c.tx_ref = tx_ref;
      }
    }
  } else {
    payment.status = "failed";
  }
  db.save(dbObj);
  return { ok: success, payment };
}

// ---------- Public: return page calls this to confirm status right away ----------
router.get("/verify/:tx_ref", async (req, res) => {
  try {
    const result = await verifyAndApply(req.params.tx_ref);
    res.json(result);
  } catch (err) {
    console.error("verify error:", err.response?.data || err.message);
    res.status(500).json({ error: "Could not verify transaction" });
  }
});

// ---------- Chapa server-to-server webhook ----------
// Chapa signs the payload; verify it before trusting the request.
// See https://developer.chapa.co/ (Webhooks) for the exact header your
// dashboard uses — this checks the common `x-chapa-signature` HMAC-SHA256.
router.post("/webhook", async (req, res) => {
  try {
    const signature = req.header("x-chapa-signature") || req.header("Chapa-Signature");
    const secret = process.env.CHAPA_WEBHOOK_SECRET || process.env.CHAPA_SECRET_KEY;

    if (signature && secret) {
      const expected = crypto.createHmac("sha256", secret).update(req.rawBody || "").digest("hex");
      if (expected !== signature) {
        console.warn("Chapa webhook signature mismatch — ignoring request");
        return res.status(401).json({ error: "invalid signature" });
      }
    }

    const tx_ref = req.body?.tx_ref;
    if (!tx_ref) return res.status(400).json({ error: "tx_ref missing from webhook payload" });

    await verifyAndApply(tx_ref);
    res.status(200).json({ received: true });
  } catch (err) {
    console.error("webhook error:", err.response?.data || err.message);
    res.status(500).json({ error: "webhook processing failed" });
  }
});

module.exports = router;
