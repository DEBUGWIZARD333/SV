const express = require('express');
const AttendanceDay = require('../models/AttendanceDay');
const WorkInterval = require('../models/WorkInterval');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getWorkDateIST } = require('../utils/time');
const { calculateDayDurations } = require('../utils/calculations');

const router = express.Router();

// Strict employee-only protection; no edit/delete endpoints exist for employees.
router.use(requireAuth, requireRole('EMPLOYEE'));

/**
 * Mark any prior open attendance days as INCOMPLETE so the employee
 * can cleanly start a new workday today while admin sees the missed clock-out.
 */
async function markPastDaysIncomplete(employeeId, todayWorkDate) {
  await AttendanceDay.updateMany(
    {
      employeeId,
      workDate: { $lt: todayWorkDate },
      clockOutAt: null,
      status: { $in: ['IN_PROGRESS', 'ON_PERSONAL_WORK', 'ON_SHOP_WORK'] },
    },
    { $set: { status: 'INCOMPLETE' } }
  );
}

async function serializeDay(day) {
  if (!day) return null;
  const intervals = await WorkInterval.find({ attendanceDayId: day._id }).sort({ startAt: 1 });
  const activeInterval = intervals.find((i) => i.status === 'OPEN') || null;
  return {
    id: day._id,
    workDate: day.workDate,
    clockInAt: day.clockInAt,
    clockOutAt: day.clockOutAt,
    status: day.status,
    grossDurationSeconds: day.grossDurationSeconds,
    personalWorkDurationSeconds: day.personalWorkDurationSeconds,
    shopWorkDurationSeconds: day.shopWorkDurationSeconds,
    netDurationSeconds: day.netDurationSeconds,
    outOfHoursFlag: day.outOfHoursFlag,
    outOfHoursReasons: day.outOfHoursReasons,
    activeInterval: activeInterval
      ? {
          id: activeInterval._id,
          type: activeInterval.type,
          startAt: activeInterval.startAt,
          reason: activeInterval.reason,
          status: activeInterval.status,
        }
      : null,
    intervals: intervals.map((i) => ({
      id: i._id,
      type: i.type,
      startAt: i.startAt,
      endAt: i.endAt,
      reason: i.reason,
      durationSeconds: i.durationSeconds,
      status: i.status,
    })),
  };
}

router.get('/today', async (req, res) => {
  try {
    const today = getWorkDateIST();
    await markPastDaysIncomplete(req.user._id, today);

    const day = await AttendanceDay.findOne({ employeeId: req.user._id, workDate: today });
    return res.json({
      serverTime: new Date().toISOString(),
      workDate: today,
      attendance: await serializeDay(day),
    });
  } catch (err) {
    console.error('GET /employee/today error:', err);
    return res.status(500).json({ error: 'Failed to load today status.' });
  }
});

router.post('/clock-in', async (req, res) => {
  try {
    const now = new Date();
    const today = getWorkDateIST(now);
    await markPastDaysIncomplete(req.user._id, today);

    const existing = await AttendanceDay.findOne({ employeeId: req.user._id, workDate: today });
    if (existing) {
      return res.status(409).json({
        error: 'You have already clocked in today.',
        attendance: await serializeDay(existing),
      });
    }

    const calc = calculateDayDurations({ clockInAt: now, clockOutAt: null, status: 'IN_PROGRESS' }, []);
    const day = await AttendanceDay.create({
      employeeId: req.user._id,
      workDate: today,
      clockInAt: now,
      status: 'IN_PROGRESS',
      outOfHoursFlag: calc.outOfHoursFlag,
      outOfHoursReasons: calc.outOfHoursReasons,
    });

    return res.status(201).json({
      message: calc.outOfHoursFlag
        ? 'Clocked in (flagged as outside shop hours 7 AM–11 PM).'
        : 'Clocked in successfully.',
      serverTime: now.toISOString(),
      attendance: await serializeDay(day),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate clock-in prevented.' });
    }
    console.error('POST /employee/clock-in error:', err);
    return res.status(500).json({ error: 'Failed to clock in.' });
  }
});

router.post('/intervals/start', async (req, res) => {
  try {
    const now = new Date();
    const today = getWorkDateIST(now);
    const type = String(req.body.type || '').toUpperCase();
    const reason = String(req.body.reason || '').trim().slice(0, 200);

    if (!['PERSONAL', 'SHOP'].includes(type)) {
      return res.status(400).json({ error: 'Interval type must be PERSONAL or SHOP.' });
    }

    const day = await AttendanceDay.findOne({ employeeId: req.user._id, workDate: today });
    if (!day) {
      return res.status(400).json({ error: 'Please clock in before starting a timer.' });
    }
    if (day.clockOutAt) {
      return res.status(400).json({ error: 'You have already clocked out for today.' });
    }

    const openInterval = await WorkInterval.findOne({ attendanceDayId: day._id, status: 'OPEN' });
    if (openInterval) {
      return res.status(409).json({
        error: `Please end your active ${openInterval.type === 'SHOP' ? 'Shop Work' : 'Personal Work'} timer first.`,
      });
    }

    await WorkInterval.create({
      attendanceDayId: day._id,
      employeeId: req.user._id,
      type,
      startAt: now,
      reason,
      status: 'OPEN',
    });

    const intervals = await WorkInterval.find({ attendanceDayId: day._id }).sort({ startAt: 1 });
    const calc = calculateDayDurations(day, intervals);
    day.status = calc.status;
    await day.save();

    return res.status(201).json({
      message: `${type === 'SHOP' ? 'Shop Work' : 'Personal Work'} timer started.`,
      serverTime: now.toISOString(),
      attendance: await serializeDay(day),
    });
  } catch (err) {
    console.error('POST /employee/intervals/start error:', err);
    return res.status(500).json({ error: 'Failed to start timer.' });
  }
});

router.post('/intervals/end', async (req, res) => {
  try {
    const now = new Date();
    const today = getWorkDateIST(now);
    const day = await AttendanceDay.findOne({ employeeId: req.user._id, workDate: today });
    if (!day) {
      return res.status(400).json({ error: 'No active attendance day found.' });
    }

    const openInterval = await WorkInterval.findOne({ attendanceDayId: day._id, status: 'OPEN' });
    if (!openInterval) {
      return res.status(400).json({ error: 'No active timer to end.' });
    }

    openInterval.endAt = now;
    openInterval.durationSeconds = Math.max(0, Math.floor((now - openInterval.startAt) / 1000));
    openInterval.status = 'COMPLETED';
    await openInterval.save();

    const intervals = await WorkInterval.find({ attendanceDayId: day._id }).sort({ startAt: 1 });
    const calc = calculateDayDurations(day, intervals);
    day.personalWorkDurationSeconds = calc.personalWorkDurationSeconds;
    day.shopWorkDurationSeconds = calc.shopWorkDurationSeconds;
    day.status = calc.status;
    await day.save();

    return res.json({
      message: `${openInterval.type === 'SHOP' ? 'Shop Work' : 'Personal Work'} timer ended.`,
      serverTime: now.toISOString(),
      attendance: await serializeDay(day),
    });
  } catch (err) {
    console.error('POST /employee/intervals/end error:', err);
    return res.status(500).json({ error: 'Failed to end timer.' });
  }
});

router.post('/clock-out', async (req, res) => {
  try {
    const now = new Date();
    const today = getWorkDateIST(now);
    const day = await AttendanceDay.findOne({ employeeId: req.user._id, workDate: today });
    if (!day) {
      return res.status(400).json({ error: 'You have not clocked in today.' });
    }
    if (day.clockOutAt) {
      return res.status(409).json({ error: 'You have already clocked out today.' });
    }

    const openInterval = await WorkInterval.findOne({ attendanceDayId: day._id, status: 'OPEN' });
    if (openInterval) {
      return res.status(400).json({
        error: `Please end your active ${openInterval.type === 'SHOP' ? 'Shop Work' : 'Personal Work'} timer before clocking out.`,
      });
    }

    day.clockOutAt = now;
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

    return res.json({
      message: calc.outOfHoursFlag
        ? 'Clocked out (flagged as outside shop hours 7 AM–11 PM).'
        : 'Clocked out successfully.',
      serverTime: now.toISOString(),
      attendance: await serializeDay(day),
    });
  } catch (err) {
    console.error('POST /employee/clock-out error:', err);
    return res.status(500).json({ error: 'Failed to clock out.' });
  }
});

router.get('/history', async (req, res) => {
  try {
    const month = req.query.month; // optional YYYY-MM
    const filter = { employeeId: req.user._id };
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      filter.workDate = { $regex: `^${month}-` };
    }

    const days = await AttendanceDay.find(filter).sort({ workDate: -1 }).limit(100);
    const result = await Promise.all(days.map((d) => serializeDay(d)));

    return res.json({ records: result });
  } catch (err) {
    console.error('GET /employee/history error:', err);
    return res.status(500).json({ error: 'Failed to load attendance history.' });
  }
});

module.exports = router;
