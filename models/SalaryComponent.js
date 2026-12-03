import mongoose from 'mongoose';
const { Schema } = mongoose;

const SalaryComponentSchema = new Schema({
    institute: {
        type: Schema.Types.ObjectId,
        ref: 'Institute',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    type: {
        type: String,
        enum: ['earning', 'deduction'],
        required: true
    },
    description: {
        type: String,
        trim: true
    },
    calculationType: {
        type: String,
        enum: ['flat', 'percentage'],
        default: 'flat'
    },
    percentageBasis: {
        type: String,
        enum: ['basic', 'gross'],
        default: 'basic'
    },
    defaultValue: {
        type: Number,
        default: 0
    },
    recurrence: {
        type: String,
        enum: ['recurring', 'variable'],
        default: 'recurring'
    },
    proratable: {
        type: Boolean,
        default: true
    },
    isTaxable: {
        type: Boolean,
        default: true
    },
    includeInPFWage: {
        type: Boolean,
        default: false
    },
    includeInESIWage: {
        type: Boolean,
        default: true
    },
    appliesTo: {
        scope: {
            type: String,
            enum: ['all', 'department', 'selected'],
            default: 'all'
        },
        departmentIds: [{ type: Schema.Types.ObjectId, ref: 'Department' }],
        employeeIds: [{ type: Schema.Types.ObjectId, ref: 'User' }]
    },
    effectiveFrom: {
        type: String, // YYYY-MM-DD
        default: null
    },
    effectiveTo: {
        type: String, // YYYY-MM-DD
        default: null
    },
    isActive: {
        type: Boolean,
        default: true
    },
    deletedAt: {
        type: Date,
        default: null,
        index: true
    }
}, { timestamps: true });

SalaryComponentSchema.index({ institute: 1, name: 1, type: 1 }, { unique: true });

delete mongoose.models.SalaryComponent;

export default mongoose.models.SalaryComponent || mongoose.model('SalaryComponent', SalaryComponentSchema);
