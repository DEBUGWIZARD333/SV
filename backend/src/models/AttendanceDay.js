const mongoose = require('mongoose');

const attendanceDaySchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workDate: {
      type: String, // YYYY-MM-DD in Asia/Kolkata
      required: true,
    },
    clockInAt: {
      type: Date,
      required: true,
    },
    clockOutAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['IN_PROGRESS', 'ON_PERSONAL_WORK', 'ON_SHOP_WORK', 'COMPLETED', 'INCOMPLETE'],
      default: 'IN_PROGRESS',
    },
    grossDurationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    personalWorkDurationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    shopWorkDurationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    netDurationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    outOfHoursFlag: {
      type: Boolean,
      default: false,
    },
    outOfHoursReasons: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

attendanceDaySchema.index({ employeeId: 1, workDate: 1 }, { unique: true });
attendanceDaySchema.index({ workDate: -1, status: 1 });
attendanceDaySchema.index({ outOfHoursFlag: 1, workDate: -1 });

module.exports = mongoose.model('AttendanceDay', attendanceDaySchema);
