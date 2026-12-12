const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "data", "db.json");
const CATS = ["Transport", "Stay", "Food", "Activities", "Shopping", "Other"];
const CURRENCIES = ["₹", "$", "€", "£"];

const defaults = () => ({
  trip: { dest: "", days: 5, people: 2, budget: 30000, cur: "₹" },
  plan: Object.fromEntries(CATS.map(c => [c, 0])),
  expenses: []
});

// ---- tiny JSON-file database ----
function readDB() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return defaults(); }
}
function writeDB(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

const num = v => Math.max(0, Number(v) || 0);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---- API ----
// Get everything
app.get("/api/data", (req, res) => res.json(readDB()));

// Update trip details
app.put("/api/trip", (req, res) => {
  const b = req.body || {};
  if (!CURRENCIES.includes(b.cur)) return res.status(400).json({ error: "Invalid currency." });
  const db = readDB();
  db.trip = {
    dest: String(b.dest || "").slice(0, 80),
    days: Math.max(1, num(b.days)),
    people: Math.max(1, num(b.people)),
    budget: num(b.budget),
    cur: b.cur
  };
  writeDB(db);
  res.json(db.trip);
});

// Update planned amounts per category
app.put("/api/plan", (req, res) => {
  const db = readDB();
  for (const c of CATS) if (req.body && c in req.body) db.plan[c] = num(req.body[c]);
  writeDB(db);
  res.json(db.plan);
});

// Add expense
app.post("/api/expenses", (req, res) => {
  const { cat, note, amt } = req.body || {};
  if (!CATS.includes(cat)) return res.status(400).json({ error: "Unknown category." });
  if (!num(amt)) return res.status(400).json({ error: "Amount must be above 0." });
  const db = readDB();
  const expense = { id: Date.now(), cat, note: String(note || "").slice(0, 100), amt: num(amt) };
  db.expenses.push(expense);
  writeDB(db);
  res.status(201).json(expense);
});

// Delete expense
app.delete("/api/expenses/:id", (req, res) => {
  const db = readDB();
  const before = db.expenses.length;
  db.expenses = db.expenses.filter(e => String(e.id) !== req.params.id);
  if (db.expenses.length === before) return res.status(404).json({ error: "Expense not found." });
  writeDB(db);
  res.json({ ok: true });
});

// Reset all data
app.delete("/api/reset", (req, res) => {
  writeDB(defaults());
  res.json({ ok: true });
});

// Export CSV
app.get("/api/export", (req, res) => {
  const rows = [["Category", "Description", "Amount"]];
  readDB().expenses.forEach(e => rows.push([e.cat, `"${e.note.replace(/"/g, '""')}"`, e.amt]));
  res.type("text/csv").attachment("trip-expenses.csv").send(rows.map(r => r.join(",")).join("\n"));
});

app.listen(PORT, () => console.log(`Travel Budget Planner running at http://localhost:${PORT}`));
