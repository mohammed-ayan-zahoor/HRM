import mongoose from 'mongoose';
const { Schema } = mongoose;

const BiometricRawEventSchema = new Schema({
    deviceId: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    pin: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    occurredAt: {
        type: Date,
        required: true,
        index: true
    },
    deviceLocalTime: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        default: "0"
    },
    verifyMode: {
        type: String,
        default: "1"
    },
    source: {
        type: String,
        enum: ['adms', 'bridge'],
        required: true
    },
    rawLine: {
        type: String,
        required: true
    },
    receivedAt: {
        type: Date,
        default: Date.now
    },
    state: {
        type: String,
        enum: ['pending', 'processing', 'applied', 'historical', 'unmatched', 'duplicate', 'needs_review', 'rejected'],
        default: 'pending',
        index: true
    },
    processingAt: {
        type: Date,
        default: null
    },
    attempts: {
        type: Number,
        default: 0
    },
    attendanceId: {
        type: Schema.Types.ObjectId,
        ref: 'StaffAttendance',
        default: null
    },
    error: {
        type: String,
        default: null
    }
}, { timestamps: true });

// Compound Unique Index: Prevents double-writes on network retries or backlog overlaps
BiometricRawEventSchema.index({ deviceId: 1, pin: 1, occurredAt: 1 }, { unique: true });
BiometricRawEventSchema.index({ state: 1, occurredAt: 1 });

delete mongoose.models.BiometricRawEvent;
export default mongoose.models.BiometricRawEvent || mongoose.model('BiometricRawEvent', BiometricRawEventSchema);
