const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('./config');
const User = require('./models/User');
const AttendanceDay = require('./models/AttendanceDay');
const WorkInterval = require('./models/WorkInterval');
const { calculateDayDurations } = require('./utils/calculations');
const { getWorkDateIST } = require('./utils/time');

async function seedProductionAdmin() {
  const adminCode = String(process.env.SEED_ADMIN_CODE || '').trim().toUpperCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || '';

  if (!adminCode || adminPassword.length < 16) {
    throw new Error('Production seeding requires SEED_ADMIN_CODE and a SEED_ADMIN_PASSWORD of at least 16 characters.');
  }

  try {
    await mongoose.connect(config.mongodbUri);
    let admin = await User.findOne({ employeeCode: adminCode });
    if (admin && admin.role !== 'SUPER_ADMIN') {
      throw new Error(`Employee code ${adminCode} already belongs to a non-admin account.`);
    }

    if (!admin) {
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      admin = await User.create({
        employeeCode: adminCode,
        name: 'Sports Valley Super Admin',
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
      });
    } else if (!(await bcrypt.compare(adminPassword, admin.passwordHash))) {
      admin.passwordHash = await bcrypt.hash(adminPassword, 10);
      await admin.save();
    }

    console.log(`Production Super Admin is ready: ${admin.employeeCode}`);
  } finally {
    await mongoose.disconnect();
  }
}

async function seed() {
  if (config.nodeEnv === 'production') {
    await seedProductionAdmin();
    return;
  }

  await mongoose.connect(config.mongodbUri);
  console.log('Connected to MongoDB for seeding...');

  const adminPasswordHash = await bcrypt.hash(config.seedAdminPassword, 10);
  await User.findOneAndUpdate(
    { employeeCode: config.seedAdminCode.toUpperCase() },
    {
      employeeCode: config.seedAdminCode.toUpperCase(),
      name: 'Sports Valley Super Admin',
      phone: '9876543210',
      email: 'admin@sportsvalley.local',
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    },
    { upsert: true, new: true }
  );

  const empPasswordHash = await bcrypt.hash('Staff@123', 10);
  const sampleEmployees = [
    { employeeCode: 'SV001', name: 'Rahul Kumar', phone: '9000000001' },
    { employeeCode: 'SV002', name: 'Priya Sharma', phone: '9000000002' },
    { employeeCode: 'SV003', name: 'Arjun Patel', phone: '9000000003' },
  ];

  const createdEmployees = [];
  for (const emp of sampleEmployees) {
    const doc = await User.findOneAndUpdate(
      { employeeCode: emp.employeeCode },
      { ...emp, passwordHash: empPasswordHash, role: 'EMPLOYEE', isActive: true },
      { upsert: true, new: true }
    );
    createdEmployees.push(doc);
  }

  // Seed one completed day yesterday for Rahul with both Shop Work (not deducted) & Personal Work (deducted)
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const yDate = getWorkDateIST(yesterday);
  const clockInAt = new Date(`${yDate}T04:30:00.000Z`); // 10:00 AM IST
  const clockOutAt = new Date(`${yDate}T12:30:00.000Z`); // 6:00 PM IST

  const rahul = createdEmployees[0];
  let day = await AttendanceDay.findOne({ employeeId: rahul._id, workDate: yDate });
  if (!day) {
    day = await AttendanceDay.create({
      employeeId: rahul._id,
      workDate: yDate,
      clockInAt,
      clockOutAt,
      status: 'COMPLETED',
    });

    const personal = await WorkInterval.create({
      attendanceDayId: day._id,
      employeeId: rahul._id,
      type: 'PERSONAL',
      startAt: new Date(`${yDate}T07:00:00.000Z`), // 12:30 PM IST
      endAt: new Date(`${yDate}T07:30:00.000Z`), // 1:00 PM IST
      reason: 'Lunch break',
      durationSeconds: 1800,
      status: 'COMPLETED',
    });

    const shop = await WorkInterval.create({
      attendanceDayId: day._id,
      employeeId: rahul._id,
      type: 'SHOP',
      startAt: new Date(`${yDate}T09:00:00.000Z`), // 2:30 PM IST
      endAt: new Date(`${yDate}T10:00:00.000Z`), // 3:30 PM IST
      reason: 'Stock pickup from godown',
      durationSeconds: 3600,
      status: 'COMPLETED',
    });

    const calc = calculateDayDurations(day, [personal, shop]);
    day.grossDurationSeconds = calc.grossDurationSeconds;
    day.personalWorkDurationSeconds = calc.personalWorkDurationSeconds;
    day.shopWorkDurationSeconds = calc.shopWorkDurationSeconds;
    day.netDurationSeconds = calc.netDurationSeconds;
    day.status = calc.status;
    day.outOfHoursFlag = calc.outOfHoursFlag;
    day.outOfHoursReasons = calc.outOfHoursReasons;
    await day.save();
  }

  console.log('Seed complete!');
  console.log(`Super Admin: ${config.seedAdminCode} / ${config.seedAdminPassword}`);
  console.log('Sample Staff: SV001, SV002, SV003 / Staff@123');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
