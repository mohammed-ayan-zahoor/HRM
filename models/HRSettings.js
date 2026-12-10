import mongoose from 'mongoose';
const { Schema } = mongoose;

const HRSettingsSchema = new Schema({
    institute: {
        type: Schema.Types.ObjectId,
        ref: 'Institute',
        required: true,
        unique: true,
        index: true
    },
    // Standard Shift Timings
    shiftStart: {
        type: String,
        default: '09:00',
        trim: true
    },
    shiftEnd: {
        type: String,
        default: '18:00',
        trim: true
    },
    // Check-In Rules
    checkInGraceMins: {
        type: Number,
        default: 15,
        min: 0
    },
    // Check-Out Rules
    checkOutGraceMins: {
        type: Number,
        default: 10,
        min: 0
    },
    // Common hourly deduction rate (applied to late-in, early-out, mid-day out-pass in full 1-hour blocks)
    deductionRatePerHour: {
        type: Number,
        default: 100,
        min: 0
    },
    // Master Attendance Salary Deduction Toggle (deduct pay for absent / unpaid days on payslip)
    attendanceDeductionEnabled: {
        type: Boolean,
        default: true
    },
    // Mid-Day Out-Pass Deduction Toggle
    midDayOutEnabled: {
        type: Boolean,
        default: true
    },
    // Overtime Rules
    overtimeEnabled: {
        type: Boolean,
        default: true
    },
    overtimeBufferMins: {
        type: Number,
        default: 30,
        min: 0
    },
    overtimeRatePerHour: {
        type: Number,
        default: 150,
        min: 0
    },
    overtimeRateMode: {
        type: String,
        enum: ['flat', 'single_hourly', 'double_hourly'],
        default: 'flat'
    },
    overtimeHoursPerDay: {
        type: Number,
        default: 8,
        min: 1,
        max: 24
    },
    maxOvertimeHoursPerDay: {
        type: Number,
        default: 2,
        min: 0
    },
    // Biometric Hardware Integration
    biometricApiKey: {
        type: String,
        trim: true,
        index: true
    },
    // Device serial number (shown on device screen or sticker) — used for iClock push matching
    biometricDeviceSerial: {
        type: String,
        trim: true,
        index: true
    },
    // Backup & Disaster Recovery Schedule
    backupConfig: {
        enabled: { type: Boolean, default: true },
        frequency: { type: String, enum: ['daily', 'weekly', 'monthly'], default: 'daily' },
        time: { type: String, default: '02:00' },
        retentionDays: { type: Number, default: 30, min: 1, max: 365 },
        lastRunAt: { type: Date, default: null },
        lastStatus: { type: String, enum: ['success', 'failed', 'idle'], default: 'idle' }
    }
}, { timestamps: true });

delete mongoose.models.HRSettings;

export default mongoose.models.HRSettings || mongoose.model('HRSettings', HRSettingsSchema);
