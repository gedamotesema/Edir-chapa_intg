require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const membersRouter = require("./routes/members");
const paymentsRouter = require("./routes/payments");

const app = express();

app.use(cors());
// Capture the raw request body (needed to verify Chapa's webhook signature)
// while still parsing it as JSON for normal use in req.body.
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf.toString();
    },
  })
);

app.use(express.static(path.join(__dirname, "public")));

app.use("/api/members", membersRouter);
app.use("/api/payments", paymentsRouter);

app.get("/health", (req, res) => res.json({ ok: true, edir: process.env.EDIR_NAME || "Edir" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  ${process.env.EDIR_NAME || "Edir"} contribution site running`);
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Admin:   http://localhost:${PORT}/admin.html\n`);
  if (!process.env.CHAPA_SECRET_KEY || process.env.CHAPA_SECRET_KEY.includes("xxxx")) {
    console.warn("  ⚠ CHAPA_SECRET_KEY is not set in .env — payments will fail until you add it.\n");
  }
});
