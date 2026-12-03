import mongoose from 'mongoose';
const { Schema } = mongoose;

const BiometricDeviceSchema = new Schema({
    serial: {
        type: String,
        required: true,
        unique: true,
        uppercase: true,
        trim: true,
        index: true
    },
    label: {
        type: String,
        default: "Main Entrance MB400",
        trim: true
    },
    transport: {
        type: String,
        enum: ['adms', 'lan'],
        default: 'adms',
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'active', 'disabled'],
        default: 'active',
        required: true,
        index: true
    },
    timezone: {
        type: String,
        default: 'Asia/Kolkata',
        required: true
    },
    ingestFrom: {
        type: Date,
        default: () => new Date(),
        required: true
    },
    attlogStamp: {
        type: String,
        default: null
    },
    lastSeenAt: {
        type: Date,
        default: null
    },
    lastPunchAt: {
        type: Date,
        default: null
    },
    lastIp: {
        type: String,
        default: null
    },
    firmware: {
        type: String,
        default: null
    },
    pushVersion: {
        type: String,
        default: null
    },
    bearerTokenHash: {
        type: String,
        default: null
    }
}, { timestamps: true });

delete mongoose.models.BiometricDevice;
export default mongoose.models.BiometricDevice || mongoose.model('BiometricDevice', BiometricDeviceSchema);
