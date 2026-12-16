# Location-Aware Attendance Management System

A local full-stack starter application:
- React + Vite frontend
- Node.js + Express backend
- SQLite database (`better-sqlite3`)
- JWT authentication and bcrypt password hashing
- Server-side GPS distance validation
- Admin present/absent summary and email reminders (SMTP)

## Requirements
- Node.js 20+ (Node 24 is supported by current dependencies)
- npm
- VS Code
- A browser with location permission (use `http://localhost`; GPS may be inaccurate indoors)

## 1. Install dependencies

Open this folder in VS Code. Open **two terminals**.

Terminal 1:
```bash
cd server
npm install
copy .env.example .env
```
On PowerShell, `copy` works. Edit `server/.env` before using real credentials.

Terminal 2:
```bash
cd client
npm install
```

## 2. Configure the lab location

Open `server/.env` and set:
- `LAB_LATITUDE` and `LAB_LONGITUDE`: exact coordinates of your lab
- `LAB_RADIUS_METERS`: allowed radius, e.g. 50
- `JWT_SECRET`: replace with a long random secret

You can get coordinates from Google Maps by right-clicking the lab location and copying the coordinates. Do not use the example coordinates as your real lab.

For email reminders, configure SMTP:
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM`

For Gmail, use an App Password (with 2-Step Verification enabled), not your normal Gmail password. Keep credentials only in `.env`.

## 3. Start the app

Terminal 1:
```bash
cd server
npm run dev
```

Terminal 2:
```bash
cd client
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

## 4. Demo accounts

The server seeds these local demo accounts on first start:
- Admin: `admin@example.com` / `Admin@123`
- Student: `student@example.com` / `Student@123`

Change these credentials before deploying or using real student data. The demo student has ID `STU001`.

## 5. How attendance works

1. Sign in as the student.
2. Click **Mark attendance** and allow location access.
3. The browser sends coordinates to the API.
4. The server calculates distance to the configured lab coordinates.
5. Attendance is accepted only within the configured radius and active session window.
6. The admin dashboard shows present and absent students for today's session.
7. Admin can send reminder emails to absent students if SMTP is configured.

Important:
- Browser GPS is not proof against sophisticated GPS spoofing. The app rejects missing/invalid coordinates and performs distance checks on the server, but browser geolocation alone cannot guarantee physical presence. For stronger verification, add a rotating in-lab QR code or managed-device attestation.
- Use HTTPS when deployed. Browser geolocation works on localhost without HTTPS.
- The sample app creates a daily session automatically. For production, add institution-specific session scheduling, student imports, backups, monitoring, and formal security review.
- Admin/student demo accounts are for local testing only.

## Troubleshooting

- `npm` not recognized: install Node.js LTS, restart VS Code, run `node -v` and `npm -v`.
- Location permission denied: allow location for `localhost` in browser site settings.
- Location inaccurate indoors: move near a window or use the in-lab QR enhancement.
- Email not configured: attendance still works; reminder endpoint reports that SMTP is not configured.
- Port in use: change `PORT` in `server/.env` or stop the other process.

## 6. Deploy to Render or Railway (HTTPS)

Browser GPS geolocation requires **HTTPS** on public URLs. The repository is configured to build and serve both the React frontend and Express API from a single Node.js web service:

- Root build command: `npm run build`
- Root start command: `npm start`
- Health check path: `/api/health`
- `render.yaml` is included for Render Blueprint deploys.

### Render / Railway steps
1. Create a new **Web Service** (Render) or **New Project → Deploy from GitHub repo** (Railway) pointing to your GitHub repository.
2. Set **Build Command** to `npm run build` and **Start Command** to `npm start` (Render Blueprint reads `render.yaml` automatically).
3. Configure environment variables (`JWT_SECRET`, `LAB_NAME`, `LAB_LATITUDE`, `LAB_LONGITUDE`, `LAB_RADIUS_METERS`, `SESSION_START`, `SESSION_END`, and optional `SMTP_*`).
4. **Database persistence:** Set `DB_PATH=/var/data/attendance.sqlite` and attach a persistent disk/volume at `/var/data` (required if you want SQLite records preserved across restarts/redeploys).
