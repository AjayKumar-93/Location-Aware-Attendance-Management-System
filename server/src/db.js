import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
dotenv.config();

export const db = new Database("attendance.sqlite");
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
CREATE TABLE IF NOT EXISTS attendance (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL,
 attendance_date TEXT NOT NULL,
 attendance_time TEXT NOT NULL,
 latitude REAL NOT NULL,
 longitude REAL NOT NULL,
 distance_m REAL NOT NULL,
 status TEXT NOT NULL DEFAULT 'present',
 UNIQUE(user_id, attendance_date),
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER,
 action TEXT NOT NULL,
 details TEXT,
 created_at TEXT NOT NULL
);
`);

const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
if (count === 0) {
  const insert = db.prepare("INSERT INTO users(name,email,password_hash,student_id,department,role) VALUES(?,?,?,?,?,?)");
  insert.run("System Administrator","admin@example.com",bcrypt.hashSync("Admin@123",10),null,"Administration","admin");
  insert.run("Demo Student","student@example.com",bcrypt.hashSync("Student@123",10),"STU001","Computer Science","student");
}
