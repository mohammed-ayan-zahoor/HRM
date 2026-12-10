import mongoose from "mongoose";
const { Schema } = mongoose;

export const DEFAULT_PAYROLL_SETTINGS = {
  effectiveFrom: "2026-01-01",
  statutory: {
    pf: {
      enabled: true,
      employeeRate: 12,
      employerRate: 12,
      wageCeiling: 15000,
      capEnabled: true,
    },
    esi: {
      enabled: true,
      employeeRate: 0.75,
      employerRate: 3.25,
      grossCeiling: 21000,
    },
    pt: {
      enabled: false,
      slabs: [],
    },
    tds: {
      enabled: false,
      mode: "manual",
      flatRate: 0,
      slabs: [],
    },
  },
  components: {
    defaultProrateEarnings: true,
  },
  attendancePolicy: {
    weeklyOffDays: [0],
    halfDayWeight: 0.5,
    attendanceDeductionEnabled: true,
    overtimeEnabled: true,
    overtimeBufferMins: 30,
    overtimeRatePerHour: 150,
    overtimeRateMode: "flat",
    overtimeHoursPerDay: 8,
    maxOvertimeHoursPerDay: 2,
    deductionRatePerHour: 100,
    checkInGraceMins: 15,
    checkOutGraceMins: 10,
    midDayOutEnabled: true,
  },
  payPeriod: {
    daysBasis: "calendar",
    rounding: "nearest",
  },
};

const PayrollSettingsSchema = new Schema(
  {
    institute: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
    },
    effectiveFrom: {
      type: String, // YYYY-MM-DD
      required: true,
      default: "2026-01-01",
      index: true,
    },
    statutory: {
      pf: {
        enabled: { type: Boolean, default: true },
        employeeRate: { type: Number, default: 12, min: 0, max: 100 },
        employerRate: { type: Number, default: 12, min: 0, max: 100 },
        wageCeiling: { type: Number, default: 15000, min: 0 },
        capEnabled: { type: Boolean, default: true },
      },
      esi: {
        enabled: { type: Boolean, default: true },
        employeeRate: { type: Number, default: 0.75, min: 0, max: 100 },
        employerRate: { type: Number, default: 3.25, min: 0, max: 100 },
        grossCeiling: { type: Number, default: 21000, min: 0 },
      },
      pt: {
        enabled: { type: Boolean, default: false },
        slabs: [
          {
            min: { type: Number, required: true, min: 0 },
            max: { type: Number, default: null },
            amount: { type: Number, required: true, min: 0 },
            monthExceptions: [
              {
                month: { type: Number, min: 1, max: 12 },
                amount: { type: Number, min: 0 },
              },
            ],
          },
        ],
      },
      tds: {
        enabled: { type: Boolean, default: false },
        mode: { type: String, enum: ["manual", "flat", "slab"], default: "manual" },
        flatRate: { type: Number, default: 0, min: 0, max: 100 },
        slabs: [
          {
            min: { type: Number, required: true, min: 0 },
            max: { type: Number, default: null },
            rate: { type: Number, required: true, min: 0, max: 100 },
          },
        ],
      },
    },
    components: {
      defaultProrateEarnings: { type: Boolean, default: true },
    },
    attendancePolicy: {
      weeklyOffDays: { type: [Number], default: [0] },
      halfDayWeight: { type: Number, default: 0.5, min: 0, max: 1 },
      attendanceDeductionEnabled: { type: Boolean, default: true },
      overtimeEnabled: { type: Boolean, default: true },
      overtimeBufferMins: { type: Number, default: 30, min: 0 },
      overtimeRatePerHour: { type: Number, default: 150, min: 0 },
      overtimeRateMode: { type: String, enum: ["flat", "single_hourly", "double_hourly"], default: "flat" },
      overtimeHoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
      maxOvertimeHoursPerDay: { type: Number, default: 2, min: 0 },
      deductionRatePerHour: { type: Number, default: 100, min: 0 },
      checkInGraceMins: { type: Number, default: 15, min: 0 },
      checkOutGraceMins: { type: Number, default: 10, min: 0 },
      midDayOutEnabled: { type: Boolean, default: true },
    },
    payPeriod: {
      daysBasis: {
        type: String,
        enum: ["calendar", "fixed_30", "fixed_26", "working"],
        default: "calendar",
      },
      rounding: {
        type: String,
        enum: ["nearest", "floor", "ceil"],
        default: "nearest",
      },
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

PayrollSettingsSchema.index({ institute: 1, version: -1 });
PayrollSettingsSchema.index({ institute: 1, effectiveFrom: -1, version: -1 });

delete mongoose.models.PayrollSettings;

export default mongoose.models.PayrollSettings ||
  mongoose.model("PayrollSettings", PayrollSettingsSchema);
