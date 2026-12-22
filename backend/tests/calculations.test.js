const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateDayDurations } = require('../src/utils/calculations');
const { isOutsideShopHours, formatDuration } = require('../src/utils/time');

test('Gross, Personal Work deducted, Shop Work NOT deducted', () => {
  // 10:00 AM IST to 6:00 PM IST = 8 hours = 28800s
  const clockInAt = new Date('2026-12-20T04:30:00.000Z');
  const clockOutAt = new Date('2026-12-20T12:30:00.000Z');

  const intervals = [
    {
      type: 'PERSONAL',
      startAt: new Date('2026-12-20T07:00:00.000Z'), // 12:30 PM IST
      endAt: new Date('2026-12-20T07:30:00.000Z'),   // 1:00 PM IST (30m)
      status: 'COMPLETED',
    },
    {
      type: 'SHOP',
      startAt: new Date('2026-12-20T09:00:00.000Z'), // 2:30 PM IST
      endAt: new Date('2026-12-20T10:00:00.000Z'),   // 3:30 PM IST (60m)
      status: 'COMPLETED',
    },
  ];

  const calc = calculateDayDurations({ clockInAt, clockOutAt }, intervals);
  assert.equal(calc.grossDurationSeconds, 28800);
  assert.equal(calc.personalWorkDurationSeconds, 1800);
  assert.equal(calc.shopWorkDurationSeconds, 3600);
  // Net = 8h - 30m = 7h 30m = 27000s (Shop Work is NOT subtracted!)
  assert.equal(calc.netDurationSeconds, 27000);
  assert.equal(calc.status, 'COMPLETED');
  assert.equal(calc.outOfHoursFlag, false);
});

test('Multiple personal work intervals are summed before subtraction', () => {
  const clockInAt = new Date('2026-12-20T04:30:00.000Z');
  const clockOutAt = new Date('2026-12-20T12:30:00.000Z');
  const intervals = [
    {
      type: 'PERSONAL',
      startAt: new Date('2026-12-20T06:00:00.000Z'),
      endAt: new Date('2026-12-20T06:15:00.000Z'), // 15m
      status: 'COMPLETED',
    },
    {
      type: 'PERSONAL',
      startAt: new Date('2026-12-20T08:00:00.000Z'),
      endAt: new Date('2026-12-20T08:45:00.000Z'), // 45m
      status: 'COMPLETED',
    },
  ];
  const calc = calculateDayDurations({ clockInAt, clockOutAt }, intervals);
  assert.equal(calc.personalWorkDurationSeconds, 3600);
  assert.equal(calc.netDurationSeconds, 25200);
});

test('Open day does not finalise gross or net hours', () => {
  const clockInAt = new Date('2026-12-20T04:30:00.000Z');
  const calc = calculateDayDurations({ clockInAt, clockOutAt: null }, [
    { type: 'SHOP', startAt: new Date('2026-12-20T05:00:00.000Z'), endAt: null, status: 'OPEN' },
  ]);
  assert.equal(calc.grossDurationSeconds, 0);
  assert.equal(calc.netDurationSeconds, 0);
  assert.equal(calc.status, 'ON_SHOP_WORK');
});

test('Out-of-hours flag triggers before 7:00 AM and after 11:00 PM IST', () => {
  // 06:30 AM IST = 01:00 UTC
  assert.equal(isOutsideShopHours(new Date('2026-12-20T01:00:00.000Z')), true);
  // 07:00 AM IST = 01:30 UTC
  assert.equal(isOutsideShopHours(new Date('2026-12-20T01:30:00.000Z')), false);
  // 11:00 PM IST = 17:30 UTC
  assert.equal(isOutsideShopHours(new Date('2026-12-20T17:30:00.000Z')), false);
  // 11:15 PM IST = 17:45 UTC
  assert.equal(isOutsideShopHours(new Date('2026-12-20T17:45:00.000Z')), true);
});

test('formatDuration produces readable output', () => {
  assert.equal(formatDuration(27000), '7h 30m');
  assert.equal(formatDuration(1800), '30m');
  assert.equal(formatDuration(0), '0m');
});
