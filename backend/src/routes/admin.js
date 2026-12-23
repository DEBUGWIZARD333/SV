const express = require('express');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

const User = require('../models/User');
const AttendanceDay = require('../models/AttendanceDay');
const WorkInterval = require('../models/WorkInterval');
const AuditLog = require('../models/AuditLog');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getWorkDateIST, formatTimeIST, formatDuration } = require('../utils/time');
const { calculateDayDurations } = require('../utils/calculations');

const router = express.Router();

// Strictly SUPER_ADMIN only
router.use(requireAuth, requireRole('SUPER_ADMIN'));

// ---------- DASHBOARD ----------
router.get('/dashboard', async (req, res) => {
  try {
    const today = req.query.date || getWorkDateIST();

    // Auto-flag past open days as incomplete for accurate reporting
    await AttendanceDay.updateMany(
      {
        workDate: { $lt: getWorkDateIST() },
        clockOutAt: null,
        status: { $in: ['IN_PROGRESS', 'ON_PERSONAL_WORK', 'ON_SHOP_WORK'] },
      },
      { $set: { status: 'INCOMPLETE' } }
    );

    const employees = await User.find({ role: 'EMPLOYEE', isActive: true });
    const records = await AttendanceDay.find({ workDate: today });
    const incompleteCount = await AttendanceDay.countDocuments({ status: 'INCOMPLETE' });
    const flaggedTodayCount = records.filter((r) => r.outOfHoursFlag).length;

    const byStatus = {
      IN_PROGRESS: 0,
      ON_PERSONAL_WORK: 0,
      ON_SHOP_WORK: 0,
      COMPLETED: 0,
      INCOMPLETE: 0,
    };
    for (const r of records) {
      if (byStatus[r.status] !== undefined) byStatus[r.status] += 1;
    }

    const totalEmployees = employees.length;
    const presentToday = records.length;
    const notClockedIn = Math.max(0, totalEmployees - presentToday);

    return res.json({
      date: today,
      stats: {
        totalEmployees,
        presentToday,
        notClockedIn,
        currentlyWorking: byStatus.IN_PROGRESS,
        onPersonalWork: byStatus.ON_PERSONAL_WORK,
        onShopWork: byStatus.ON_SHOP_WORK,
        clockedOut: byStatus.COMPLETED,
        incompleteTotal: incompleteCount,
        flaggedToday: flaggedTodayCount,
      },
    });
  } catch (err) {
    console.error('GET /admin/dashboard error:', err);
    return res.status(500).json({ error: 'Failed to load dashboard stats.' });
  }
});

// ---------- EMPLOYEES ----------
router.get('/employees', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const filter = { role: 'EMPLOYEE' };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { employeeCode: { $regex: search, $options: 'i' } },
      ];
    }
    const employees = await User.find(filter).sort({ createdAt: -1 });
    return res.json({ employees: employees.map((e) => e.toSafeJSON()) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load employees.' });
  }
});

router.post('/employees', async (req, res) => {
  try {
    const employeeCode = String(req.body.employeeCode || '').trim().toUpperCase();
    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!employeeCode || !name || password.length < 6) {
      return res.status(400).json({
        error: 'Employee ID, name, and a password of at least 6 characters are required.',
      });
    }

    const exists = await User.findOne({ employeeCode });
    if (exists) {
      return res.status(409).json({ error: 'An account with this Employee ID already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const employee = await User.create({
      employeeCode,
      name,
      phone,
      email,
      passwordHash,
      role: 'EMPLOYEE',
      isActive: true,
    });

    await AuditLog.create({
      adminId: req.user._id,
      targetEmployeeId: employee._id,
      action: 'CREATE_EMPLOYEE',
      beforeValue: null,
      afterValue: employee.toSafeJSON(),
      reason: 'New employee account created',
    });

    return res.status(201).json({ employee: employee.toSafeJSON() });
  } catch (err) {
    console.error('POST /admin/employees error:', err);
    return res.status(500).json({ error: 'Failed to create employee.' });
  }
});

router.patch('/employees/:id', async (req, res) => {
  try {
    const employee = await User.findOne({ _id: req.params.id, role: 'EMPLOYEE' });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });

    const before = employee.toSafeJSON();
    if (req.body.name !== undefined) employee.name = String(req.body.name).trim();
    if (req.body.phone !== undefined) employee.phone = String(req.body.phone).trim();
    if (req.body.email !== undefined) employee.email = String(req.body.email).trim().toLowerCase();
    if (typeof req.body.isActive === 'boolean') employee.isActive = req.body.isActive;
    await employee.save();

    await AuditLog.create({
      adminId: req.user._id,
      targetEmployeeId: employee._id,
      action: 'UPDATE_EMPLOYEE',
      beforeValue: before,
      afterValue: employee.toSafeJSON(),
      reason: String(req.body.reason || 'Employee details updated').trim(),
    });

    return res.json({ employee: employee.toSafeJSON() });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update employee.' });
  }
});

router.post('/employees/:id/reset-password', async (req, res) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const employee = await User.findOne({ _id: req.params.id, role: 'EMPLOYEE' });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });

    employee.passwordHash = await bcrypt.hash(password, 10);
    await employee.save();

    await AuditLog.create({
      adminId: req.user._id,
      targetEmployeeId: employee._id,
      action: 'RESET_PASSWORD',
      beforeValue: null,
      afterValue: { employeeCode: employee.employeeCode },
      reason: String(req.body.reason || 'Password reset by Super Admin').trim(),
    });

    return res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});

// ---------- ATTENDANCE ----------
async function buildAttendanceQuery(query) {
  const filter = {};
  if (query.date) {
    filter.workDate = query.date;
  } else if (query.month && /^\d{4}-\d{2}$/.test(query.month)) {
    filter.workDate = { $regex: `^${query.month}-` };
  } else if (query.startDate || query.endDate) {
    filter.workDate = {};
    if (query.startDate) filter.workDate.$gte = query.startDate;
    if (query.endDate) filter.workDate.$lte = query.endDate;
  }
  if (query.status) filter.status = query.status;
  if (query.outOfHours === 'true') filter.outOfHoursFlag = true;
  if (query.employeeId) filter.employeeId = query.employeeId;

  if (query.search) {
    const matched = await User.find({
      role: 'EMPLOYEE',
      $or: [
        { name: { $regex: String(query.search), $options: 'i' } },
        { employeeCode: { $regex: String(query.search), $options: 'i' } },
      ],
    }).select('_id');
    filter.employeeId = { $in: matched.map((m) => m._id) };
  }
  return filter;
}

router.get('/attendance', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 25)));
    const filter = await buildAttendanceQuery(req.query);

    const [total, records] = await Promise.all([
      AttendanceDay.countDocuments(filter),
      AttendanceDay.find(filter)
        .populate('employeeId', 'employeeCode name isActive')
        .sort({ workDate: -1, clockInAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const intervals = records.length
      ? await WorkInterval.find({ attendanceDayId: { $in: records.map((record) => record._id) } })
          .select('attendanceDayId type reason startAt')
          .sort({ startAt: 1 })
      : [];
    const reasonsByAttendance = new Map();
    for (const interval of intervals) {
      const attendanceId = String(interval.attendanceDayId);
      const reasons = reasonsByAttendance.get(attendanceId) || [];
      reasons.push({
        id: interval._id,
        type: interval.type,
        reason: interval.reason,
        startAt: interval.startAt,
      });
      reasonsByAttendance.set(attendanceId, reasons);
    }

    return res.json({
      page,
      limit,
      total,
      records: records.map((r) => ({
        id: r._id,
        employee: r.employeeId
          ? { id: r.employeeId._id, employeeCode: r.employeeId.employeeCode, name: r.employeeId.name }
          : null,
        workDate: r.workDate,
        clockInAt: r.clockInAt,
        clockOutAt: r.clockOutAt,
        status: r.status,
        grossDurationSeconds: r.grossDurationSeconds,
        personalWorkDurationSeconds: r.personalWorkDurationSeconds,
        shopWorkDurationSeconds: r.shopWorkDurationSeconds,
        netDurationSeconds: r.netDurationSeconds,
        outOfHoursFlag: r.outOfHoursFlag,
        outOfHoursReasons: r.outOfHoursReasons,
        workReasons: reasonsByAttendance.get(String(r._id)) || [],
      })),
    });
  } catch (err) {
    console.error('GET /admin/attendance error:', err);
    return res.status(500).json({ error: 'Failed to load attendance records.' });
  }
});

router.get('/attendance/:id/timeline', async (req, res) => {
  try {
    const day = await AttendanceDay.findById(req.params.id).populate('employeeId', 'employeeCode name');
    if (!day) return res.status(404).json({ error: 'Attendance record not found.' });

    const [intervals, auditLogs] = await Promise.all([
      WorkInterval.find({ attendanceDayId: day._id }).sort({ startAt: 1 }),
      AuditLog.find({ attendanceDayId: day._id }).populate('adminId', 'employeeCode name').sort({ createdAt: -1 }),
    ]);

    return res.json({
      attendance: day,
      intervals,
      auditLogs,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load timeline.' });
  }
});

router.patch('/attendance/:id', async (req, res) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'A mandatory correction reason is required.' });
    }

    const day = await AttendanceDay.findById(req.params.id);
    if (!day) return res.status(404).json({ error: 'Attendance record not found.' });

    const beforeValue = {
      clockInAt: day.clockInAt,
      clockOutAt: day.clockOutAt,
      status: day.status,
      grossDurationSeconds: day.grossDurationSeconds,
      personalWorkDurationSeconds: day.personalWorkDurationSeconds,
      shopWorkDurationSeconds: day.shopWorkDurationSeconds,
      netDurationSeconds: day.netDurationSeconds,
    };

    if (req.body.clockInAt) {
      day.clockInAt = new Date(req.body.clockInAt);
    }
    if (req.body.clockOutAt !== undefined) {
      day.clockOutAt = req.body.clockOutAt ? new Date(req.body.clockOutAt) : null;
    }

    if (day.clockOutAt && day.clockOutAt < day.clockInAt) {
      return res.status(400).json({ error: 'Clock-out time cannot be earlier than clock-in time.' });
    }

    const intervals = await WorkInterval.find({ attendanceDayId: day._id }).sort({ startAt: 1 });
    const calc = calculateDayDurations(day, intervals);
    day.grossDurationSeconds = calc.grossDurationSeconds;
    day.personalWorkDurationSeconds = calc.personalWorkDurationSeconds;
    day.shopWorkDurationSeconds = calc.shopWorkDurationSeconds;
    day.netDurationSeconds = calc.netDurationSeconds;
    day.status = calc.status;
    day.outOfHoursFlag = calc.outOfHoursFlag;
    day.outOfHoursReasons = calc.outOfHoursReasons;
    await day.save();

    const afterValue = {
      clockInAt: day.clockInAt,
      clockOutAt: day.clockOutAt,
      status: day.status,
      grossDurationSeconds: day.grossDurationSeconds,
      personalWorkDurationSeconds: day.personalWorkDurationSeconds,
      shopWorkDurationSeconds: day.shopWorkDurationSeconds,
      netDurationSeconds: day.netDurationSeconds,
    };

    await AuditLog.create({
      adminId: req.user._id,
      targetEmployeeId: day.employeeId,
      attendanceDayId: day._id,
      action: 'CORRECT_ATTENDANCE',
      beforeValue,
      afterValue,
      reason,
    });

    return res.json({ message: 'Attendance corrected and audit logged.', attendance: day });
  } catch (err) {
    console.error('PATCH /admin/attendance/:id error:', err);
    return res.status(500).json({ error: 'Failed to correct attendance.' });
  }
});

// ---------- REPORTS & EXPORTS ----------
router.get('/reports/summary', async (req, res) => {
  try {
    const filter = await buildAttendanceQuery(req.query);
    const records = await AttendanceDay.find(filter).populate('employeeId', 'employeeCode name');

    const map = new Map();
    for (const r of records) {
      if (!r.employeeId) continue;
      const key = r.employeeId._id.toString();
      if (!map.has(key)) {
        map.set(key, {
          employeeId: key,
          employeeCode: r.employeeId.employeeCode,
          name: r.employeeId.name,
          daysPresent: 0,
          completedDays: 0,
          incompleteDays: 0,
          flaggedDays: 0,
          totalGrossSeconds: 0,
          totalPersonalWorkSeconds: 0,
          totalShopWorkSeconds: 0,
          totalNetSeconds: 0,
        });
      }
      const entry = map.get(key);
      entry.daysPresent += 1;
      if (r.status === 'COMPLETED') entry.completedDays += 1;
      if (r.status === 'INCOMPLETE') entry.incompleteDays += 1;
      if (r.outOfHoursFlag) entry.flaggedDays += 1;
      entry.totalGrossSeconds += r.grossDurationSeconds || 0;
      entry.totalPersonalWorkSeconds += r.personalWorkDurationSeconds || 0;
      entry.totalShopWorkSeconds += r.shopWorkDurationSeconds || 0;
      entry.totalNetSeconds += r.netDurationSeconds || 0;
    }

    return res.json({ summary: Array.from(map.values()) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate report summary.' });
  }
});

router.get('/reports/export/xlsx', async (req, res) => {
  try {
    const filter = await buildAttendanceQuery(req.query);
    const records = await AttendanceDay.find(filter)
      .populate('employeeId', 'employeeCode name')
      .sort({ workDate: -1, clockInAt: -1 });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sports Valley Attendance';
    const sheet = wb.addWorksheet('Attendance');

    sheet.columns = [
      { header: 'Employee ID', key: 'employeeCode', width: 14 },
      { header: 'Employee Name', key: 'name', width: 22 },
      { header: 'Date', key: 'workDate', width: 14 },
      { header: 'Clock In (IST)', key: 'clockIn', width: 16 },
      { header: 'Clock Out (IST)', key: 'clockOut', width: 16 },
      { header: 'Gross (hrs)', key: 'grossHrs', width: 14 },
      { header: 'Shop Work (mins)', key: 'shopMins', width: 16 },
      { header: 'Personal Work (mins)', key: 'personalMins', width: 18 },
      { header: 'Net Working (hrs)', key: 'netHrs', width: 16 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Out of Hours Flag', key: 'flag', width: 18 },
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF111111' },
    };

    for (const r of records) {
      sheet.addRow({
        employeeCode: r.employeeId?.employeeCode || '',
        name: r.employeeId?.name || '',
        workDate: r.workDate,
        clockIn: formatTimeIST(r.clockInAt),
        clockOut: formatTimeIST(r.clockOutAt),
        grossHrs: Number(((r.grossDurationSeconds || 0) / 3600).toFixed(2)),
        shopMins: Math.round((r.shopWorkDurationSeconds || 0) / 60),
        personalMins: Math.round((r.personalWorkDurationSeconds || 0) / 60),
        netHrs: Number(((r.netDurationSeconds || 0) / 3600).toFixed(2)),
        status: r.status,
        flag: r.outOfHoursFlag ? 'YES' : 'NO',
      });
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="sports-valley-attendance-${getWorkDateIST()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('XLSX export error:', err);
    return res.status(500).json({ error: 'Failed to export Excel file.' });
  }
});

router.get('/reports/export/pdf', async (req, res) => {
  try {
    const filter = await buildAttendanceQuery(req.query);
    const records = await AttendanceDay.find(filter)
      .populate('employeeId', 'employeeCode name')
      .sort({ workDate: -1, clockInAt: -1 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="sports-valley-attendance-${getWorkDateIST()}.pdf"`);

    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    doc.pipe(res);

    const logoPath = path.resolve(__dirname, '../../../assets/logo/sports_valley_logo.jpg');
    if (fs.existsSync(logoPath)) {
      doc.rect(36, 32, 120, 48).fill('#000000');
      doc.image(logoPath, 40, 34, { width: 112, height: 44, fit: [112, 44], align: 'center', valign: 'center' });
      doc.fillColor('#111111').fontSize(18).font('Helvetica-Bold').text('SPORTS VALLEY — Attendance Report', 170, 38);
      doc.fontSize(10).font('Helvetica').fillColor('#555555').text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST  |  Records: ${records.length}`, 170, 62);
    } else {
      doc.fontSize(18).font('Helvetica-Bold').text('SPORTS VALLEY — Attendance Report', 36, 36);
      doc.fontSize(10).font('Helvetica').text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);
    }

    doc.moveDown(3);
    const startY = 100;
    const cols = [
      { label: 'ID', x: 36, w: 62 },
      { label: 'Name', x: 98, w: 120 },
      { label: 'Date', x: 218, w: 72 },
      { label: 'In', x: 290, w: 62 },
      { label: 'Out', x: 352, w: 62 },
      { label: 'Gross', x: 414, w: 62 },
      { label: 'Shop', x: 476, w: 62 },
      { label: 'Personal', x: 538, w: 66 },
      { label: 'Net', x: 604, w: 62 },
      { label: 'Status', x: 666, w: 96 },
      { label: 'Flag', x: 762, w: 46 },
    ];

    doc.rect(36, startY - 4, 770, 20).fill('#111111');
    doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
    for (const c of cols) doc.text(c.label, c.x + 2, startY + 2, { width: c.w });

    let y = startY + 22;
    doc.font('Helvetica').fontSize(8.5).fillColor('#111111');
    for (const r of records) {
      if (y > 540) {
        doc.addPage({ margin: 36, size: 'A4', layout: 'landscape' });
        y = 40;
      }
      doc.text(r.employeeId?.employeeCode || '', cols[0].x + 2, y, { width: cols[0].w });
      doc.text(r.employeeId?.name || '', cols[1].x + 2, y, { width: cols[1].w });
      doc.text(r.workDate, cols[2].x + 2, y, { width: cols[2].w });
      doc.text(formatTimeIST(r.clockInAt), cols[3].x + 2, y, { width: cols[3].w });
      doc.text(formatTimeIST(r.clockOutAt), cols[4].x + 2, y, { width: cols[4].w });
      doc.text(formatDuration(r.grossDurationSeconds), cols[5].x + 2, y, { width: cols[5].w });
      doc.text(formatDuration(r.shopWorkDurationSeconds), cols[6].x + 2, y, { width: cols[6].w });
      doc.text(formatDuration(r.personalWorkDurationSeconds), cols[7].x + 2, y, { width: cols[7].w });
      doc.text(formatDuration(r.netDurationSeconds), cols[8].x + 2, y, { width: cols[8].w });
      doc.text(r.status, cols[9].x + 2, y, { width: cols[9].w });
      doc.text(r.outOfHoursFlag ? 'OUT' : '—', cols[10].x + 2, y, { width: cols[10].w });
      y += 18;
    }

    doc.end();
  } catch (err) {
    console.error('PDF export error:', err);
    return res.status(500).json({ error: 'Failed to export PDF file.' });
  }
});

// ---------- AUDIT LOGS ----------
router.get('/audit-logs', async (req, res) => {
  try {
    const logs = await AuditLog.find()
      .populate('adminId', 'employeeCode name')
      .populate('targetEmployeeId', 'employeeCode name')
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

module.exports = router;
