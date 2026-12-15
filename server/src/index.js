
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { db } from "./db.js";

dotenv.config();

// Check Gmail settings without displaying private credentials
console.log("Gmail configuration check:", {
  host: !!process.env.SMTP_HOST,
  user: !!process.env.SMTP_USER,
  password: !!process.env.SMTP_PASS
});

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET =
  process.env.JWT_SECRET || "local-development-only-change-me";

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
}));
app.use(express.json({ limit: "20kb" }));
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300
}));

const lab = () => ({
  name: process.env.LAB_NAME || "Main Laboratory",
  latitude: Number(process.env.LAB_LATITUDE),
  longitude: Number(process.env.LAB_LONGITUDE),
  radius: Number(process.env.LAB_RADIUS_METERS || 50)
});

const dateKey = () => new Date().toISOString().slice(0, 10);

function distanceMeters(lat1, lon1, lat2, lon2) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) *
    Math.cos(rad(lat2)) *
    Math.sin(dLon / 2) ** 2;

  return 6371000 * 2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function auth(req, res, next) {
  const token = (req.headers.authorization || "")
    .replace(/^Bearer\s+/i, "");

  if (!token) {
    return res.status(401).json({
      error: "Authentication required"
    });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      error: "Invalid or expired session"
    });
  }
}

const adminOnly = (req, res, next) =>
  req.user.role === "admin"
    ? next()
    : res.status(403).json({
        error: "Admin access required"
      });

function log(userId, action, details = "") {
  db.prepare(`
    INSERT INTO audit_logs(user_id, action, details, created_at)
    VALUES (?, ?, ?, ?)
  `).run(userId, action, details, new Date().toISOString());
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "attendance-api" });
});

// Login
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({
      error: "Email and password are required"
    });
  }

  const user = db.prepare(
    "SELECT * FROM users WHERE email=?"
  ).get(String(email).trim().toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({
      error: "Invalid email or password"
    });
  }

  const token = jwt.sign({
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email
  }, JWT_SECRET, { expiresIn: "8h" });

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.student_id,
      department: user.department
    }
  });
});

// Current user
app.get("/api/me", auth, (req, res) => {
  res.json({ user: req.user });
});

// Laboratory information
app.get("/api/lab", auth, (req, res) => {
  const l = lab();
  res.json({
    name: l.name,
    radius: l.radius
  });
});

// Mark attendance
app.post("/api/attendance/mark", auth, (req, res) => {
  if (req.user.role !== "student") {
    return res.status(403).json({
      error: "Only students can mark attendance"
    });
  }

  const { latitude, longitude } = req.body || {};

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({
      error: "Valid location coordinates are required"
    });
  }

  const l = lab();

  if (!Number.isFinite(l.latitude) ||
      !Number.isFinite(l.longitude)) {
    return res.status(500).json({
      error: "Lab coordinates are not configured in server/.env"
    });
  }

  const dist = distanceMeters(
    latitude,
    longitude,
    l.latitude,
    l.longitude
  );

  if (dist > l.radius) {
    return res.status(403).json({
      error: `Outside the authorized lab area. Approximate distance: ${Math.round(dist)} m; allowed: ${l.radius} m.`
    });
  }

  const today = dateKey();

  const existing = db.prepare(
    "SELECT id FROM attendance WHERE user_id=? AND attendance_date=?"
  ).get(req.user.id, today);

  if (existing) {
    return res.status(409).json({
      error: "Attendance has already been marked today"
    });
  }

  const now = new Date();

  const start = (process.env.SESSION_START || "00:00")
    .split(":").map(Number);

  const end = (process.env.SESSION_END || "23:59")
    .split(":").map(Number);

  const minutes = now.getHours() * 60 + now.getMinutes();

  if (
    minutes < start[0] * 60 + start[1] ||
    minutes > end[0] * 60 + end[1]
  ) {
    return res.status(403).json({
      error: "Attendance session is currently closed"
    });
  }

  db.prepare(`
    INSERT INTO attendance(
      user_id, attendance_date, attendance_time,
      latitude, longitude, distance_m, status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    today,
    now.toISOString(),
    latitude,
    longitude,
    dist,
    "present"
  );

  log(
    req.user.id,
    "ATTENDANCE_MARKED",
    `distance_m=${Math.round(dist)}`
  );

  res.json({
    message: "Attendance marked successfully",
    distanceMeters: Math.round(dist),
    date: today
  });
});

// Student attendance history
app.get("/api/attendance/mine", auth, (req, res) => {
  const rows = db.prepare(`
    SELECT attendance_date, attendance_time, distance_m, status
    FROM attendance
    WHERE user_id=?
    ORDER BY attendance_date DESC
  `).all(req.user.id);

  res.json({ records: rows });
});

// Admin attendance summary
app.get("/api/admin/summary", auth, adminOnly, (req, res) => {
  const date = String(req.query.date || dateKey());

  const total = db.prepare(
    "SELECT COUNT(*) AS n FROM users WHERE role='student'"
  ).get().n;

  const present = db.prepare(`
    SELECT COUNT(*) AS n
    FROM attendance
    WHERE attendance_date=? AND status='present'
  `).get(date).n;

  const students = db.prepare(`
    SELECT
      u.id, u.name, u.email, u.student_id, u.department,
      CASE WHEN a.id IS NULL THEN 'absent' ELSE 'present' END AS status,
      a.attendance_time
    FROM users u
    LEFT JOIN attendance a
      ON a.user_id=u.id AND a.attendance_date=?
    WHERE u.role='student'
    ORDER BY u.name
  `).all(date);

  res.json({
    date,
    total,
    present,
    absent: total - present,
    percentage: total
      ? Math.round(present / total * 100)
      : 0,
    students
  });
});

// List students
app.get("/api/admin/students", auth, adminOnly, (_req, res) => {
  const students = db.prepare(`
    SELECT id, name, email, student_id, department
    FROM users
    WHERE role='student'
    ORDER BY name
  `).all();

  res.json({ students });
});

// Add student
app.post("/api/admin/students", auth, adminOnly, (req, res) => {
  const {
    name,
    email,
    password,
    studentId,
    department
  } = req.body || {};

  if (!name || !email || !password || !studentId) {
    return res.status(400).json({
      error: "Name, email, password and student ID are required"
    });
  }

  try {
    const result = db.prepare(`
      INSERT INTO users(
        name, email, password_hash,
        student_id, department, role
      )
      VALUES (?, ?, ?, ?, ?, 'student')
    `).run(
      name,
      email.trim().toLowerCase(),
      bcrypt.hashSync(password, 10),
      studentId,
      department || ""
    );

    log(req.user.id, "STUDENT_CREATED", studentId);

    res.status(201).json({
      id: result.lastInsertRowid,
      message: "Student created"
    });
  } catch {
    res.status(409).json({
      error: "Email or student ID already exists"
    });
  }
});

// Send absent reminder emails
app.post("/api/admin/reminders", auth, adminOnly, async (req, res) => {
  const date = String(req.body?.date || dateKey());

  const absent = db.prepare(`
    SELECT u.name, u.email
    FROM users u
    LEFT JOIN attendance a
      ON a.user_id=u.id AND a.attendance_date=?
    WHERE u.role='student' AND a.id IS NULL
  `).all(date);

  if (!absent.length) {
    return res.json({
      message: "No absent students for this date",
      sent: 0,
      failed: 0
    });
  }

  if (
    !process.env.SMTP_HOST ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS
  ) {
    return res.status(503).json({
      error: "SMTP is not configured. Check server/.env.",
      absentCount: absent.length
    });
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE) === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  // Verify Gmail connection before sending
  try {
    await transporter.verify();
    console.log("Gmail SMTP connection successful");
  } catch (error) {
    console.error("Gmail SMTP connection failed:", error.message);

    return res.status(503).json({
      error: "Gmail connection failed. Check SMTP settings and App Password."
    });
  }

  let sent = 0;
  let failed = 0;

  for (const student of absent) {
    try {
      if (!student.email) {
        throw new Error("Student email address is missing");
      }

      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: student.email,
        subject: "Attendance Reminder - Laboratory Session",
        text: `Dear ${student.name},

Our attendance records indicate that you were absent from the laboratory session on ${date}.

Please contact your faculty coordinator if you have any concerns.

Regards,
Laboratory Administration`
      });

      sent++;
      console.log(`Reminder sent successfully to ${student.email}`);

    } catch (error) {
      failed++;
      console.error(
        `Email failed for ${student.email}:`,
        error.message
      );
    }
  }

  log(
    req.user.id,
    "ABSENCE_REMINDERS_SENT",
    `date=${date}; sent=${sent}; failed=${failed}`
  );

  res.json({
    message: "Reminder email process completed",
    sent,
    failed,
    total: absent.length
  });
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({
    error: "Internal server error"
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`API running at http://localhost:${PORT}`);
});
