import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
dotenv.config();

const dbPath = process.env.DB_PATH || "attendance.sqlite";
const dbDir = path.dirname(dbPath);
if (dbDir && dbDir !== ".") {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 student_id TEXT UNIQUE,
 department TEXT,
 role TEXT NOT NULL CHECK(role IN ('admin','student'))
);
CREATE TABLE IF NOT EXISTS locations (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 latitude REAL NOT NULL,
 longitude REAL NOT NULL,
 radius_m REAL NOT NULL DEFAULT 50,
 is_active INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attendance (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL,
 attendance_date TEXT NOT NULL,
 attendance_time TEXT NOT NULL,
 latitude REAL NOT NULL,
 longitude REAL NOT NULL,
 distance_m REAL NOT NULL,
 status TEXT NOT NULL DEFAULT 'present',
 location_id INTEGER,
 location_name TEXT,
 UNIQUE(user_id, attendance_date),
 FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(location_id) REFERENCES locations(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER,
 action TEXT NOT NULL,
 details TEXT,
 created_at TEXT NOT NULL
);
`);

// Migrate existing attendance table if location columns are missing
const attendanceCols = db.prepare("PRAGMA table_info(attendance)").all().map((c) => c.name);
if (!attendanceCols.includes("location_id")) {
  db.exec("ALTER TABLE attendance ADD COLUMN location_id INTEGER");
}
if (!attendanceCols.includes("location_name")) {
  db.exec("ALTER TABLE attendance ADD COLUMN location_name TEXT");
}

const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
if (count === 0) {
  const insert = db.prepare("INSERT INTO users(name,email,password_hash,student_id,department,role) VALUES(?,?,?,?,?,?)");
  insert.run("System Administrator","admin@example.com",bcrypt.hashSync("Admin@123",10),null,"Administration","admin");
  insert.run("Demo Student","student@example.com",bcrypt.hashSync("Student@123",10),"STU001","Computer Science","student");
}

const locationCount = db.prepare("SELECT COUNT(*) AS n FROM locations").get().n;
if (locationCount === 0) {
  const lat = Number(process.env.LAB_LATITUDE);
  const lng = Number(process.env.LAB_LONGITUDE);
  const radius = Number(process.env.LAB_RADIUS_METERS || 50);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    db.prepare(`
      INSERT INTO locations(name, latitude, longitude, radius_m, is_active, created_at)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(
      process.env.LAB_NAME || "Main Laboratory",
      lat,
      lng,
      Number.isFinite(radius) && radius > 0 ? radius : 50,
      new Date().toISOString()
    );
  }
}
