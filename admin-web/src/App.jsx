import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Clock,
  Users,
  FileSpreadsheet,
  ShieldCheck,
  LogOut,
  Download,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, downloadExport, getToken, setToken } from './api';

function fmtDuration(sec = 0) {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function fmtTime(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function toInputLocal(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('dashboard');

  useEffect(() => {
    const onUnauth = () => setUser(null);
    window.addEventListener('sv:unauthorized', onUnauth);
    return () => window.removeEventListener('sv:unauthorized', onUnauth);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    apiRequest('/auth/me')
      .then((res) => {
        if (res.user?.role === 'SUPER_ADMIN') setUser(res.user);
        else setToken('');
      })
      .catch(() => setToken(''))
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setToken('');
    setUser(null);
  };

  if (checking) return <div style={{ padding: 40 }}>Loading Sports Valley Admin...</div>;
  if (!user) return <LoginScreen onSuccess={(u) => setUser(u)} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <img src="/sports_valley_logo.jpg" alt="Sports Valley" className="sidebar-logo" />
        <button className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>
          <LayoutDashboard size={17} /> Dashboard
        </button>
        <button className={`nav-btn ${tab === 'attendance' ? 'active' : ''}`} onClick={() => setTab('attendance')}>
          <Clock size={17} /> Attendance
        </button>
        <button className={`nav-btn ${tab === 'employees' ? 'active' : ''}`} onClick={() => setTab('employees')}>
          <Users size={17} /> Employees
        </button>
        <button className={`nav-btn ${tab === 'reports' ? 'active' : ''}`} onClick={() => setTab('reports')}>
          <FileSpreadsheet size={17} /> Reports & Export
        </button>
        <button className={`nav-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>
          <ShieldCheck size={17} /> Audit Logs
        </button>
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 12, color: '#a1a1aa', padding: '0 8px' }}>{user.name}</div>
        <button className="nav-btn" onClick={handleLogout}>
          <LogOut size={17} /> Logout
        </button>
      </aside>

      <main className="main">
        {tab === 'dashboard' && <DashboardView />}
        {tab === 'attendance' && <AttendanceView />}
        {tab === 'employees' && <EmployeesView />}
        {tab === 'reports' && <ReportsView />}
        {tab === 'audit' && <AuditView />}
      </main>
    </div>
  );
}

function LoginScreen({ onSuccess }) {
  const [employeeCode, setEmployeeCode] = useState('ADMIN001');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ employeeCode, password }),
      });
      if (res.user.role !== 'SUPER_ADMIN') {
        throw new Error('This dashboard is for the Super Admin account only.');
      }
      setToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={submit}>
        <img src="/sports_valley_logo.jpg" alt="Sports Valley" className="login-logo" />
        <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>Super Admin Console</h2>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: '#a1a1aa' }}>
          Employee Attendance & Work-Time Management
        </p>
        {error && <div className="error-box">{error}</div>}
        <label style={{ fontSize: 12, color: '#d4d4d8' }}>Admin ID</label>
        <input value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} required />
        <label style={{ fontSize: 12, color: '#d4d4d8' }}>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="btn" style={{ width: '100%', justifyContent: 'center', background: '#fff', color: '#000' }} disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </div>
  );
}

function DashboardView() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    apiRequest('/admin/dashboard')
      .then((res) => setStats(res))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="topbar">
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Today&apos;s Overview</h1>
          <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            {stats?.date || ''} · Shop Hours: 7:00 AM – 11:00 PM IST
          </div>
        </div>
        <button className="btn secondary" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      {stats && (
        <div className="grid-cards">
          <StatCard label="Active Staff" value={stats.stats.totalEmployees} />
          <StatCard label="Present Today" value={stats.stats.presentToday} />
          <StatCard label="Not Clocked In" value={stats.stats.notClockedIn} />
          <StatCard label="Working Now" value={stats.stats.currentlyWorking} />
          <StatCard label="On Shop Work" value={stats.stats.onShopWork} />
          <StatCard label="On Personal Work" value={stats.stats.onPersonalWork} />
          <StatCard label="Clocked Out" value={stats.stats.clockedOut} />
          <StatCard label="Incomplete Days" value={stats.stats.incompleteTotal} />
          <StatCard label="Out-of-Hours Flags" value={stats.stats.flaggedToday} />
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

function AttendanceView() {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [outOfHours, setOutOfHours] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (date) params.set('date', date);
    if (status) params.set('status', status);
    if (outOfHours) params.set('outOfHours', 'true');
    apiRequest(`/admin/attendance?${params.toString()}`)
      .then((res) => setRecords(res.records || []))
      .catch((err) => setError(err.message));
  }, [search, date, status, outOfHours]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="topbar">
        <h1 style={{ margin: 0, fontSize: 22 }}>Attendance Records</h1>
        <button className="btn secondary" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <div className="filters">
          <input placeholder="Search ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_SHOP_WORK">On Shop Work</option>
            <option value="ON_PERSONAL_WORK">On Personal Work</option>
            <option value="COMPLETED">Completed</option>
            <option value="INCOMPLETE">Incomplete</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={outOfHours} onChange={(e) => setOutOfHours(e.target.checked)} />
            Out-of-hours only
          </label>
        </div>

        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Date</th>
              <th>Clock In</th>
              <th>Clock Out</th>
              <th>Gross</th>
              <th>Shop Work</th>
              <th>Personal</th>
              <th>Net</th>
              <th>Status</th>
              <th>Flag</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>No attendance records found.</td></tr>
            ) : records.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.employee?.employeeCode}</strong></td>
                <td>{r.employee?.name}</td>
                <td>{r.workDate}</td>
                <td>{fmtTime(r.clockInAt)}</td>
                <td>{fmtTime(r.clockOutAt)}</td>
                <td>{fmtDuration(r.grossDurationSeconds)}</td>
                <td>{fmtDuration(r.shopWorkDurationSeconds)}</td>
                <td>{fmtDuration(r.personalWorkDurationSeconds)}</td>
                <td><strong>{fmtDuration(r.netDurationSeconds)}</strong></td>
                <td><span className={`badge ${r.status}`}>{r.status}</span></td>
                <td>{r.outOfHoursFlag ? <span className="badge FLAG">OUT</span> : '—'}</td>
                <td>
                  <button className="btn secondary" onClick={() => setSelected(r)}>View / Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <CorrectionModal
          record={selected}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CorrectionModal({ record, onClose, onSaved }) {
  const [timeline, setTimeline] = useState(null);
  const [clockInAt, setClockInAt] = useState(toInputLocal(record.clockInAt));
  const [clockOutAt, setClockOutAt] = useState(toInputLocal(record.clockOutAt));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest(`/admin/attendance/${record.id}/timeline`).then(setTimeline).catch(() => {});
  }, [record.id]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiRequest(`/admin/attendance/${record.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          clockInAt: clockInAt ? new Date(clockInAt).toISOString() : undefined,
          clockOutAt: clockOutAt ? new Date(clockOutAt).toISOString() : null,
          reason,
        }),
      });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h3 style={{ marginTop: 0 }}>{record.employee?.name} ({record.employee?.employeeCode}) — {record.workDate}</h3>
        {error && <div className="error-box">{error}</div>}
        {timeline?.intervals?.length > 0 && (
          <div style={{ marginBottom: 12, fontSize: 13 }}>
            <strong>Intervals:</strong>
            <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
              {timeline.intervals.map((i) => (
                <li key={i._id}>
                  <strong>{i.type}</strong>: {fmtTime(i.startAt)} → {fmtTime(i.endAt)} ({fmtDuration(i.durationSeconds)})
                  {i.reason ? ` — "${i.reason}"` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        <form onSubmit={submit}>
          <label>Clock In Time</label>
          <input type="datetime-local" value={clockInAt} onChange={(e) => setClockInAt(e.target.value)} required />
          <label>Clock Out Time</label>
          <input type="datetime-local" value={clockOutAt} onChange={(e) => setClockOutAt(e.target.value)} />
          <label>Mandatory Correction Reason</label>
          <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this record is being corrected..." required />
          <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
            <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save Correction'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EmployeesView() {
  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [form, setForm] = useState({ employeeCode: '', name: '', phone: '', password: '' });
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiRequest(`/admin/employees?search=${encodeURIComponent(search)}`)
      .then((res) => setEmployees(res.employees || []))
      .catch((err) => setError(err.message));
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/admin/employees', { method: 'POST', body: JSON.stringify(form) });
      setForm({ employeeCode: '', name: '', phone: '', password: '' });
      setShowCreate(false);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest(`/admin/employees/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: newPassword, reason: 'Password reset by Super Admin' }),
      });
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleActive = async (emp) => {
    await apiRequest(`/admin/employees/${emp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !emp.isActive, reason: emp.isActive ? 'Deactivated by Admin' : 'Reactivated by Admin' }),
    });
    load();
  };

  return (
    <div>
      <div className="topbar">
        <h1 style={{ margin: 0, fontSize: 22 }}>Employee Management</h1>
        <button className="btn" onClick={() => setShowCreate(true)}>+ Add Employee</button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <div className="filters">
          <input placeholder="Search by ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <table>
          <thead>
            <tr>
              <th>Employee ID</th>
              <th>Name</th>
              <th>Phone</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => (
              <tr key={e.id}>
                <td><strong>{e.employeeCode}</strong></td>
                <td>{e.name}</td>
                <td>{e.phone || '—'}</td>
                <td><span className={`badge ${e.isActive ? 'COMPLETED' : 'INCOMPLETE'}`}>{e.isActive ? 'ACTIVE' : 'INACTIVE'}</span></td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button className="btn secondary" onClick={() => { setResetTarget(e); setNewPassword(''); }}>
                    Reset Password
                  </button>
                  <button className="btn secondary" onClick={() => toggleActive(e)}>
                    {e.isActive ? 'Deactivate' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={create}>
            <h3 style={{ marginTop: 0 }}>Create Employee Account</h3>
            <label>Employee ID (unique)</label>
            <input value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} placeholder="SV004" required />
            <label>Full Name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <label>Phone (optional)</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <label>Initial Password (min 6 chars)</label>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={6} required />
            <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
              <button type="button" className="btn secondary" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn">Create</button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={resetPassword}>
            <h3 style={{ marginTop: 0 }}>Reset Password — {resetTarget.name} ({resetTarget.employeeCode})</h3>
            <label>New Password (min 6 chars)</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={6} required />
            <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
              <button type="button" className="btn secondary" onClick={() => setResetTarget(null)}>Cancel</button>
              <button type="submit" className="btn">Reset Password</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ReportsView() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [summary, setSummary] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest(`/admin/reports/summary?month=${month}`)
      .then((res) => setSummary(res.summary || []))
      .catch((err) => setError(err.message));
  }, [month]);

  return (
    <div>
      <div className="topbar">
        <h1 style={{ margin: 0, fontSize: 22 }}>Reports & Export</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn" onClick={() => downloadExport(`/admin/reports/export/xlsx?month=${month}`, `sports-valley-${month}.xlsx`)}>
            <Download size={14} /> Excel
          </button>
          <button className="btn secondary" onClick={() => downloadExport(`/admin/reports/export/pdf?month=${month}`, `sports-valley-${month}.pdf`)}>
            <Download size={14} /> PDF
          </button>
        </div>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Days Present</th>
              <th>Completed</th>
              <th>Incomplete</th>
              <th>Flagged</th>
              <th>Total Gross</th>
              <th>Total Shop Work</th>
              <th>Total Personal</th>
              <th>Total Net</th>
            </tr>
          </thead>
          <tbody>
            {summary.length === 0 ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>No data for this month.</td></tr>
            ) : summary.map((s) => (
              <tr key={s.employeeId}>
                <td><strong>{s.employeeCode}</strong></td>
                <td>{s.name}</td>
                <td>{s.daysPresent}</td>
                <td>{s.completedDays}</td>
                <td>{s.incompleteDays}</td>
                <td>{s.flaggedDays}</td>
                <td>{fmtDuration(s.totalGrossSeconds)}</td>
                <td>{fmtDuration(s.totalShopWorkSeconds)}</td>
                <td>{fmtDuration(s.totalPersonalWorkSeconds)}</td>
                <td><strong>{fmtDuration(s.totalNetSeconds)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditView() {
  const [logs, setLogs] = useState([]);
  useEffect(() => {
    apiRequest('/admin/audit-logs').then((res) => setLogs(res.logs || [])).catch(() => {});
  }, []);

  return (
    <div>
      <div className="topbar">
        <h1 style={{ margin: 0, fontSize: 22 }}>Audit Logs</h1>
      </div>
      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>Time (IST)</th>
              <th>Action</th>
              <th>Target Staff</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>No audit entries yet.</td></tr>
            ) : logs.map((l) => (
              <tr key={l._id}>
                <td>{new Date(l.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                <td><strong>{l.action}</strong></td>
                <td>{l.targetEmployeeId ? `${l.targetEmployeeId.employeeCode} — ${l.targetEmployeeId.name}` : '—'}</td>
                <td>{l.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
