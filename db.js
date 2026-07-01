// Simple JSON-file "database". Good enough for a single Edir group's member list
// and payment history without requiring a native database install.
// If your Edir grows large (300+ members) or you want concurrent multi-admin
// writes, swap this for Postgres/SQLite later — the rest of the app only
// talks to the functions exported below, so the swap is isolated here.

const fs = require("fs");
const path = require("path");

const DB_FILE = path.join(__dirname, "data", "db.json");

function load() {
  if (!fs.existsSync(DB_FILE)) {
    const initial = { members: [], contributions: [], payments: [], nextId: 1 };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
}

function save(dbObj) {
  fs.writeFileSync(DB_FILE, JSON.stringify(dbObj, null, 2));
}

function nextId(dbObj) {
  const id = dbObj.nextId;
  dbObj.nextId += 1;
  return id;
}

module.exports = { load, save, nextId };
