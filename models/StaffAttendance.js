import mongoose from 'mongoose';
const { Schema } = mongoose;

const StaffAttendanceSchema = new Schema({
    institute: {
        type: Schema.Types.ObjectId,
        ref: 'Institute',
        required: true,
        index: true
    },
    date: {
        type: Date,
        required: true,
        index: true
    },
    staff: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    status: {
        type: String,
        enum: ['present', 'absent', 'half_day', 'on_leave', 'holiday'],
        required: true
    },
    checkInTime: {
        type: String,
        trim: true
    },
    checkOutTime: {
        type: String,
        trim: true
    },
    checkInAt: {
        type: Date
    },
    checkOutAt: {
        type: Date
    },
    lastPunchAt: {
        type: Date
    },
    faceMatchDistance: {
        type: Number
    },
    snapshotRef: {
        type: String,
        trim: true
    },
    punchIds: [{
        type: String,
        trim: true
    }],
    lateMinutes: {
        type: Number,
        default: 0,
        min: 0
    },
    earlyDepartureMinutes: {
        type: Number,
        default: 0,
        min: 0
    },
    overtimeMinutes: {
        type: Number,
        default: 0,
        min: 0
    },
    midDayOutMinutes: {
        type: Number,
        default: 0,
        min: 0
    },
    remarks: {
        type: String,
        trim: true
    },
    source: {
        type: String,
        enum: ['manual', 'biometric', 'face_scan'],
        default: 'manual'
    },
    markedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: false
    }
}, { timestamps: true });

StaffAttendanceSchema.index({ institute: 1, staff: 1, date: 1 }, { unique: true });

export default mongoose.models.StaffAttendance || mongoose.model('StaffAttendance', StaffAttendanceSchema);
