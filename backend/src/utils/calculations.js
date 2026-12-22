const { isOutsideShopHours } = require('./time');

/**
 * Calculate duration metrics for an attendance day.
 * - Gross = clockOutAt - clockInAt (only when clocked out)
 * - Personal Work = sum of completed PERSONAL intervals (deducted from net)
 * - Shop Work = sum of completed SHOP intervals (NOT deducted from net)
 * - Net = Gross - Personal Work (only when clocked out; never negative)
 */
function calculateDayDurations(attendanceDay, intervals = []) {
  let personalWorkDurationSeconds = 0;
  let shopWorkDurationSeconds = 0;
  let hasOpenPersonal = false;
  let hasOpenShop = false;

  for (const interval of intervals) {
    if (interval.status === 'OPEN' || !interval.endAt) {
      if (interval.type === 'PERSONAL') hasOpenPersonal = true;
      if (interval.type === 'SHOP') hasOpenShop = true;
      continue;
    }
    const dur = Math.max(0, Math.floor((new Date(interval.endAt) - new Date(interval.startAt)) / 1000));
    if (interval.type === 'PERSONAL') {
      personalWorkDurationSeconds += dur;
    } else if (interval.type === 'SHOP') {
      shopWorkDurationSeconds += dur;
    }
  }

  let grossDurationSeconds = 0;
  let netDurationSeconds = 0;
  let status = attendanceDay.status || 'IN_PROGRESS';

  if (attendanceDay.clockInAt && attendanceDay.clockOutAt) {
    grossDurationSeconds = Math.max(
      0,
      Math.floor((new Date(attendanceDay.clockOutAt) - new Date(attendanceDay.clockInAt)) / 1000)
    );
    netDurationSeconds = Math.max(0, grossDurationSeconds - personalWorkDurationSeconds);
    status = 'COMPLETED';
  } else if (attendanceDay.clockInAt && !attendanceDay.clockOutAt) {
    if (hasOpenPersonal) {
      status = 'ON_PERSONAL_WORK';
    } else if (hasOpenShop) {
      status = 'ON_SHOP_WORK';
    } else if (status !== 'INCOMPLETE') {
      status = 'IN_PROGRESS';
    }
  }

  const outOfHoursReasons = [];
  if (attendanceDay.clockInAt && isOutsideShopHours(new Date(attendanceDay.clockInAt))) {
    outOfHoursReasons.push('CLOCK_IN_OUTSIDE_HOURS');
  }
  if (attendanceDay.clockOutAt && isOutsideShopHours(new Date(attendanceDay.clockOutAt))) {
    outOfHoursReasons.push('CLOCK_OUT_OUTSIDE_HOURS');
  }

  return {
    grossDurationSeconds,
    personalWorkDurationSeconds,
    shopWorkDurationSeconds,
    netDurationSeconds,
    status,
    outOfHoursFlag: outOfHoursReasons.length > 0,
    outOfHoursReasons,
    hasOpenPersonal,
    hasOpenShop,
  };
}

module.exports = {
  calculateDayDurations,
};
