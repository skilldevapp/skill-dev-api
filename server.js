// server.js (Express + MySQL) — uses only DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

/* ------------ ENV (only your keys) ------------ */
const PORT = process.env.PORT || 5000;
const DB_HOST = process.env.DB_HOST;
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_NAME = process.env.DB_NAME;

/* ------------ MySQL Pool (singleton) ------------ */
let pool;
async function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true, // keep DATETIME as strings
    });
    // quick connectivity check
    await pool.query("SELECT 1");
    console.log("✅ MySQL connected");
  }
  return pool;
}

/* ------------ Helpers ------------ */
async function q(sql, params = []) {
  const [rows] = await (await getPool()).query(sql, params);
  return rows;
}

async function withTx(fn) {
  const conn = await (await getPool()).getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch (_) {}
    throw err;
  } finally {
    conn.release();
  }
}

/* ------------ Health ------------ */
app.get("/health", async (_req, res) => {
  try {
    await q("SELECT 1");
    res.json({
      ok: true,
      env: {
        PORT,
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_USER_SET: !!DB_USER,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ------------ Dropdowns (lean) ------------ */
app.get("/institutions", async (_req, res) => {
  try {
    const rows = await q(
      "SELECT institution_id, name AS institution_name FROM institutions WHERE is_active = 1"
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Institutions DB Error:", err);
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.get("/courses", async (_req, res) => {
  try {
    const rows = await q(
      "SELECT course_id, course_name FROM courses WHERE is_active = 1"
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Courses DB Error:", err);
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.get("/batches", async (_req, res) => {
  try {
    const rows = await q(
      "SELECT batch_id, name AS batch_name FROM batches WHERE is_active = 1"
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Batches DB Error:", err);
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

/* ------------ SIGNUP (users + student_profiles) ------------
Body JSON:
{
  "institution_id": 1,
  "username": "john1",
  "email": "john@x.com",
  "password": "secret",
  "phone": "99999",
  "first_name": "John",
  "last_name": "Doe",
  "gender": "M",
  "dob": "2000-01-01",
  "address": "Street, City"
}
------------------------------------------------------------- */
app.post("/signup", async (req, res) => {
  const {
    institution_id = 1,
    username,
    email,
    password,
    phone,
    first_name,
    last_name,
    gender,
    dob, // 'YYYY-MM-DD'
    address,
  } = req.body || {};

  if (!username || !password || !first_name) {
    return res.status(400).json({
      success: false,
      message: "username, password, first_name are required",
    });
  }

  try {
    const userId = await withTx(async (conn) => {
      // duplicate check
      const [dup] = await conn.query(
        "SELECT user_id FROM users WHERE username = ? OR email = ? LIMIT 1",
        [username, email || username]
      );
      if (dup.length) throw new Error("Username/email already exists");

      const hash = await bcrypt.hash(password, 10);

      // role_id: 3 = Student (ensure this exists in roles)
      const [u] = await conn.query(
        `INSERT INTO users
         (institution_id, role_id, username, email, password_hash, phone, is_active)
         VALUES (?, 3, ?, ?, ?, ?, 1)`,
        [institution_id, username, email || null, hash, phone || null]
      );

      await conn.query(
        `INSERT INTO student_profiles
         (user_id, first_name, last_name, gender, dob, address)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [u.insertId, first_name, last_name || null, gender || null, dob || null, address || null]
      );

      return u.insertId;
    });

    res.json({ success: true, message: "Signup successful", user_id: userId });
  } catch (err) {
    const msg = /exists/i.test(err.message) ? err.message : "Database error";
    console.error("Signup Error:", err);
    res.status(500).json({ success: false, message: msg });
  }
});

/* ------------ LOGIN (by username or email) ------------
Body JSON:
{ "username": "john1", "password": "secret" }
or
{ "email": "john@x.com", "password": "secret" }
------------------------------------------------------- */
app.post("/login", async (req, res) => {
  const rawUser = (req.body?.username || req.body?.email || "").trim();
  const password = (req.body?.password || "").trim();

  if (!rawUser || !password) {
    return res.status(400).json({ success: false, message: "All fields required" });
  }

  try {
    const rows = await q(
      `SELECT u.user_id, u.username, u.email, u.password_hash, u.role_id, u.is_active,
              sp.first_name, sp.last_name
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.user_id
       WHERE u.username = ? OR u.email = ? LIMIT 1`,
      [rawUser, rawUser]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ success: false, message: "Invalid credentials" });
    if (!user.is_active) return res.status(403).json({ success: false, message: "Account disabled" });

    res.json({
      success: true,
      message: "Login successful",
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        role_id: user.role_id,
        name: [user.first_name, user.last_name].filter(Boolean).join(" ").trim(),
      },
    });
  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

/* ------------ Start ------------ */
app.listen(PORT, async () => {
  try {
    await getPool(); // init pool & test connection
    console.log(`🚀 Server running on port ${PORT}`);
  } catch (err) {
    console.error("❌ Failed to start server:", err.message);
    process.exit(1);
  }
});
