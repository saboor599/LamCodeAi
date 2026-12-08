/*
|--------------------------------------------------------------------------
| STUDENT AUTHENTICATION (username + password)
|--------------------------------------------------------------------------
| - Database : SQLite file at data/lamcode_auth.db (Node's built-in node:sqlite)
| - Passwords: hashed with scrypt + a random per-user salt (never stored plain)
| - Sessions : signed token (HMAC-SHA256, JWT format), valid for 7 days
| No extra npm packages are needed. Requires Node.js 22.13 or newer.
*/

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");

// node:sqlite prints an "experimental" warning on some Node versions - harmless.
const { DatabaseSync } = require("node:sqlite");

/* ---------------------------- configuration ---------------------------- */

// Minimal .env loader (so JWT_SECRET from .env is used without needing dotenv)
try {
  const envFile = path.join(__dirname, ".env");
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  }
} catch (_) {}

const JWT_SECRET = process.env.JWT_SECRET || "lamcode-development";

// Teachers sign up with this code (set TEACHER_CODE in .env). Students never need it.
const TEACHER_CODE = process.env.TEACHER_CODE || "lamcode-teacher";
if (!process.env.TEACHER_CODE) {
  console.warn(
    '[auth] TEACHER_CODE is not set in .env - using the default "lamcode-teacher". Change it before sharing the app.'
  );
}
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/* ------------------------------- database ------------------------------ */

const DATA_DIR = path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, "lamcode_auth.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name     TEXT,
    password_hash TEXT NOT NULL,
    salt          TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT
  );
`);

// --- migrations: role (student | teacher) + last activity -----------------
const studentCols = db.prepare("PRAGMA table_info(students)").all().map((c) => c.name);
if (!studentCols.includes("role")) {
  db.exec("ALTER TABLE students ADD COLUMN role TEXT NOT NULL DEFAULT 'student'");
}
if (!studentCols.includes("last_seen_at")) {
  db.exec("ALTER TABLE students ADD COLUMN last_seen_at TEXT");
}

const stmtInsert = db.prepare(
  "INSERT INTO students (username, full_name, password_hash, salt, role) VALUES (?, ?, ?, ?, ?)"
);
const stmtByUsername = db.prepare("SELECT * FROM students WHERE username = ?");
const stmtById = db.prepare(
  "SELECT id, username, full_name, role, created_at FROM students WHERE id = ?"
);
const stmtTouchLogin = db.prepare(
  "UPDATE students SET last_login_at = datetime('now') WHERE id = ?"
);

/* ------------------------------ passwords ------------------------------ */

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/* -------------------------------- tokens ------------------------------- */

const b64url = (input) => Buffer.from(input).toString("base64url");

function signToken(payload) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(
    JSON.stringify({
      ...payload,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    })
  );
  const sig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

/* ------------------------------ middleware ----------------------------- */

/** Returns the logged-in account for a request, or null (no error response). */
function accountFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return null;
  return stmtById.get(payload.sub) || null;
}

function requireTeacher(req, res, next) {
  requireAuth(req, res, () => {
    if (req.student.role !== "teacher") {
      return res
        .status(403)
        .json({ success: false, message: "Only teachers can see this." });
    }
    next();
  });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) {
    return res
      .status(401)
      .json({ success: false, message: "Please log in to continue." });
  }
  const student = stmtById.get(payload.sub);
  if (!student) {
    return res
      .status(401)
      .json({ success: false, message: "Account no longer exists." });
  }
  req.student = student;
  next();
}

/* -------------------------------- routes ------------------------------- */

const router = express.Router();

const USERNAME_RE = /^[A-Za-z0-9_.]{3,20}$/;

function publicStudent(s) {
  return {
    id: s.id,
    username: s.username,
    fullName: s.full_name || "",
    role: s.role || "student",
  };
}

router.post("/register", (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const fullName = String(req.body.fullName || "").trim().slice(0, 60);
  const wantsTeacher = req.body.role === "teacher";

  if (wantsTeacher) {
    const code = String(req.body.teacherCode || "");
    const a = Buffer.from(code);
    const b = Buffer.from(TEACHER_CODE);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({
        success: false,
        message: "That teacher code is not right. Ask your school admin for it.",
      });
    }
  }

  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({
      success: false,
      message:
        "Username must be 3-20 characters: letters, numbers, underscore or dot.",
    });
  }
  if (password.length < 6 || password.length > 72) {
    return res.status(400).json({
      success: false,
      message: "Password must be 6-72 characters long.",
    });
  }
  if (stmtByUsername.get(username)) {
    return res
      .status(409)
      .json({ success: false, message: "That username is already taken." });
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPassword(password, salt);

  try {
    const info = stmtInsert.run(
      username,
      fullName || null,
      hash,
      salt,
      wantsTeacher ? "teacher" : "student"
    );
    const student = stmtById.get(Number(info.lastInsertRowid));
    return res.status(201).json({
      success: true,
      token: signToken({ sub: student.id, username: student.username, role: student.role }),
      student: publicStudent(student),
    });
  } catch (e) {
    // UNIQUE race condition
    return res
      .status(409)
      .json({ success: false, message: "That username is already taken." });
  }
});

router.post("/login", (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");

  const row = username ? stmtByUsername.get(username) : null;

  // Hash even when the user is missing so response time doesn't leak which usernames exist
  const ok = row
    ? verifyPassword(password, row.salt, row.password_hash)
    : (hashPassword(password, "0".repeat(32)), false);

  if (!ok) {
    return res
      .status(401)
      .json({ success: false, message: "Incorrect username or password." });
  }

  stmtTouchLogin.run(row.id);
  return res.json({
    success: true,
    token: signToken({ sub: row.id, username: row.username, role: row.role }),
    student: publicStudent(row),
  });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, student: publicStudent(req.student) });
});

module.exports = { router, requireAuth, requireTeacher, accountFromRequest, db };
