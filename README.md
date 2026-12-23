# Sports Valley — Employee Attendance & Work-Time Management

Full-stack attendance system built for **Sports Valley** (`PLAY PERFORM WIN`) to replace WhatsApp attendance messages and manual Excel entry.

## Architecture
- **`backend/`** — Node.js + Express + MongoDB (Mongoose) REST API with JWT + server-side session revocation (`bcryptjs` password hashing, strict role checks, `Asia/Kolkata` timezone, ExcelJS & PDFKit exports).
- **`admin-web/`** — Responsive React + Vite website for Super Admin and staff, including a browser-based staff attendance portal.
- **`employee_app/`** — Optional Flutter Android & iOS client; it is not required for the website.
- **`assets/logo/sports_valley_logo.jpg`** — Official Sports Valley logo used across web, mobile, and PDF exports.

## Business Rules Implemented
1. Unique **Employee ID + Password** login (no self-signup, no GPS/geofencing).
2. **Shop Work vs. Personal Work** timers (multiple intervals per day; reason optional on both):
   - **Personal Work** IS deducted from Net Working Hours (`Net = Gross - Personal Work`).
   - **Shop Work** is tracked separately and is **NOT** deducted from Net Working Hours.
3. **One active timer at a time** — employees must end an open timer before starting another or clocking out.
4. **Shop Hours (7:00 AM – 11:00 PM IST, no night shifts)** — punches outside this window are allowed and **flagged** (`outOfHoursFlag: true`) for Super Admin review.
5. **Missed clock-outs** from previous days are automatically marked `INCOMPLETE` so staff can clock in fresh the next day while the Super Admin sees and corrects the missed day.
6. **Zero self-editing** — employees have no edit/delete endpoints on the server.
7. **Single Super Admin** manages employees, resets passwords, views/exports daily/weekly/monthly reports, and edits records with a **mandatory reason** and immutable `AuditLog`.

## Quick Start

### 1. Backend API
```powershell
cd backend
npm install
# Ensure MongoDB is running (local MongoDB 8.2 or set MONGODB_URI in backend/.env)
npm run seed
npm test
npm run dev
```
API runs at `http://localhost:5000` (health check: `GET /api/health`).

### 2. Super Admin Web Dashboard
```powershell
cd admin-web
npm install
npm run dev
```
Opens at `http://localhost:5173`.

### 3. Flutter Employee App (Android & iOS)
This optional native client is not needed to use the website on iPhone or other devices.
*(Note: Install Flutter SDK and add `flutter` to your `PATH`.)*
```powershell
cd employee_app
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api
```
*(For iOS Simulator use `http://127.0.0.1:5000/api`.)*

## Public Website Deployment

The repository includes a Render Blueprint in `render.yaml`. It builds the responsive website and serves it together with the API from one public URL. Employees can use **Staff Login** in Safari on iPhone; no app installation is needed. MongoDB Atlas provides shared persistent data for all devices.

1. Create a MongoDB Atlas cluster and a database user with access only to the application database. Add the hosting service to the Atlas network access list and copy the Atlas connection string for `sports_valley_attendance`.
2. Connect this GitHub repository to Render and create a Blueprint from `render.yaml`. The blueprint does not auto-deploy on future Git pushes.
3. When prompted, set `MONGODB_URI`, `SEED_ADMIN_CODE`, and `SEED_ADMIN_PASSWORD` in Render. Use a unique database password and an initial admin password of at least 16 characters. Render generates `JWT_SECRET`; do not put real secrets in the repository or chat.
4. After the first successful deployment, open the Render URL and sign in using the admin code and password entered in Render. Production seeding creates only this Super Admin; it does not add demo employees. The Render `SEED_ADMIN_PASSWORD` remains authoritative and is reapplied to this Super Admin when the service starts. Add real staff accounts from the admin dashboard.

The blueprint uses Render's free web-service plan to avoid starting a paid service. Free services may sleep when idle, so the first visit after inactivity can be delayed. Choose an always-on paid plan only if that delay is unacceptable; hosting charges are not authorized by this configuration.

## Local Dev Seed Accounts
These sample accounts and records are for local development only; production seeding does not create them.
- **Super Admin**: `ADMIN001` / `Admin@123`
- **Sample Staff**: `SV001`, `SV002`, `SV003` / `Staff@123`

## API Endpoints Overview
- `POST /api/auth/login` | `POST /api/auth/logout` | `GET /api/auth/me`
- **Employee (`EMPLOYEE` role only)**:
  - `GET /api/employee/today`
  - `POST /api/employee/clock-in`
  - `POST /api/employee/clock-out`
  - `POST /api/employee/intervals/start` (`{ type: "SHOP" | "PERSONAL", reason?: "" }`)
  - `POST /api/employee/intervals/end`
  - `GET /api/employee/history?month=YYYY-MM`
- **Super Admin (`SUPER_ADMIN` role only)**:
  - `GET /api/admin/dashboard`
  - `GET/POST /api/admin/employees` | `PATCH /api/admin/employees/:id` | `POST /api/admin/employees/:id/reset-password`
  - `GET /api/admin/attendance` | `GET /api/admin/attendance/:id/timeline` | `PATCH /api/admin/attendance/:id`
  - `GET /api/admin/reports/summary`
  - `GET /api/admin/reports/export/xlsx`
  - `GET /api/admin/reports/export/pdf`
  - `GET /api/admin/audit-logs`
