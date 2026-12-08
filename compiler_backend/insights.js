/*
|--------------------------------------------------------------------------
| STUDENT ACTIVITY TRACKING + TEACHER INSIGHTS
|--------------------------------------------------------------------------
| Students' apps send:   quiz answers, app-time pings (with the screen they
|                        are on and a snapshot of their learn/animate/master
|                        progress). Lab runs and Mr. Lam questions are logged
|                        by server.js / chat.js.
| Teachers read:         /api/teacher/overview      whole class
|                        /api/teacher/students/:id  one student
| Everything lives in the same SQLite file as the accounts.
*/

const express = require("express");
const { db, requireAuth, requireTeacher } = require("./auth");

db.exec(`
  CREATE TABLE IF NOT EXISTS answers (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    cid        TEXT UNIQUE,
    topic      TEXT NOT NULL,
    correct    INTEGER NOT NULL,
    ts         INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS answers_student ON answers(student_id, ts);

  CREATE TABLE IF NOT EXISTS activity (
    student_id INTEGER NOT NULL,
    day        TEXT NOT NULL,
    seconds    INTEGER NOT NULL DEFAULT 0,
    sessions   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (student_id, day)
  );

  CREATE TABLE IF NOT EXISTS screen_time (
    student_id INTEGER NOT NULL,
    screen     TEXT NOT NULL,
    seconds    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (student_id, screen)
  );

  CREATE TABLE IF NOT EXISTS progress (
    student_id INTEGER PRIMARY KEY,
    json       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lab_runs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    title      TEXT,
    ok         INTEGER NOT NULL,
    status     TEXT,
    score      INTEGER,
    ts         INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    question   TEXT NOT NULL,
    topic      TEXT NOT NULL,
    ts         INTEGER NOT NULL
  );
`);

// --- migrations: taps / typing per day, current screen, screen visits ------
const activityCols = db.prepare("PRAGMA table_info(activity)").all().map((c) => c.name);
if (!activityCols.includes("taps")) db.exec("ALTER TABLE activity ADD COLUMN taps INTEGER NOT NULL DEFAULT 0");
if (!activityCols.includes("typed")) db.exec("ALTER TABLE activity ADD COLUMN typed INTEGER NOT NULL DEFAULT 0");
const studentCols = db.prepare("PRAGMA table_info(students)").all().map((c) => c.name);
if (!studentCols.includes("last_screen")) db.exec("ALTER TABLE students ADD COLUMN last_screen TEXT");
db.exec(`
  CREATE TABLE IF NOT EXISTS visits (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    screen     TEXT NOT NULL,
    ts         INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS visits_student ON visits(student_id, ts);
`);

/* ------------------------------ constants ------------------------------ */

const TOPICS = [
  ["array", "Arrays"],
  ["linkedlist", "Linked Lists"],
  ["stack", "Stacks"],
  ["queue", "Queues"],
  ["tree", "Trees"],
  ["graph", "Graphs"],
];
const TOPIC_KEYS = new Set(TOPICS.map((t) => t[0]));
const TOPIC_NAME = Object.fromEntries(TOPICS);
TOPIC_NAME.hashing = "Hashing";
TOPIC_NAME.general = "General / C basics";

const DAY_MS = 24 * 60 * 60 * 1000;
const ONLINE_MS = 60 * 1000; // "online now" if the app pinged in the last minute
const MIN_ANSWERS_FOR_VERDICT = 3;

const today = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);

/** Rough topic of a free-text question (used for Mr. Lam chats). */
function guessTopic(text) {
  const t = String(text || "").toLowerCase();
  if (/\b(bfs|dfs|graph|vertex|vertices|edge|adjacen)/.test(t)) return "graph";
  if (/\b(tree|bst|inorder|preorder|postorder|leaf|binary search tree)/.test(t)) return "tree";
  if (/\b(hash|probing|collision)/.test(t)) return "hashing";
  if (/\b(queue|enqueue|dequeue|deque|fifo)/.test(t)) return "queue";
  if (/\b(stack|push|pop|postfix|infix|lifo)/.test(t)) return "stack";
  if (/\b(linked|node|pointer|head|next)/.test(t)) return "linkedlist";
  if (/\b(array|index|subscript)/.test(t)) return "array";
  return "general";
}

function logChat(studentId, question) {
  const q = String(question || "").trim().slice(0, 500);
  if (!q) return;
  stmt.insertChat.run(studentId, q, guessTopic(q), Date.now());
}

function logLabRun(studentId, title, ok, evaluation) {
  stmt.insertLab.run(
    studentId,
    String(title || "").slice(0, 120) || null,
    ok ? 1 : 0,
    evaluation ? String(evaluation.status || "") : ok ? "ran" : "error",
    evaluation && Number.isFinite(evaluation.score) ? evaluation.score : null,
    Date.now()
  );
}

/** Saved progress snapshot for a student ({} when none / unreadable). */
function readProgress(studentId) {
  const row = stmt.getProgress.get(studentId);
  if (!row) return {};
  try {
    const p = JSON.parse(row.json);
    return p && typeof p === "object" ? p : {};
  } catch (_) {
    return {};
  }
}

/** Finished floors only ever get added: a phone with older progress can't undo them. */
function mergeProgress(saved, incoming) {
  const out = {};
  for (const [key] of TOPICS) {
    const a = (saved && saved[key]) || {};
    const b = (incoming && incoming[key]) || {};
    out[key] = {
      learn: !!(a.learn || b.learn),
      animate: !!(a.animate || b.animate),
      master: !!(a.master || b.master),
    };
  }
  return out;
}

/* ------------------------------ statements ----------------------------- */

const stmt = {
  insertAnswer: db.prepare(
    "INSERT OR IGNORE INTO answers (student_id, cid, topic, correct, ts) VALUES (?, ?, ?, ?, ?)"
  ),
  addTime: db.prepare(`
    INSERT INTO activity (student_id, day, seconds, sessions) VALUES (?, ?, ?, ?)
    ON CONFLICT(student_id, day) DO UPDATE SET
      seconds = seconds + excluded.seconds,
      sessions = sessions + excluded.sessions`),
  addScreen: db.prepare(`
    INSERT INTO screen_time (student_id, screen, seconds) VALUES (?, ?, ?)
    ON CONFLICT(student_id, screen) DO UPDATE SET seconds = seconds + excluded.seconds`),
  saveProgress: db.prepare(`
    INSERT INTO progress (student_id, json, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(student_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`),
  getProgress: db.prepare("SELECT json FROM progress WHERE student_id = ?"),
  addInput: db.prepare(`
    INSERT INTO activity (student_id, day, seconds, sessions, taps, typed) VALUES (?, ?, 0, 0, ?, ?)
    ON CONFLICT(student_id, day) DO UPDATE SET
      taps = taps + excluded.taps,
      typed = typed + excluded.typed`),
  setScreen: db.prepare("UPDATE students SET last_screen = ? WHERE id = ?"),
  insertVisit: db.prepare("INSERT INTO visits (student_id, screen, ts) VALUES (?, ?, ?)"),
  inputTotals: db.prepare(`
    SELECT student_id,
           SUM(CASE WHEN day = ? THEN taps ELSE 0 END) AS tapsToday,
           SUM(CASE WHEN day = ? THEN typed ELSE 0 END) AS typedToday,
           SUM(CASE WHEN day >= ? THEN taps ELSE 0 END) AS tapsWeek,
           SUM(CASE WHEN day >= ? THEN typed ELSE 0 END) AS typedWeek,
           SUM(taps) AS tapsTotal,
           SUM(typed) AS typedTotal
    FROM activity GROUP BY student_id`),
  screenOf: db.prepare("SELECT last_screen FROM students WHERE id = ?"),
  visitsFor: db.prepare("SELECT screen, ts FROM visits WHERE student_id = ? ORDER BY ts DESC, id DESC LIMIT 40"),
  recentVisits: db.prepare(`
    SELECT v.screen, v.ts, s.username, s.full_name
    FROM visits v JOIN students s ON s.id = v.student_id
    ORDER BY v.ts DESC, v.id DESC LIMIT 30`),
  activeDays: db.prepare(
    "SELECT day FROM activity WHERE student_id = ? AND seconds > 0 ORDER BY day DESC LIMIT 400"
  ),
  touchSeen: db.prepare("UPDATE students SET last_seen_at = datetime('now') WHERE id = ?"),
  insertLab: db.prepare(
    "INSERT INTO lab_runs (student_id, title, ok, status, score, ts) VALUES (?, ?, ?, ?, ?, ?)"
  ),
  insertChat: db.prepare(
    "INSERT INTO chat_log (student_id, question, topic, ts) VALUES (?, ?, ?, ?)"
  ),

  students: db.prepare(`
    SELECT id, username, full_name, created_at, last_login_at, last_seen_at, last_screen
    FROM students WHERE role = 'student' ORDER BY COALESCE(full_name, username) COLLATE NOCASE`),
  student: db.prepare(`
    SELECT id, username, full_name, created_at, last_login_at, last_seen_at, last_screen
    FROM students WHERE id = ? AND role = 'student'`),
  topicStats: db.prepare(`
    SELECT student_id, topic, COUNT(*) AS n, SUM(correct) AS ok, MAX(ts) AS last
    FROM answers GROUP BY student_id, topic`),
  topicStatsFor: db.prepare(`
    SELECT topic, COUNT(*) AS n, SUM(correct) AS ok, MAX(ts) AS last
    FROM answers WHERE student_id = ? GROUP BY topic`),
  recentTopicStatsFor: db.prepare(`
    SELECT topic, COUNT(*) AS n, SUM(correct) AS ok
    FROM answers WHERE student_id = ? AND ts >= ? GROUP BY topic`),
  timeTotals: db.prepare(`
    SELECT student_id,
           SUM(seconds) AS total,
           SUM(CASE WHEN day >= ? THEN seconds ELSE 0 END) AS week,
           SUM(CASE WHEN day = ? THEN seconds ELSE 0 END) AS today,
           SUM(sessions) AS sessions,
           COUNT(*) AS days
    FROM activity GROUP BY student_id`),
  dailyFor: db.prepare(
    "SELECT day, seconds, sessions FROM activity WHERE student_id = ? AND day >= ? ORDER BY day"
  ),
  classDaily: db.prepare(`
    SELECT day, SUM(seconds) AS seconds, COUNT(DISTINCT student_id) AS students
    FROM activity WHERE day >= ? GROUP BY day ORDER BY day`),
  screensFor: db.prepare(
    "SELECT screen, seconds FROM screen_time WHERE student_id = ? ORDER BY seconds DESC LIMIT 12"
  ),
  classScreens: db.prepare(
    "SELECT screen, SUM(seconds) AS seconds FROM screen_time GROUP BY screen ORDER BY seconds DESC LIMIT 10"
  ),
  progressAll: db.prepare("SELECT student_id, json, updated_at FROM progress"),
  progressFor: db.prepare("SELECT json, updated_at FROM progress WHERE student_id = ?"),
  labTotals: db.prepare(`
    SELECT student_id, COUNT(*) AS runs, SUM(ok) AS ok, COUNT(DISTINCT title) AS experiments
    FROM lab_runs GROUP BY student_id`),
  labByExperiment: db.prepare(`
    SELECT title, COUNT(*) AS runs, SUM(ok) AS ok, COUNT(DISTINCT student_id) AS students,
           AVG(score) AS avgScore
    FROM lab_runs WHERE title IS NOT NULL GROUP BY title ORDER BY runs DESC`),
  labRecentFor: db.prepare(
    "SELECT title, ok, status, score, ts FROM lab_runs WHERE student_id = ? ORDER BY ts DESC LIMIT 15"
  ),
  chatTotals: db.prepare("SELECT student_id, COUNT(*) AS n FROM chat_log GROUP BY student_id"),
  chatTopics: db.prepare(`
    SELECT topic, COUNT(*) AS n, COUNT(DISTINCT student_id) AS students
    FROM chat_log WHERE ts >= ? GROUP BY topic ORDER BY n DESC`),
  chatRecent: db.prepare(`
    SELECT c.question, c.topic, c.ts, s.username, s.full_name
    FROM chat_log c JOIN students s ON s.id = c.student_id
    ORDER BY c.ts DESC LIMIT 25`),
  chatRecentFor: db.prepare(
    "SELECT question, topic, ts FROM chat_log WHERE student_id = ? ORDER BY ts DESC LIMIT 20"
  ),
};

/* ------------------------------- helpers ------------------------------- */

const pct = (ok, n) => (n ? Math.round((ok / n) * 100) : null);

function displayName(s) {
  return s.full_name && s.full_name.trim() ? s.full_name.trim() : s.username;
}

function verdict(acc, n) {
  if (!n || n < MIN_ANSWERS_FOR_VERDICT) return "not enough data";
  if (acc >= 80) return "strong";
  if (acc >= 60) return "okay";
  return "weak";
}

/** How many of the 18 floors (6 topics x learn/animate/master) are done. */
function progressSummary(json) {
  let p = {};
  try {
    p = JSON.parse(json || "{}");
  } catch (_) {}
  const topics = {};
  let floors = 0;
  let mastered = 0;
  for (const [key] of TOPICS) {
    const t = p[key] || {};
    const learn = !!t.learn, animate = !!t.animate, master = !!t.master;
    floors += learn + animate + master;
    if (master) mastered++;
    topics[key] = { learn, animate, master };
  }
  return { topics, floors, floorsTotal: TOPICS.length * 3, mastered };
}

function lastActiveMs(s) {
  const t = s.last_seen_at || s.last_login_at;
  return t ? Date.parse(t.replace(" ", "T") + "Z") : null;
}

/** Turns per-topic numbers into teacher-friendly sentences. */
function studentInsights(topics, recent, time, lastMs) {
  const out = [];
  const weak = topics.filter((t) => t.verdict === "weak");
  const strong = topics.filter((t) => t.verdict === "strong");
  if (strong.length) out.push(`Strong in ${strong.map((t) => t.name).join(", ")}.`);
  if (weak.length) out.push(`Needs help with ${weak.map((t) => `${t.name} (${t.accuracy}%)`).join(", ")}.`);
  for (const t of topics) {
    const r = recent.find((x) => x.topic === t.key);
    if (r && r.n >= 3 && t.n >= 6) {
      const ra = pct(r.ok, r.n);
      if (ra - t.accuracy >= 15) out.push(`${t.name} is improving lately (${ra}% in the last 7 days).`);
      if (t.accuracy - ra >= 15) out.push(`${t.name} has slipped lately (${ra}% in the last 7 days).`);
    }
  }
  const untouched = topics.filter((t) => !t.n).map((t) => t.name);
  if (untouched.length && untouched.length < TOPICS.length) out.push(`Has not tried quizzes in ${untouched.join(", ")} yet.`);
  if (lastMs && Date.now() - lastMs > 7 * DAY_MS) out.push(`Inactive for ${Math.floor((Date.now() - lastMs) / DAY_MS)} days.`);
  if (time.week >= 3 * 3600) out.push("Very engaged this week (3h+ in the app).");
  if (!out.length) out.push("Not enough activity yet to say much.");
  return out;
}

/* -------------------------------- routes ------------------------------- */

const router = express.Router();

/* ---- student app -> server ---- */

// Quiz answers (batched). Body: { answers: [{ cid, topic, correct, ts }] }
router.post("/track/answers", requireAuth, (req, res) => {
  const list = Array.isArray(req.body.answers) ? req.body.answers.slice(0, 500) : [];
  let saved = 0;
  for (const a of list) {
    const topic = String(a.topic || "");
    if (!TOPIC_KEYS.has(topic)) continue;
    const ts = Number(a.ts) || Date.now();
    const cid = a.cid ? String(a.cid).slice(0, 80) : null;
    const r = stmt.insertAnswer.run(req.student.id, cid, topic, a.correct ? 1 : 0, Math.min(ts, Date.now()));
    saved += Number(r.changes || 0);
  }
  stmt.touchSeen.run(req.student.id);
  res.json({ success: true, saved });
});

// App-time heartbeat. Body: { seconds, newSession, screen, progress }
router.post("/track/ping", requireAuth, (req, res) => {
  const seconds = Math.max(0, Math.min(Number(req.body.seconds) || 0, 15 * 60));
  const newSession = req.body.newSession ? 1 : 0;
  stmt.addTime.run(req.student.id, today(), Math.round(seconds), newSession);
  const screen = String(req.body.screen || "").trim().toLowerCase().slice(0, 60);
  if (screen && seconds > 0) stmt.addScreen.run(req.student.id, screen, Math.round(seconds));
  // taps / typing / screens opened since the last ping
  const taps = Math.max(0, Math.min(Math.round(Number(req.body.taps) || 0), 20000));
  const typed = Math.max(0, Math.min(Math.round(Number(req.body.typed) || 0), 200000));
  if (taps || typed) stmt.addInput.run(req.student.id, today(), taps, typed);
  if (screen) stmt.setScreen.run(screen, req.student.id);
  const visits = Array.isArray(req.body.visits) ? req.body.visits.slice(-200) : [];
  for (const v of visits) {
    const name = String((v && v.screen) || "").trim().toLowerCase().slice(0, 60);
    const ts = Math.min(Number(v && v.ts) || Date.now(), Date.now());
    if (name) stmt.insertVisit.run(req.student.id, name, ts);
  }
  if (req.body.progress && typeof req.body.progress === "object") {
    const merged = mergeProgress(readProgress(req.student.id), req.body.progress);
    stmt.saveProgress.run(req.student.id, JSON.stringify(merged));
  }
  stmt.touchSeen.run(req.student.id);
  res.json({ success: true });
});

// The student's own saved progress + active days (restored on login,
// e.g. on a new phone).
router.get("/track/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    progress: readProgress(req.student.id),
    days: stmt.activeDays.all(req.student.id).map((r) => r.day),
  });
});

/* ---- teacher dashboard ---- */

router.get("/teacher/overview", requireTeacher, (req, res) => {
  const now = Date.now();
  const weekAgoDay = today(now - 6 * DAY_MS);
  const students = stmt.students.all();

  const topicRows = stmt.topicStats.all();
  const time = Object.fromEntries(stmt.timeTotals.all(weekAgoDay, today(now)).map((r) => [r.student_id, r]));
  const prog = Object.fromEntries(stmt.progressAll.all().map((r) => [r.student_id, r]));
  const labs = Object.fromEntries(stmt.labTotals.all().map((r) => [r.student_id, r]));
  const chats = Object.fromEntries(stmt.chatTotals.all().map((r) => [r.student_id, r.n]));
  const inputs = Object.fromEntries(
    stmt.inputTotals.all(today(now), today(now), weekAgoDay, weekAgoDay).map((r) => [r.student_id, r])
  );

  // class-wide per-topic numbers
  const classTopic = Object.fromEntries(TOPICS.map(([k]) => [k, { n: 0, ok: 0, students: new Set(), weakStudents: [] }]));

  const rows = students.map((s) => {
    const mine = topicRows.filter((r) => r.student_id === s.id);
    let n = 0, ok = 0;
    const topics = TOPICS.map(([key, name]) => {
      const r = mine.find((x) => x.topic === key) || { n: 0, ok: 0 };
      n += r.n;
      ok += r.ok || 0;
      if (r.n) {
        classTopic[key].n += r.n;
        classTopic[key].ok += r.ok || 0;
        classTopic[key].students.add(s.id);
      }
      const accuracy = pct(r.ok || 0, r.n);
      const v = verdict(accuracy, r.n);
      if (v === "weak") classTopic[key].weakStudents.push(displayName(s));
      return { key, name, n: r.n, accuracy, verdict: v };
    });
    const judged = topics.filter((t) => t.verdict !== "not enough data");
    const best = [...judged].sort((a, b) => b.accuracy - a.accuracy)[0];
    const worst = [...judged].sort((a, b) => a.accuracy - b.accuracy)[0];
    const t = time[s.id] || { total: 0, week: 0, today: 0, sessions: 0, days: 0 };
    const p = progressSummary(prog[s.id] && prog[s.id].json);
    const lastMs = lastActiveMs(s);
    const accuracy = pct(ok, n);
    const inactiveDays = lastMs ? Math.floor((now - lastMs) / DAY_MS) : null;
    let status = "on track";
    if (inactiveDays === null || inactiveDays > 7) status = "inactive";
    else if (accuracy !== null && n >= 5 && accuracy < 50) status = "needs help";
    else if (accuracy !== null && n >= 10 && accuracy >= 85) status = "excelling";
    return {
      id: s.id,
      name: displayName(s),
      username: s.username,
      lastActive: lastMs,
      appTimeToday: t.today || 0,
      appTimeWeek: t.week || 0,
      appTimeTotal: t.total || 0,
      sessions: t.sessions || 0,
      activeDays: t.days || 0,
      answers: n,
      accuracy,
      strongest: best && best.verdict !== "weak" ? best.name : null,
      weakest: worst && worst.verdict === "weak" ? worst.name : null,
      floorsDone: p.floors,
      floorsTotal: p.floorsTotal,
      topicsMastered: p.mastered,
      labRuns: labs[s.id] ? labs[s.id].runs : 0,
      labSuccess: labs[s.id] ? pct(labs[s.id].ok, labs[s.id].runs) : null,
      chats: chats[s.id] || 0,
      tapsToday: (inputs[s.id] && inputs[s.id].tapsToday) || 0,
      typedToday: (inputs[s.id] && inputs[s.id].typedToday) || 0,
      tapsWeek: (inputs[s.id] && inputs[s.id].tapsWeek) || 0,
      typedWeek: (inputs[s.id] && inputs[s.id].typedWeek) || 0,
      online: !!(lastMs && now - lastMs <= ONLINE_MS),
      currentScreen: s.last_screen || null,
      status,
    };
  });

  const topics = TOPICS.map(([key, name]) => {
    const c = classTopic[key];
    const accuracy = pct(c.ok, c.n);
    const reached = rows.filter((r) => {
      const p = progressSummary(prog[r.id] && prog[r.id].json);
      return p.topics[key].learn;
    }).length;
    let action = "not enough data";
    if (c.n >= 10) {
      if (accuracy < 60) action = "repeat in class";
      else if (accuracy < 75) action = "quick revision";
      else action = "class is strong";
    }
    return {
      key,
      name,
      answers: c.n,
      accuracy,
      studentsAttempted: c.students.size,
      studentsReachedLearn: reached,
      weakStudents: c.weakStudents,
      action,
    };
  });

  const active7 = rows.filter((r) => r.lastActive && now - r.lastActive <= 7 * DAY_MS).length;
  const activeToday = rows.filter((r) => r.appTimeToday > 0 || r.tapsToday > 0 || r.typedToday > 0).length;
  const totalAnswers = rows.reduce((a, r) => a + r.answers, 0);
  const totalOk = topicRows.reduce((a, r) => a + (r.ok || 0), 0);

  // things worth saying out loud to the teacher
  const insights = [];
  const repeat = topics.filter((t) => t.action === "repeat in class");
  if (repeat.length) insights.push(`Repeat in class: ${repeat.map((t) => `${t.name} (${t.accuracy}% class accuracy)`).join(", ")}.`);
  const strongT = topics.filter((t) => t.action === "class is strong");
  if (strongT.length) insights.push(`The class is strong in ${strongT.map((t) => t.name).join(", ")} – you can move faster here.`);
  const help = rows.filter((r) => r.status === "needs help");
  if (help.length) insights.push(`${help.length} student${help.length > 1 ? "s" : ""} need extra help: ${help.slice(0, 6).map((r) => r.name).join(", ")}${help.length > 6 ? "…" : ""}.`);
  const inactive = rows.filter((r) => r.status === "inactive");
  if (inactive.length) insights.push(`${inactive.length} student${inactive.length > 1 ? "s have" : " has"} not opened lamcode in over a week.`);
  const chatTop = stmt.chatTopics.all(now - 7 * DAY_MS);
  if (chatTop.length && chatTop[0].n >= 3) insights.push(`Most questions to Mr. Lam this week were about ${TOPIC_NAME[chatTop[0].topic] || chatTop[0].topic} (${chatTop[0].n} questions from ${chatTop[0].students} students).`);
  const labStats = stmt.labByExperiment.all().map((l) => ({ ...l, successRate: pct(l.ok, l.runs) }));
  const hardLab = labStats.filter((l) => l.runs >= 5 && l.successRate < 50);
  if (hardLab.length) insights.push(`Lab experiments that keep failing: ${hardLab.slice(0, 3).map((l) => `${l.title} (${l.successRate}% compile)`).join(", ")}.`);
  if (!insights.length) insights.push("Not enough class activity yet – insights appear as students use the app.");

  res.json({
    success: true,
    generatedAt: now,
    summary: {
      students: rows.length,
      activeToday,
      active7,
      avgAccuracy: pct(totalOk, totalAnswers),
      totalAnswers,
      appTimeWeek: rows.reduce((a, r) => a + r.appTimeWeek, 0),
      onlineNow: rows.filter((r) => r.online).length,
      tapsToday: rows.reduce((a, r) => a + r.tapsToday, 0),
      typedToday: rows.reduce((a, r) => a + r.typedToday, 0),
      avgAppTimeWeek: rows.length ? Math.round(rows.reduce((a, r) => a + r.appTimeWeek, 0) / rows.length) : 0,
    },
    insights,
    topics,
    students: rows,
    daily: stmt.classDaily.all(today(now - 13 * DAY_MS)),
    screens: stmt.classScreens.all(),
    lab: labStats,
    recentActivity: stmt.recentVisits.all().map((v) => ({
      screen: v.screen,
      ts: v.ts,
      student: v.full_name && v.full_name.trim() ? v.full_name : v.username,
    })),
    chatTopics: chatTop.map((c) => ({ ...c, name: TOPIC_NAME[c.topic] || c.topic })),
    recentQuestions: stmt.chatRecent.all().map((c) => ({
      question: c.question,
      topic: TOPIC_NAME[c.topic] || c.topic,
      ts: c.ts,
      student: c.full_name && c.full_name.trim() ? c.full_name : c.username,
    })),
  });
});

router.get("/teacher/students/:id", requireTeacher, (req, res) => {
  const id = Number(req.params.id);
  const s = stmt.student.get(id);
  if (!s) return res.status(404).json({ success: false, message: "Student not found." });
  const now = Date.now();

  const stats = stmt.topicStatsFor.all(id);
  const recent = stmt.recentTopicStatsFor.all(id, now - 7 * DAY_MS);
  const topics = TOPICS.map(([key, name]) => {
    const r = stats.find((x) => x.topic === key) || { n: 0, ok: 0, last: null };
    const accuracy = pct(r.ok || 0, r.n);
    const rr = recent.find((x) => x.topic === key);
    return {
      key,
      name,
      n: r.n,
      correct: r.ok || 0,
      accuracy,
      recentAccuracy: rr ? pct(rr.ok, rr.n) : null,
      last: r.last,
      verdict: verdict(accuracy, r.n),
    };
  });
  const daily = stmt.dailyFor.all(id, today(now - 13 * DAY_MS));
  const tt = stmt.timeTotals.all(today(now - 6 * DAY_MS), today(now)).find((r) => r.student_id === id) || {
    total: 0, week: 0, today: 0, sessions: 0, days: 0,
  };
  const p = stmt.progressFor.get(id);
  const totalN = topics.reduce((a, t) => a + t.n, 0);
  const totalOk = topics.reduce((a, t) => a + t.correct, 0);
  const lastMs = lastActiveMs(s);
  const inp = stmt.inputTotals
    .all(today(now), today(now), today(now - 6 * DAY_MS), today(now - 6 * DAY_MS))
    .find((r) => r.student_id === id) || {};
  const screenRow = stmt.screenOf.get(id);

  res.json({
    success: true,
    activity: {
      online: !!(lastMs && now - lastMs <= ONLINE_MS),
      currentScreen: (screenRow && screenRow.last_screen) || null,
      tapsToday: inp.tapsToday || 0,
      typedToday: inp.typedToday || 0,
      tapsWeek: inp.tapsWeek || 0,
      typedWeek: inp.typedWeek || 0,
      tapsTotal: inp.tapsTotal || 0,
      typedTotal: inp.typedTotal || 0,
      visits: stmt.visitsFor.all(id),
    },
    student: {
      id: s.id,
      name: displayName(s),
      username: s.username,
      joined: s.created_at,
      lastLogin: s.last_login_at,
      lastActive: lastMs,
    },
    time: {
      today: tt.today || 0,
      week: tt.week || 0,
      total: tt.total || 0,
      sessions: tt.sessions || 0,
      activeDays: tt.days || 0,
      avgSession: tt.sessions ? Math.round((tt.total || 0) / tt.sessions) : 0,
    },
    daily,
    screens: stmt.screensFor.all(id),
    answers: totalN,
    accuracy: pct(totalOk, totalN),
    topics,
    progress: { ...progressSummary(p && p.json), updatedAt: p ? p.updated_at : null },
    lab: stmt.labRecentFor.all(id),
    questions: stmt.chatRecentFor.all(id).map((q) => ({ ...q, topic: TOPIC_NAME[q.topic] || q.topic })),
    insights: studentInsights(topics, recent, tt, lastMs),
  });
});

module.exports = { router, logChat, logLabRun, guessTopic };
