
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Check Gmail settings without displaying private credentials
console.log("Gmail configuration check:", {
  host: !!process.env.SMTP_HOST,
  user: !!process.env.SMTP_USER,
  password: !!process.env.SMTP_PASS
});

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET =
  process.env.JWT_SECRET || "local-development-only-change-me";

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      "font-src": ["'self'", "https://fonts.gstatic.com", "data:"]
    }
  }
}));
app.use(cors({
  origin: process.env.CLIENT_ORIGIN
    ? process.env.CLIENT_ORIGIN.split(",").map((s) => s.trim())
    : true
}));
app.use(express.json({ limit: "20kb" }));
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300
}));

const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function getActiveLocations() {
  return db.prepare(`
    SELECT id, name, latitude, longitude, radius_m, is_active, created_at
    FROM locations
    WHERE is_active = 1
    ORDER BY id ASC
  `).all();
}

function validateLocationInput({ name, latitude, longitude, radius }) {
  const cleanName = String(name || "").trim();
  const lat = Number(latitude);
  const lng = Number(longitude);
  const rad = radius === undefined || radius === "" ? 50 : Number(radius);

  if (!cleanName) {
    return { error: "Location name is required" };
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { error: "Latitude must be a valid number between -90 and 90" };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { error: "Longitude must be a valid number between -180 and 180" };
  }
  if (!Number.isFinite(rad) || rad <= 0 || rad > 50000) {
    return { error: "Radius must be between 1 and 50000 meters" };
  }

  return { name: cleanName, latitude: lat, longitude: lng, radius: rad };
}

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

const VELTECH_STUDENT_EMAIL_RE = /^vtu\d{4,6}@veltech\.edu\.in$/i;
const VELTECH_EMAIL_MSG =
  "Only Vel Tech student emails (vtu + 4 to 6 digits + @veltech.edu.in, e.g. vtu12345@veltech.edu.in) are allowed.";

function signUserResponse(user) {
  const token = jwt.sign({
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email
  }, JWT_SECRET, { expiresIn: "8h" });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.student_id,
      department: user.department
    }
  };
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
    const payload = jwt.verify(token, JWT_SECRET);
    const dbUser = db.prepare(
      "SELECT id, role, name, email FROM users WHERE id=?"
    ).get(payload.id);
    if (!dbUser) {
      return res.status(401).json({
        error: "User account no longer exists"
      });
    }
    req.user = dbUser;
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

  const cleanEmail = String(email).trim().toLowerCase();

  const user = db.prepare(
    "SELECT * FROM users WHERE email=?"
  ).get(cleanEmail);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({
      error: "Invalid email or password"
    });
  }

  if (user.role === "student" && !VELTECH_STUDENT_EMAIL_RE.test(user.email)) {
    return res.status(403).json({
      error: VELTECH_EMAIL_MSG
    });
  }

  res.json(signUserResponse(user));
});

// Student self-registration
app.post("/api/auth/register", (req, res) => {
  const { name, email, password, studentId, department } = req.body || {};

  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanStudentId = String(studentId || "").trim();
  const cleanDepartment = String(department || "").trim();

  if (!cleanName || !cleanEmail || !password || !cleanStudentId) {
    return res.status(400).json({
      error: "Full name, Vel Tech email, student ID, and password are required"
    });
  }

  if (!VELTECH_STUDENT_EMAIL_RE.test(cleanEmail)) {
    return res.status(400).json({
      error: VELTECH_EMAIL_MSG
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      error: "Password must be at least 6 characters"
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
      cleanName,
      cleanEmail,
      bcrypt.hashSync(String(password), 10),
      cleanStudentId,
      cleanDepartment
    );

    const user = db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid);
    log(user.id, "STUDENT_REGISTERED", `${cleanStudentId} (${cleanEmail})`);

    res.status(201).json(signUserResponse(user));
  } catch {
    res.status(409).json({
      error: "An account with this email or student ID already exists"
    });
  }
});

// Current user
app.get("/api/me", auth, (req, res) => {
  const user = db.prepare(
    "SELECT id, name, email, role, student_id AS studentId, department FROM users WHERE id=?"
  ).get(req.user.id);

  if (!user) {
    return res.status(401).json({ error: "User no longer exists" });
  }

  res.json({ user });
});

// Active campus location information
app.get("/api/lab", auth, (_req, res) => {
  const active = getActiveLocations();
  const activeLocations = active.map((loc) => ({
    id: loc.id,
    name: loc.name,
    radius: loc.radius_m
  }));

  res.json({
    name: activeLocations.length === 1
      ? activeLocations[0].name
      : activeLocations.length > 1
        ? `${activeLocations.length} active campus locations`
        : "No active location",
    radius: activeLocations[0]?.radius ?? null,
    activeLocations
  });
});

// Mark attendance
app.post("/api/attendance/mark", auth, (req, res) => {
  if (req.user.role !== "student") {
    return res.status(403).json({
      error: "Only students can mark attendance"
    });
  }

  if (!VELTECH_STUDENT_EMAIL_RE.test(req.user.email || "")) {
    return res.status(403).json({
      error: VELTECH_EMAIL_MSG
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

  const now = new Date();
  const start = (process.env.SESSION_START || "00:00").split(":").map(Number);
  const end = (process.env.SESSION_END || "23:59").split(":").map(Number);
  const startMin = (Number.isFinite(start[0]) ? start[0] : 0) * 60 + (Number.isFinite(start[1]) ? start[1] : 0);
  const endMin = (Number.isFinite(end[0]) ? end[0] : 23) * 60 + (Number.isFinite(end[1]) ? end[1] : 59);
  const minutes = now.getHours() * 60 + now.getMinutes();

  if (minutes < startMin || minutes > endMin) {
    return res.status(403).json({
      error: "Attendance session is currently closed"
    });
  }

  const today = dateKey(now);

  const existing = db.prepare(
    "SELECT id FROM attendance WHERE user_id=? AND attendance_date=?"
  ).get(req.user.id, today);

  if (existing) {
    return res.status(409).json({
      error: "Attendance has already been marked today"
    });
  }

  const activeLocations = getActiveLocations();

  if (!activeLocations.length) {
    return res.status(503).json({
      error: "No active campus location is configured. Please ask an admin to activate a location."
    });
  }

  let nearest = null;
  let matched = null;

  for (const loc of activeLocations) {
    const dist = distanceMeters(latitude, longitude, loc.latitude, loc.longitude);
    if (!nearest || dist < nearest.dist) {
      nearest = { ...loc, dist };
    }
    if (dist <= loc.radius_m && (!matched || dist < matched.dist)) {
      matched = { ...loc, dist };
    }
  }

  if (!matched) {
    return res.status(403).json({
      error: `Outside the authorized campus area. Nearest active location: ${nearest.name} (~${Math.round(nearest.dist)} m away; allowed: ${Math.round(nearest.radius_m)} m).`
    });
  }

  db.prepare(`
    INSERT INTO attendance(
      user_id, attendance_date, attendance_time,
      latitude, longitude, distance_m, status,
      location_id, location_name
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    today,
    now.toISOString(),
    latitude,
    longitude,
    matched.dist,
    "present",
    matched.id,
    matched.name
  );

  log(
    req.user.id,
    "ATTENDANCE_MARKED",
    `location=${matched.name}; distance_m=${Math.round(matched.dist)}`
  );

  res.json({
    message: "Attendance marked successfully",
    locationName: matched.name,
    distanceMeters: Math.round(matched.dist),
    date: today
  });
});

// Student attendance history
app.get("/api/attendance/mine", auth, (req, res) => {
  const rows = db.prepare(`
    SELECT attendance_date, attendance_time, distance_m, status, location_name
    FROM attendance
    WHERE user_id=?
    ORDER BY attendance_date DESC
  `).all(req.user.id);

  res.json({ records: rows });
});

// Admin: list campus locations
app.get("/api/admin/locations", auth, adminOnly, (_req, res) => {
  const locations = db.prepare(`
    SELECT id, name, latitude, longitude, radius_m, is_active, created_at
    FROM locations
    ORDER BY is_active DESC, id ASC
  `).all();

  res.json({ locations });
});

// Admin: create campus location
app.post("/api/admin/locations", auth, adminOnly, (req, res) => {
  const parsed = validateLocationInput(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const makeActive = req.body?.makeActive !== false;
  const exclusive = req.body?.exclusive !== false;

  const insertTx = db.transaction(() => {
    if (makeActive && exclusive) {
      db.prepare("UPDATE locations SET is_active = 0").run();
    }
    const result = db.prepare(`
      INSERT INTO locations(name, latitude, longitude, radius_m, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      parsed.name,
      parsed.latitude,
      parsed.longitude,
      parsed.radius,
      makeActive ? 1 : 0,
      new Date().toISOString()
    );
    return result.lastInsertRowid;
  });

  const newId = insertTx();
  const location = db.prepare("SELECT * FROM locations WHERE id=?").get(newId);

  log(
    req.user.id,
    "LOCATION_CREATED",
    `id=${newId}; name=${parsed.name}; active=${makeActive}`
  );

  res.status(201).json({ message: "Location created", location });
});

// Admin: update campus location
app.put("/api/admin/locations/:id", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Location not found" });
  }

  const parsed = validateLocationInput(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  db.prepare(`
    UPDATE locations
    SET name=?, latitude=?, longitude=?, radius_m=?
    WHERE id=?
  `).run(parsed.name, parsed.latitude, parsed.longitude, parsed.radius, id);

  const location = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  log(req.user.id, "LOCATION_UPDATED", `id=${id}; name=${parsed.name}`);

  res.json({ message: "Location updated", location });
});

// Admin: activate (switch to or add) campus location
app.post("/api/admin/locations/:id/activate", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Location not found" });
  }

  const exclusive = req.body?.exclusive !== false;

  db.transaction(() => {
    if (exclusive) {
      db.prepare("UPDATE locations SET is_active = 0").run();
    }
    db.prepare("UPDATE locations SET is_active = 1 WHERE id=?").run(id);
  })();

  const location = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  log(
    req.user.id,
    "LOCATION_ACTIVATED",
    `id=${id}; name=${existing.name}; exclusive=${exclusive}`
  );

  res.json({
    message: exclusive
      ? `Active location switched to ${existing.name}`
      : `${existing.name} added to active locations`,
    location
  });
});

// Admin: deactivate campus location
app.post("/api/admin/locations/:id/deactivate", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Location not found" });
  }

  db.prepare("UPDATE locations SET is_active = 0 WHERE id=?").run(id);
  log(req.user.id, "LOCATION_DEACTIVATED", `id=${id}; name=${existing.name}`);

  res.json({ message: `${existing.name} deactivated` });
});

// Admin: delete campus location
app.delete("/api/admin/locations/:id", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM locations WHERE id=?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Location not found" });
  }

  db.prepare("DELETE FROM locations WHERE id=?").run(id);
  log(req.user.id, "LOCATION_DELETED", `id=${id}; name=${existing.name}`);

  res.json({ message: "Location deleted" });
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
      a.attendance_time,
      a.location_name,
      a.distance_m
    FROM users u
    LEFT JOIN attendance a
      ON a.user_id=u.id AND a.attendance_date=?
    WHERE u.role='student'
    ORDER BY u.name
  `).all(date);

  const activeLocations = getActiveLocations().map((loc) => ({
    id: loc.id,
    name: loc.name,
    radius_m: loc.radius_m,
    latitude: loc.latitude,
    longitude: loc.longitude
  }));

  res.json({
    date,
    total,
    present,
    absent: total - present,
    percentage: total
      ? Math.round(present / total * 100)
      : 0,
    activeLocations,
    students
  });
});

// List students with attendance status for date
app.get("/api/admin/students", auth, adminOnly, (req, res) => {
  const date = String(req.query.date || dateKey());
  const students = db.prepare(`
    SELECT
      u.id, u.name, u.email, u.student_id, u.department,
      CASE WHEN a.id IS NULL THEN 'absent' ELSE 'present' END AS status,
      a.attendance_time,
      a.location_name
    FROM users u
    LEFT JOIN attendance a
      ON a.user_id=u.id AND a.attendance_date=?
    WHERE u.role='student'
    ORDER BY u.name
  `).all(date);

  const presentCount = students.filter((s) => s.status === "present").length;
  res.json({
    date,
    presentCount,
    absentCount: students.length - presentCount,
    students
  });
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

  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanStudentId = String(studentId || "").trim();
  const cleanDepartment = String(department || "").trim();

  if (!cleanName || !cleanEmail || !password || !cleanStudentId) {
    return res.status(400).json({
      error: "Name, email, password and student ID are required"
    });
  }

  if (!VELTECH_STUDENT_EMAIL_RE.test(cleanEmail)) {
    return res.status(400).json({
      error: VELTECH_EMAIL_MSG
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
      cleanName,
      cleanEmail,
      bcrypt.hashSync(password, 10),
      cleanStudentId,
      cleanDepartment
    );

    log(req.user.id, "STUDENT_CREATED", `${cleanStudentId} (${cleanEmail})`);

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

// Remove student
app.delete("/api/admin/students/:id", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(
    "SELECT id, name, email, student_id, role FROM users WHERE id=?"
  ).get(id);

  if (!existing || existing.role !== "student") {
    return res.status(404).json({ error: "Student not found" });
  }

  db.transaction(() => {
    db.prepare("DELETE FROM attendance WHERE user_id=?").run(id);
    db.prepare("DELETE FROM users WHERE id=?").run(id);
  })();

  log(
    req.user.id,
    "STUDENT_DELETED",
    `${existing.student_id || existing.id} (${existing.email})`
  );

  res.json({ message: `Removed student ${existing.name}` });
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

// Serve built React frontend in production
const clientDist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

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
