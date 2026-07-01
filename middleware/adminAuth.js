// Very lightweight admin check for a small, single-admin (or small-committee)
// tool. The admin dashboard sends the password on every request via the
// x-admin-password header. This is NOT bank-grade auth — if you plan to give
// dashboard access to several Edir committee members, replace this with real
// login (sessions + hashed passwords, e.g. via passport.js) before relying on
// it for anything sensitive.

function adminAuth(req, res, next) {
  const provided = req.header("x-admin-password");
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({ error: "Server misconfigured: ADMIN_PASSWORD not set" });
  }
  if (provided && provided === process.env.ADMIN_PASSWORD) {
    return next();
  }
  return res.status(401).json({ error: "Invalid admin password" });
}

module.exports = adminAuth;
