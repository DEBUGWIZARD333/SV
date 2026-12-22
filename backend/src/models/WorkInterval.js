const mongoose = require('mongoose');

const workIntervalSchema = new mongoose.Schema(
  {
    attendanceDayId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AttendanceDay',
      required: true,
      index: true,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['PERSONAL', 'SHOP'],
      required: true,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['OPEN', 'COMPLETED'],
      default: 'OPEN',
    },
  },
  { timestamps: true }
);

workIntervalSchema.index({ attendanceDayId: 1, startAt: 1 });

module.exports = mongoose.model('WorkInterval', workIntervalSchema);
