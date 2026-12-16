import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate, NavLink, useNavigate, Link } from "react-router-dom";
import {
  MapPin,
  LogOut,
  Users,
  ClipboardCheck,
  Mail,
  RefreshCw,
  Crosshair,
  Plus,
  CheckCircle2,
  Trash2,
  Edit2,
  Navigation
} from "lucide-react";
import api from "./api";

const VELTECH_STUDENT_EMAIL_RE = /^vtu\d{4,6}@veltech\.edu\.in$/i;
const VELTECH_EMAIL_ERROR =
  "Email must start with vtu followed by 4 to 6 digits and end with @veltech.edu.in (e.g. vtu12345@veltech.edu.in).";

const localDateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function requestBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser does not support location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => {
        reject(
          new Error(
            err.code === 1
              ? "Location permission denied. Allow location for localhost."
              : "Unable to get your location. Try again near a window."
          )
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

function Login({ onLogin }) {
  const [role, setRole] = useState("student");
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [studentIdEdited, setStudentIdEdited] = useState(false);
  const [department, setDepartment] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const chooseRole = (selectedRole) => {
    setRole(selectedRole);
    setSuccess("");
    setError("");

    if (selectedRole === "student") {
      setEmail("");
      setPassword("");
    } else {
      setMode("login");
      setEmail("admin@example.com");
      setPassword("Admin@123");
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setSuccess("");
    setError("");
  };

  const handleEmailChange = (val) => {
    setEmail(val);
    if (role === "student" && mode === "register" && !studentIdEdited) {
      const match = val.trim().match(/^vtu(\d{4,6})/i);
      if (match) {
        setStudentId(`VTU${match[1]}`);
      }
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSuccess("");
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    if (role === "student" && !VELTECH_STUDENT_EMAIL_RE.test(cleanEmail)) {
      setError(VELTECH_EMAIL_ERROR);
      return;
    }

    setBusy(true);
    try {
      if (role === "student" && mode === "register") {
        await api.post("/auth/register", {
          name,
          email: cleanEmail,
          password,
          studentId,
          department
        });
        setMode("login");
        setName("");
        setStudentId("");
        setStudentIdEdited(false);
        setDepartment("");
        setEmail("");
        setPassword("");
        setSuccess("Account created successfully. Please enter your email and password to sign in.");
      } else {
        const r = await api.post("/auth/login", { email: cleanEmail, password });

        if (r.data.user.role !== role) {
          setError(`Please use a ${role} account.`);
          return;
        }

        localStorage.setItem("token", r.data.token);
        onLogin(r.data.user);
      }
    } catch (e) {
      setError(
        e.response?.data?.error ||
          (mode === "register" ? "Account creation failed" : "Login failed")
      );
    } finally {
      setBusy(false);
    }
  };

  const isRegister = role === "student" && mode === "register";

  return (
    <div className="login-wrap">
      <form className="login card" onSubmit={submit}>
        <div className="brand-icon">
          <MapPin />
        </div>

        <h1>Vel Tech Attendance Portal</h1>
        <p className="muted">Select your portal to continue</p>

        <div style={{ display: "flex", gap: "10px", margin: "20px 0" }}>
          <button
            type="button"
            className={role === "student" ? "primary" : "ghost"}
            onClick={() => chooseRole("student")}
            style={{ flex: 1 }}
          >
            Student Login
          </button>

          <button
            type="button"
            className={role === "admin" ? "primary" : "ghost"}
            onClick={() => chooseRole("admin")}
            style={{ flex: 1 }}
          >
            Admin Login
          </button>
        </div>

        {isRegister && (
          <>
            <label>Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </>
        )}

        <label>{role === "student" ? "Vel Tech Email" : "Email"}</label>
        <input
          type="email"
          placeholder={role === "student" && !isRegister ? "Enter email" : undefined}
          value={email}
          onChange={(e) => handleEmailChange(e.target.value)}
          required
        />

        {isRegister && (
          <>
            <label>Student ID</label>
            <input
              type="text"
              value={studentId}
              onChange={(e) => {
                setStudentIdEdited(true);
                setStudentId(e.target.value);
              }}
              required
            />

            <label>Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </>
        )}

        <label>Password</label>
        <input
          type="password"
          placeholder={role === "student" && !isRegister ? "Enter password" : undefined}
          minLength={isRegister ? 6 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {success && <p className="success">{success}</p>}
        {error && <p className="error">{error}</p>}

        <button className="primary full" type="submit" disabled={busy}>
          {busy
            ? "Please wait…"
            : isRegister
              ? "Create Account"
              : `Sign in as ${role === "student" ? "Student" : "Admin"}`}
        </button>

        {role === "student" && (
          <div className="auth-switch">
            {isRegister ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => switchMode("login")}
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New student?{" "}
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => switchMode("register")}
                >
                  Create account
                </button>
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

function Shell({ user, onLogout, children }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <MapPin /> LabTrack
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="nav-links">
          {user.role === "admin" ? (
            <>
              <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
                <ClipboardCheck size={18} /> Overview
              </NavLink>
              <NavLink to="/locations" className={({ isActive }) => (isActive ? "active" : "")}>
                <MapPin size={18} /> Locations
              </NavLink>
              <NavLink to="/students" className={({ isActive }) => (isActive ? "active" : "")}>
                <Users size={18} /> Students
              </NavLink>
            </>
          ) : (
            <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
              <ClipboardCheck size={18} /> My attendance
            </NavLink>
          )}
        </nav>
        <div className="side-bottom">
          <div className="user-chip">
            <div className="avatar">{user.name?.[0]}</div>
            <div>
              <b>{user.name}</b>
              <small>{user.role}</small>
            </div>
          </div>
          <button className="ghost logout" onClick={onLogout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <header>
          <div>
            <span className="eyebrow">ATTENDANCE MANAGEMENT</span>
            <h2>{user.role === "admin" ? "Admin dashboard" : "Student dashboard"}</h2>
          </div>
          <div className="header-right">
            <span className="date">
              {new Date().toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric"
              })}
            </span>
            <button className="ghost mobile-logout" onClick={onLogout} title="Sign out">
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

function StudentHome({ user }) {
  const [lab, setLab] = useState(null);
  const [records, setRecords] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isEligibleEmail = VELTECH_STUDENT_EMAIL_RE.test(user?.email || "");

  const load = async () => {
    try {
      const [l, r] = await Promise.all([api.get("/lab"), api.get("/attendance/mine")]);
      setLab(l.data);
      setRecords(r.data.records);
    } catch (e) {
      setError(e.response?.data?.error || "Could not load attendance");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const today = localDateKey();
  const todayRecord = records.find((r) => r.attendance_date === today);
  const activeLocations = lab?.activeLocations || [];

  const mark = async () => {
    setMessage("");
    setError("");
    setBusy(true);

    try {
      const coords = await requestBrowserLocation();
      const r = await api.post("/attendance/mark", {
        latitude: coords.latitude,
        longitude: coords.longitude
      });
      setMessage(
        `${r.data.message} at ${r.data.locationName} (about ${r.data.distanceMeters} m away)`
      );
      await load();
    } catch (e) {
      setError(e.response?.data?.error || e.message || "Attendance failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="welcome">
        <div>
          <span className="eyebrow light">LOCATION VERIFIED ATTENDANCE</span>
          <h1>Good to see you!</h1>
          <p>Attendance can only be marked inside an active authorized campus location.</p>
        </div>
        <div className="welcome-pin">
          <MapPin size={34} />
        </div>
      </section>

      <div className="grid two">
        <div className="card">
          <div className="card-head">
            <h3>Mark today's attendance</h3>
            <span className="pill">GPS check</span>
          </div>
          <p className="muted">
            Your current location will be checked against active campus location(s):
          </p>

          {activeLocations.length > 0 ? (
            <div className="location-list-pills">
              {activeLocations.map((loc) => (
                <div key={loc.id} className="location-note compact">
                  <MapPin size={17} />
                  <span>
                    <b>{loc.name}</b> · Allowed radius: <b>{Math.round(loc.radius)} m</b>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="location-note">
              <MapPin size={19} />
              <span>No active campus location configured right now.</span>
            </div>
          )}

          {!isEligibleEmail ? (
            <p className="error">
              Only Vel Tech students (<code>vtu</code> + 4–6 digits + <code>@veltech.edu.in</code>) are allowed to mark attendance.
            </p>
          ) : todayRecord ? (
            <div className="success" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CheckCircle2 size={17} />
              <span>
                Marked present today
                {todayRecord.location_name ? ` at ${todayRecord.location_name}` : ""} (
                {new Date(todayRecord.attendance_time).toLocaleTimeString()})
              </span>
            </div>
          ) : (
            <button
              className="primary"
              onClick={mark}
              disabled={busy || activeLocations.length === 0}
            >
              {busy ? (
                <>
                  <RefreshCw className="spin" size={16} /> Checking location…
                </>
              ) : (
                <>
                  <MapPin size={17} /> Mark attendance
                </>
              )}
            </button>
          )}

          {message && <p className="success">{message}</p>}
          {error && <p className="error">{error}</p>}

          <p className="hint">
            Please enable location permission. Location is checked by the server before attendance is saved.
          </p>
        </div>

        <div className="card">
          <h3>Attendance snapshot</h3>
          <div className="big-number">{records.length}</div>
          <p className="muted">Attendance records marked</p>
          <div className="status-line">
            <span className="dot green"></span> Present records are saved securely
          </div>
        </div>
      </div>

      <div className="card">
        <h3>My attendance history</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Campus Location</th>
                <th>Distance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {records.length ? (
                records.map((r, i) => (
                  <tr key={i}>
                    <td>{r.attendance_date}</td>
                    <td>{new Date(r.attendance_time).toLocaleTimeString()}</td>
                    <td>{r.location_name || "Main Laboratory"}</td>
                    <td>{Math.round(r.distance_m)} m</td>
                    <td>
                      <span className="status present">Present</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="empty">
                    No attendance records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function AdminHome() {
  const [data, setData] = useState(null);
  const [locations, setLocations] = useState([]);
  const [date, setDate] = useState(localDateKey());
  const [filter, setFilter] = useState("all");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);

  const load = async () => {
    setErr("");
    try {
      const [sumRes, locRes] = await Promise.all([
        api.get("/admin/summary", { params: { date } }),
        api.get("/admin/locations")
      ]);
      setData(sumRes.data);
      setLocations(locRes.data.locations);
    } catch (e) {
      setErr(e.response?.data?.error || "Unable to load summary");
    }
  };

  useEffect(() => {
    load();
  }, [date]);

  const reminders = async () => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const r = await api.post("/admin/reminders", { date });
      setMsg(`${r.data.message}. Sent: ${r.data.sent}, failed: ${r.data.failed}.`);
    } catch (e) {
      setErr(e.response?.data?.error || "Email reminder failed");
    } finally {
      setBusy(false);
    }
  };

  const quickSwitch = async (locationId) => {
    if (!locationId) return;
    setLocBusy(true);
    setMsg("");
    setErr("");
    try {
      const r = await api.post(`/admin/locations/${locationId}/activate`, { exclusive: true });
      setMsg(r.data.message);
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Failed to switch location");
    } finally {
      setLocBusy(false);
    }
  };

  const activeLocs = data?.activeLocations || [];
  const singleActiveId = activeLocs.length === 1 ? String(activeLocs[0].id) : "";

  return (
    <>
      <div className="toolbar">
        <div>
          <h3>Attendance overview</h3>
          <p className="muted">Daily attendance summary and absent student follow-up.</p>
        </div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="card active-loc-banner">
        <div className="active-loc-info">
          <div className="brand-icon small-icon">
            <MapPin size={20} />
          </div>
          <div>
            <span className="eyebrow">ACTIVE CAMPUS LOCATION</span>
            <div className="active-loc-names">
              {activeLocs.length === 0 ? (
                <b className="red-text">No active location selected</b>
              ) : (
                activeLocs.map((loc) => (
                  <span key={loc.id} className="pill">
                    {loc.name} ({Math.round(loc.radius_m)} m)
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
        <div className="active-loc-controls">
          <select
            value={singleActiveId}
            disabled={locBusy || locations.length === 0}
            onChange={(e) => quickSwitch(e.target.value)}
            aria-label="Quick switch active location"
          >
            <option value="">
              {activeLocs.length > 1 ? "Multiple active — switch to…" : "Switch active location…"}
            </option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name} ({Math.round(loc.radius_m)} m)
              </option>
            ))}
          </select>
          <Link to="/locations" className="btn-secondary">
            <Navigation size={15} /> Manage locations
          </Link>
        </div>
      </div>

      {err && <p className="error">{err}</p>}
      {msg && <p className="success">{msg}</p>}

      {data && (
        <>
          <div className="stats">
            <div className="stat card">
              <span>Total students</span>
              <b>{data.total}</b>
              <small>Registered students</small>
            </div>
            <div className="stat card">
              <span>Present</span>
              <b className="green-text">{data.present}</b>
              <small>Marked present</small>
            </div>
            <div className="stat card">
              <span>Absent</span>
              <b className="red-text">{data.absent}</b>
              <small>Not marked present</small>
            </div>
            <div className="stat card">
              <span>Attendance rate</span>
              <b>{data.percentage}%</b>
              <small>For selected date</small>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3>Student attendance</h3>
                <p className="muted">
                  {data.date} · {data.students.length} students
                </p>
              </div>
              <div className="active-loc-controls">
                <div className="filter-tabs">
                  <button
                    type="button"
                    className={filter === "all" ? "primary" : "btn-secondary"}
                    onClick={() => setFilter("all")}
                  >
                    All ({data.students.length})
                  </button>
                  <button
                    type="button"
                    className={filter === "present" ? "primary" : "btn-secondary"}
                    onClick={() => setFilter("present")}
                  >
                    Present ({data.present})
                  </button>
                  <button
                    type="button"
                    className={filter === "absent" ? "primary" : "btn-secondary"}
                    onClick={() => setFilter("absent")}
                  >
                    Absent ({data.absent})
                  </button>
                </div>
                {filter !== "present" && (
                  <button
                    className="primary"
                    onClick={reminders}
                    disabled={busy || data.absent === 0}
                  >
                    <Mail size={16} />
                    {busy ? "Sending…" : "Send absent reminders"}
                  </button>
                )}
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Department</th>
                    <th>Location</th>
                    <th>Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.students
                    .filter((s) => filter === "all" || s.status === filter)
                    .map((s) => (
                      <tr key={s.id}>
                        <td>
                          <b>{s.name}</b>
                          <div className="muted" style={{ fontSize: "11px" }}>
                            {s.email}
                          </div>
                        </td>
                        <td>{s.student_id}</td>
                        <td>{s.department || "—"}</td>
                        <td>{s.location_name || "—"}</td>
                        <td>
                          {s.attendance_time
                            ? new Date(s.attendance_time).toLocaleTimeString()
                            : "—"}
                        </td>
                        <td>
                          <span className={`status ${s.status}`}>{s.status}</span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function Locations() {
  const [locations, setLocations] = useState([]);
  const [form, setForm] = useState({
    name: "",
    latitude: "",
    longitude: "",
    radius: "50",
    makeActive: true,
    exclusive: true
  });
  const [editingId, setEditingId] = useState(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    try {
      const r = await api.get("/admin/locations");
      setLocations(r.data.locations);
    } catch (e) {
      setErr(e.response?.data?.error || "Failed to load campus locations");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const fillCurrentGps = async () => {
    setErr("");
    setMsg("");
    setGpsBusy(true);
    try {
      const coords = await requestBrowserLocation();
      setForm((prev) => ({
        ...prev,
        latitude: coords.latitude.toFixed(6),
        longitude: coords.longitude.toFixed(6)
      }));
      setGpsAccuracy(Math.round(coords.accuracy));
      setMsg(`Current GPS captured (±${Math.round(coords.accuracy)} m accuracy).`);
    } catch (e) {
      setErr(e.message || "Could not fetch GPS location");
    } finally {
      setGpsBusy(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setGpsAccuracy(null);
    setForm({
      name: "",
      latitude: "",
      longitude: "",
      radius: "50",
      makeActive: true,
      exclusive: true
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/admin/locations/${editingId}`, {
          name: form.name,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          radius: Number(form.radius)
        });
        setMsg("Campus location updated.");
      } else {
        await api.post("/admin/locations", {
          name: form.name,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          radius: Number(form.radius),
          makeActive: form.makeActive,
          exclusive: form.exclusive
        });
        setMsg(
          form.makeActive
            ? "Campus location added and set as active."
            : "Campus location added."
        );
      }
      resetForm();
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Could not save location");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (loc) => {
    setMsg("");
    setErr("");
    setGpsAccuracy(null);
    setEditingId(loc.id);
    setForm({
      name: loc.name,
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
      radius: String(loc.radius_m),
      makeActive: Boolean(loc.is_active),
      exclusive: true
    });
  };

  const activate = async (loc, exclusive) => {
    setMsg("");
    setErr("");
    setActionId(loc.id);
    try {
      const r = await api.post(`/admin/locations/${loc.id}/activate`, { exclusive });
      setMsg(r.data.message);
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Could not activate location");
    } finally {
      setActionId(null);
    }
  };

  const deactivate = async (loc) => {
    setMsg("");
    setErr("");
    setActionId(loc.id);
    try {
      const r = await api.post(`/admin/locations/${loc.id}/deactivate`);
      setMsg(r.data.message);
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Could not deactivate location");
    } finally {
      setActionId(null);
    }
  };

  const moveHere = async (loc) => {
    setMsg("");
    setErr("");
    setActionId(loc.id);
    try {
      const coords = await requestBrowserLocation();
      await api.put(`/admin/locations/${loc.id}`, {
        name: loc.name,
        latitude: coords.latitude,
        longitude: coords.longitude,
        radius: loc.radius_m
      });
      setMsg(
        `Updated "${loc.name}" to your current GPS location (±${Math.round(coords.accuracy)} m).`
      );
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || e.message || "Could not update coordinates");
    } finally {
      setActionId(null);
    }
  };

  const remove = async (loc) => {
    if (!window.confirm(`Delete campus location "${loc.name}"?`)) return;
    setMsg("");
    setErr("");
    setActionId(loc.id);
    try {
      await api.delete(`/admin/locations/${loc.id}`);
      if (editingId === loc.id) resetForm();
      setMsg(`Deleted "${loc.name}".`);
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Could not delete location");
    } finally {
      setActionId(null);
    }
  };

  const activeCount = locations.filter((l) => l.is_active).length;

  return (
    <>
      <div className="toolbar">
        <div>
          <h3>Campus locations</h3>
          <p className="muted">
            Add multiple campus labs or halls, capture your current GPS, and switch active attendance zones anytime.
          </p>
        </div>
        <span className="pill">{activeCount} active</span>
      </div>

      <div className="card">
        <div className="card-head" style={{ marginBottom: "12px" }}>
          <h3>{editingId ? "Edit campus location" : "Add campus location"}</h3>
          <button
            type="button"
            className="btn-secondary"
            onClick={fillCurrentGps}
            disabled={gpsBusy}
          >
            <Crosshair size={15} className={gpsBusy ? "spin" : ""} />
            {gpsBusy ? "Getting GPS…" : "Use my current location"}
          </button>
        </div>

        <form className="student-form" onSubmit={submit}>
          <label>
            Location name
            <input
              required
              placeholder="e.g. CS Lab 2, Seminar Hall"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Allowed radius (meters)
            <input
              required
              type="number"
              min="1"
              max="50000"
              step="1"
              value={form.radius}
              onChange={(e) => setForm({ ...form, radius: e.target.value })}
            />
          </label>
          <label>
            Latitude
            <input
              required
              type="number"
              step="any"
              placeholder="e.g. 12.971599"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            />
          </label>
          <label>
            Longitude
            <input
              required
              type="number"
              step="any"
              placeholder="e.g. 77.594563"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            />
          </label>

          {!editingId && (
            <div className="form-checks">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.makeActive}
                  onChange={(e) => setForm({ ...form, makeActive: e.target.checked })}
                />
                <span>Activate immediately</span>
              </label>
              {form.makeActive && (
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={!form.exclusive}
                    onChange={(e) => setForm({ ...form, exclusive: !e.target.checked })}
                  />
                  <span>Keep other locations active too</span>
                </label>
              )}
            </div>
          )}

          <div className="form-actions">
            <button className="primary" type="submit" disabled={saving}>
              {editingId ? <Edit2 size={15} /> : <Plus size={16} />}
              {saving ? "Saving…" : editingId ? "Save changes" : "Add location"}
            </button>
            {editingId && (
              <button type="button" className="btn-secondary" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>

        {gpsAccuracy !== null && (
          <p className="hint">Captured GPS accuracy: ±{gpsAccuracy} meters.</p>
        )}
        {msg && <p className="success">{msg}</p>}
        {err && <p className="error">{err}</p>}
      </div>

      <div className="card">
        <div className="card-head" style={{ marginBottom: "14px" }}>
          <div>
            <h3>Saved campus locations ({locations.length})</h3>
            <p className="muted">
              Students can mark attendance inside any location marked <b>Active</b>.
            </p>
          </div>
        </div>

        {locations.length === 0 ? (
          <p className="empty">No campus locations saved yet. Click "Use my current location" above to add one.</p>
        ) : (
          <div className="location-cards">
            {locations.map((loc) => (
              <div key={loc.id} className={`location-card ${loc.is_active ? "is-active" : ""}`}>
                <div className="location-card-top">
                  <div>
                    <div className="location-title">
                      <b>{loc.name}</b>
                      <span className={`status ${loc.is_active ? "present" : "inactive"}`}>
                        {loc.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="muted" style={{ marginTop: "4px" }}>
                      {Number(loc.latitude).toFixed(6)}, {Number(loc.longitude).toFixed(6)} · Radius:{" "}
                      <b>{Math.round(loc.radius_m)} m</b>{" "}
                      <a
                        href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="map-link"
                      >
                        View map
                      </a>
                    </div>
                  </div>
                </div>

                <div className="location-actions">
                  {!loc.is_active ? (
                    <>
                      <button
                        type="button"
                        className="primary"
                        disabled={actionId === loc.id}
                        onClick={() => activate(loc, true)}
                      >
                        Switch to this
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={actionId === loc.id}
                        onClick={() => activate(loc, false)}
                      >
                        Also activate
                      </button>
                    </>
                  ) : (
                    <>
                      {activeCount > 1 && (
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={actionId === loc.id}
                          onClick={() => activate(loc, true)}
                        >
                          Use only this
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={actionId === loc.id}
                        onClick={() => deactivate(loc)}
                      >
                        Deactivate
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={actionId === loc.id}
                    onClick={() => moveHere(loc)}
                    title="Update coordinates to your current GPS location"
                  >
                    <Crosshair size={14} /> Update to my GPS
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={actionId === loc.id}
                    onClick={() => startEdit(loc)}
                  >
                    <Edit2 size={14} /> Edit
                  </button>

                  <button
                    type="button"
                    className="btn-danger"
                    disabled={actionId === loc.id}
                    onClick={() => remove(loc)}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Students() {
  const [students, setStudents] = useState([]);
  const [date, setDate] = useState(localDateKey());
  const [filter, setFilter] = useState("all");
  const [removingId, setRemovingId] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = () =>
    api
      .get("/admin/students", { params: { date } })
      .then((r) => setStudents(r.data.students))
      .catch((e) => setErr(e.response?.data?.error || "Failed to load"));

  useEffect(() => {
    load();
  }, [date]);

  const removeStudent = async (s) => {
    if (!window.confirm(`Remove student "${s.name}" (${s.email}) and their attendance records?`)) {
      return;
    }
    setMsg("");
    setErr("");
    setRemovingId(s.id);
    try {
      const r = await api.delete(`/admin/students/${s.id}`);
      setMsg(r.data.message);
      await load();
    } catch (e) {
      setErr(e.response?.data?.error || "Could not remove student");
    } finally {
      setRemovingId(null);
    }
  };

  const presentCount = students.filter((s) => s.status === "present").length;
  const absentCount = students.length - presentCount;
  const filtered = students.filter((s) => filter === "all" || s.status === filter);

  return (
    <div className="card">
      <div className="card-head" style={{ marginBottom: "14px", flexWrap: "wrap" }}>
        <div>
          <h3>Students ({filtered.length})</h3>
          <p className="muted">
            {date} · Present: <b className="green-text">{presentCount}</b> · Absent:{" "}
            <b className="red-text">{absentCount}</b>
          </p>
        </div>
        <div className="active-loc-controls">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="filter-tabs">
            <button
              type="button"
              className={filter === "all" ? "primary" : "btn-secondary"}
              onClick={() => setFilter("all")}
            >
              All ({students.length})
            </button>
            <button
              type="button"
              className={filter === "present" ? "primary" : "btn-secondary"}
              onClick={() => setFilter("present")}
            >
              Present ({presentCount})
            </button>
            <button
              type="button"
              className={filter === "absent" ? "primary" : "btn-secondary"}
              onClick={() => setFilter("absent")}
            >
              Absent ({absentCount})
            </button>
          </div>
        </div>
      </div>

      {msg && <p className="success">{msg}</p>}
      {err && <p className="error">{err}</p>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>ID</th>
              <th>Department</th>
              <th>Email</th>
              <th>Location</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="7" className="empty">
                  No {filter === "all" ? "" : filter} students for {date}.
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td>{s.student_id || "—"}</td>
                  <td>{s.department || "—"}</td>
                  <td>
                    {s.email}
                    {!VELTECH_STUDENT_EMAIL_RE.test(s.email) && (
                      <span className="status absent" style={{ marginLeft: "6px" }}>
                        Non-VTU
                      </span>
                    )}
                  </td>
                  <td>{s.location_name || "—"}</td>
                  <td>
                    <span className={`status ${s.status}`}>{s.status}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={removingId === s.id}
                      onClick={() => removeStudent(s)}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const nav = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api
        .get("/me")
        .then((r) => setUser(r.data.user))
        .catch(() => localStorage.removeItem("token"))
        .finally(() => setChecking(false));
    } else {
      setChecking(false);
    }
  }, []);

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    nav("/");
  };

  if (checking) return <div className="loading">Loading…</div>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <Shell user={user} onLogout={logout}>
      <Routes>
        <Route path="/" element={user.role === "admin" ? <AdminHome /> : <StudentHome user={user} />} />
        <Route
          path="/locations"
          element={user.role === "admin" ? <Locations /> : <Navigate to="/" />}
        />
        <Route
          path="/students"
          element={user.role === "admin" ? <Students /> : <Navigate to="/" />}
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Shell>
  );
}
