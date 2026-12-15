import mongoose from 'mongoose';
import './Counter.js'; // Ensure schema is registered
import './Designation.js'; // Ensure schema is registered for populate
import './Department.js'; // Ensure schema is registered for populate
import './SalaryComponent.js'; // Ensure schema is registered for populate
import { encrypt, decrypt } from '../lib/crypto.js';
const { Schema } = mongoose;
const UserSchema = new Schema({
    institute: {
        type: Schema.Types.ObjectId,
        ref: 'Institute',
        required: false, // Primary/initial institute; optional for roles like super_admin. Multi-institute access is managed via the Membership model.
        index: true
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email']
    },
    passwordHash: {
        type: String,
        required: true,
        select: false // Never return password in queries
    },
    role: {
        type: String,
        enum: ['super_admin', 'admin', 'hr', 'instructor', 'staff', 'student'],
        required: true,
        index: true
    },
    allowLogin: {
        type: Boolean,
        default: true,
        index: true
    },
    faceDescriptor: {
        type: [Number],
        select: false // Do not include in general user queries
    },
    faceEnrolledAt: Date,

    // Department affiliation (Colleges)
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },

    // RBAC: Assignments for Instructors/Staff
    assignments: {
        batches: [{ type: Schema.Types.ObjectId, ref: 'Batch' }],
        courses: [{ type: Schema.Types.ObjectId, ref: 'Course' }]
    },
    permissions: [{ type: String }],
    profile: {
        type: {
            firstName: { type: String, required: true },
            lastName: { type: String, default: "" },
            phone: { type: String, match: [/^\+?[\d\s-()]+$/, 'Invalid phone number'] },
            gender: { type: String, enum: ['Male', 'Female', 'Other', 'Not Specified', ''] },
            avatar: String,
            bio: { type: String, maxLength: 500 },
            socialLinks: {
                linkedin: String,
                github: String,
                portfolio: String
            },
            dateOfBirth: Date,
            bloodGroup: { type: String, enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Not Known', ''] },
            address: {
                street: String,
                city: String,
                state: String,
                pincode: String
            },
            emergencyContact: {
                name: { type: String, trim: true, default: "" },
                phone: { type: String, trim: true, default: "" },
                relation: { type: String, trim: true, default: "" }
            }
        },
        required: true
    },
    employeeCode: {
        type: String,
        uppercase: true,
        trim: true
    },
    // Student-specific fields
    enrollmentNumber: {
        type: String,
        // sparse: true, // Removed to avoid duplicate index warning (covered by partial index below)
        // unique: true, // Moved to index with partialFilterExpression
        uppercase: true
    },
    guardianDetails: {
        name: String,
        phone: String,
        relation: { type: String, enum: ['father', 'mother', 'guardian', 'other', ''] }
    },
    parentalConsent: {
        verified: { type: Boolean, default: false },
        verifiedBy: { type: String, enum: ['Father', 'Mother', 'Guardian', 'None'], default: 'None' },
        consentDate: Date,
        consentIpAddress: String
    },
    referredBy: { type: String, trim: true },

    // Advanced Student Metadata (Optional for Certificates)
    grNumber: String,
    studentIdUdise: String,
    aadharNumber: {
        type: String,
        select: false,
        set: (val) => (val && !val.startsWith('enc:') ? `enc:${encrypt(val)}` : val),
        get: (val) => (val && val.startsWith('enc:') ? decrypt(val.replace(/^enc:/, '')) : val)
    },
    apaarId: {
        type: String,
        select: false,
        set: (val) => (val && !val.startsWith('enc:') ? `enc:${encrypt(val)}` : val),
        get: (val) => (val && val.startsWith('enc:') ? decrypt(val.replace(/^enc:/, '')) : val)
    },
    penNumber: {
        type: String,
        select: false,
        set: (val) => (val && !val.startsWith('enc:') ? `enc:${encrypt(val)}` : val),
        get: (val) => (val && val.startsWith('enc:') ? decrypt(val.replace(/^enc:/, '')) : val)
    },
    statsNo: String,

    fatherName: String,
    fatherPhone: String,
    fatherAadhar: {
        type: String,
        select: false,
        set: (val) => (val && !val.startsWith('enc:') ? `enc:${encrypt(val)}` : val),
        get: (val) => (val && val.startsWith('enc:') ? decrypt(val.replace(/^enc:/, '')) : val)
    },
    motherName: String,
    motherPhone: String,
    motherAadhar: {
        type: String,
        select: false,
        set: (val) => (val && !val.startsWith('enc:') ? `enc:${encrypt(val)}` : val),
        get: (val) => (val && val.startsWith('enc:') ? decrypt(val.replace(/^enc:/, '')) : val)
    },

    nationality: { type: String, default: 'Indian' },
    motherTongue: String,
    religion: String,
    caste: String,
    subCaste: String,

    placeOfBirth: {
        city: String,
        taluka: String,
        district: String,
        state: String,
        country: { type: String, default: 'India' }
    },

    lastSchoolAttended: String,
    previousSchoolMarks: String,
    admissionDate: Date,
    admissionStd: String,
    medium: String,
    leavingDate: Date,
    leavingReason: String,
    isLCIssued: { type: Boolean, default: false, index: true },
    studyingSinceStandard: String,

    progress: { type: String, default: 'Good' },
    conduct: { type: String, default: 'Good' },
    remarks: String,

    // Transport Assignment (student-specific)
    transport: {
        isAvailing: { type: Boolean, default: false },
        route: { type: Schema.Types.ObjectId, ref: 'TransportRoute' },
        vehicle: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
        pickupStop: String // Name of assigned pickup/drop stop
    },

    // RTE & Scholarship Details
    rte: {
        isRte: { type: Boolean, default: false },
        rteDocumentUrl: String,
        rteDetails: String
    },
    scholarship: {
        hasScholarship: { type: Boolean, default: false },
        scholarshipName: String,
        scholarshipAmount: { type: Number, default: 0 },
        scholarshipType: { type: String, enum: ['flat', 'percentage'], default: 'flat' }
    },


    // Security
    passwordResetToken: String,
    passwordResetExpires: Date,
    passwordChangeRequested: { type: Boolean, default: false },
    lastLogin: Date,
    // Soft delete
    deletedAt: { type: Date, index: true, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    status: {
        type: String,
        enum: ['ACTIVE', 'COMPLETED', 'DROPPED', 'PAUSED'],
        default: 'ACTIVE',
        index: true,
        validate: {
            validator: function (value) {
                // if the role is not student, status should always be ACTIVE
                if (this.role !== 'student' && value !== 'ACTIVE') return false;
                return true; // For students, any status is valid
            },
            message: 'only students can have life cycle statuses'
        }
    },
    completedAt: {
        type: Date,
        default: null
    },
    certificateId: {
        type: Schema.Types.ObjectId,
        ref: 'Certificate',
        default: null
    },
    completionReason: {
        type: String,
        trim: true,
    },
    documents: [{
        name: { type: String, required: true },
        url: { type: String, required: true },
        publicId: { type: String, required: true },
        category: { 
            type: String, 
            enum: ['Aadhar', 'Photo', 'Marksheet', 'Certificate', 'Birth Certificate', 'Previous TC', 'Other'], 
            default: 'Other' 
        },
        uploadedAt: { type: Date, default: Date.now }
    }],
    // Primary Active Session (Single field for O(log n) lookup performance)
    activeSession: {
        type: Schema.Types.ObjectId,
        ref: 'Session',
        index: true
    },
    // Promotion & Session History (Archival tracking, unindexed to prevent multikey performance drop)
    promotionHistory: [{
        session: { type: Schema.Types.ObjectId, ref: 'Session' },
        batch: { type: Schema.Types.ObjectId, ref: 'Batch' },
        promotedAt: { type: Date, default: Date.now },
        promotedBy: { type: Schema.Types.ObjectId, ref: 'User' }
    }],
    // Legacy support (to be migrated)
    activeSessions: [{
        type: Schema.Types.ObjectId,
        ref: 'Session'
    }],

    // Student Direct-to-Platform Subscription (B2B2C Paywall)
    accessSubscription: {
        status: {
            type: String,
            enum: ['UNPAID', 'ACTIVE', 'EXPIRED', 'EXEMPTED'],
            default: 'UNPAID',
            index: true
        },
        paidAt: Date,
        expiresAt: { type: Date, index: true },
        instituteCycleDate: Date,
        academicSession: { type: Schema.Types.ObjectId, ref: 'Session' },
        amountPaid: Number,
        razorpayOrderId: String,
        razorpayPaymentId: String,
        exemptionReason: String,
        exemptedBy: { type: Schema.Types.ObjectId, ref: 'User' }
    },
    hrDetails: {
        biometricId: {
            type: String,
            trim: true
        },
        designation: {
            type: Schema.Types.ObjectId,
            ref: 'Designation',
            index: true
        },
        joiningDate: Date,
        exitDate: Date,
        probationEndDate: Date,
        employmentType: {
            type: String,
            enum: ['full_time', 'part_time', 'contract', 'intern'],
            default: 'full_time'
        },
        employmentStatus: {
            type: String,
            enum: ['active', 'probation', 'resigned', 'terminated', 'archived'],
            default: 'active'
        },
        reportingManager: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },
        workLocation: {
            type: String,
            trim: true,
            default: ""
        },
        documents: [{
            title: { type: String, required: true, trim: true },
            category: { type: String, trim: true, default: "Other" },
            fileName: { type: String, required: true },
            mimeType: { type: String, required: true },
            size: { type: Number, required: true },
            storagePath: { type: String, required: true },
            uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
            uploadedAt: { type: Date, default: Date.now }
        }],
        qualification: String,
        basicSalary: {
            type: Number,
            default: 0
        },
        earnings: [{
            component: { type: Schema.Types.ObjectId, ref: 'SalaryComponent' },
            mode: { type: String, enum: ['flat', 'percentage'], default: 'flat' },
            amount: { type: Number, default: 0 },
            effectiveFrom: { type: String, default: null },
            effectiveTo: { type: String, default: null }
        }],
        deductions: [{
            component: { type: Schema.Types.ObjectId, ref: 'SalaryComponent' },
            mode: { type: String, enum: ['flat', 'percentage'], default: 'flat' },
            amount: { type: Number, default: 0 },
            effectiveFrom: { type: String, default: null },
            effectiveTo: { type: String, default: null }
        }],
        statutory: {
            pfApplicable: { type: Boolean, default: true },
            esiApplicable: { type: Boolean, default: true },
            ptApplicable: { type: Boolean, default: true },
            tdsApplicable: { type: Boolean, default: true },
            tdsAmount: { type: Number, default: 0, min: 0 }
        },
        overtimeEligible: { type: Boolean, default: true },
        overtimeExemptReason: { type: String, trim: true, default: "" },
        skillGrade: { type: String, trim: true, default: "" },
        wageZone: { type: String, trim: true, default: "" },
        hasDisability: { type: Boolean, default: false },
        esiContributionPeriodLockedUntil: { type: String, default: null },
        salaryRevisions: [{
            basicSalary: { type: Number, required: true, min: 0 },
            effectiveFrom: { type: String, required: true },
            reason: { type: String, trim: true, default: "" },
            updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
            updatedAt: { type: Date, default: Date.now }
        }],
        leaveBalances: [{
            leaveType: { type: Schema.Types.ObjectId, ref: 'LeaveType' },
            allowedDays: { type: Number, default: 0 },
            takenDays: { type: Number, default: 0 }
        }],
        panNumber: { type: String, trim: true },
        uanNumber: { type: String, trim: true },
        esiNumber: { type: String, trim: true },
        bankDetails: {
            accountName: { type: String, trim: true },
            accountNumber: { type: String, trim: true },
            bankName: { type: String, trim: true },
            ifscCode: { type: String, trim: true },
            branch: { type: String, trim: true }
        }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true, getters: true },
    toObject: { virtuals: true, getters: true }
});



// Email is now globally unique for non-deleted users (deletedAt === null)
UserSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } });
// Enrollment remains scoped by institute and required for students (where enrollmentNumber exists)
UserSchema.index({ institute: 1, enrollmentNumber: 1 }, { unique: true, partialFilterExpression: { deletedAt: null, enrollmentNumber: { $exists: true, $ne: "" } } });
UserSchema.index({ institute: 1, employeeCode: 1 }, { unique: true, partialFilterExpression: { deletedAt: null, employeeCode: { $exists: true, $ne: "" } } });
// PERFORMANCE OPTIMIZATION: Targeted Compound Indexes
// Support strict session isolation for Schools (Primary View)
UserSchema.index({ institute: 1, activeSession: 1, role: 1 });

// Support general student listing and vocational institute patterns
UserSchema.index({ institute: 1, role: 1, deletedAt: 1, status: 1 });

// Support historical session lookups via multikey index
UserSchema.index({ institute: 1, activeSessions: 1, role: 1, deletedAt: 1 }); 

UserSchema.index({ institute: 1, 'hrDetails.biometricId': 1 });
// Virtual for full name
UserSchema.virtual('fullName').get(function () {
    if (!this.profile || !this.profile.firstName) {
        return '';
    }
    return `${this.profile.firstName} ${this.profile.lastName || ''}`.trim();
});

// Virtual for active status
UserSchema.virtual('isActive').get(function () {
    return !this.deletedAt;
});

// Pre-save hook to ensure enrollment number for students
UserSchema.pre('save', async function () {
    // 1. Enrollment Number Generation
    if (this.isNew && this.role === 'student' && !this.enrollmentNumber) {
        try {
            const year = new Date().getFullYear();
            const counter = await mongoose.model('Counter').findByIdAndUpdate(
                `student_enrollment_${year}`,
                { $inc: { seq: 1 } },
                { new: true, upsert: true }
            );

            if (!counter) throw new Error('Failed to generate sequence');
            this.enrollmentNumber = `STU${year}${String(counter.seq).padStart(4, '0')}`;
        } catch (err) {
            console.error("Enrollment ID Gen Error:", err);
            throw err;
        }
    }

    // 1b. Auto-generate unique employeeCode for HR staff
    if (this.isNew && ['admin', 'instructor', 'staff'].includes(this.role) && !this.employeeCode) {
        try {
            const scopeKey = this.institute ? String(this.institute) : 'global';
            const counter = await mongoose.model('Counter').findByIdAndUpdate(
                `emp_code_${scopeKey}`,
                { $inc: { seq: 1 } },
                { new: true, upsert: true }
            );
            this.employeeCode = `EMP-${String(counter.seq).padStart(4, '0')}`;
        } catch (err) {
            console.error("Employee Code Gen Error:", err);
            throw err;
        }
    }

    // 2. Assignment Validation (RBAC)
    if (this.isModified('assignments') || this.isModified('role')) {
        const allowedRoles = ['instructor', 'staff'];
        // If has assignments but role is NOT allowed
        if ((this.assignments?.batches?.length > 0 || this.assignments?.courses?.length > 0) && !allowedRoles.includes(this.role)) {
            console.warn(`Clearing assignments for user with disallowed role: ${this.role}`);
            this.assignments = { batches: [], courses: [] };
        }
    }

    // 3. Completion Logic Enforcement
    if (this.isModified('status')) {
        if (this.status === 'COMPLETED') {
            if (!this.completedAt) {
                this.completedAt = new Date(); // auto-fix
            }
        } else if (this.isDirectModified('status')) {
            // If status changed away from COMPLETED (only if it was previously completed)
            // We use a simple check or rely on the fact that these should be null for other statuses
            this.completedAt = null;
            this.certificateId = null;
        }
    }
});

// Indexes
UserSchema.index({ role: 1, deletedAt: 1 });
UserSchema.index({ 'profile.firstName': 'text', 'profile.lastName': 'text' });
// Multikey indexes for fast lookup of "Which users are assigned to Batch X?"
UserSchema.index({ 'assignments.batches': 1 });
UserSchema.index({ 'assignments.courses': 1 });
// Dashboard efficiency
UserSchema.index({ institute: 1, status: 1, role: 1 });

// Force re-compilation of model to ensure virtuals and hooks are updated in Dev
// if (mongoose.models.User) {
//    delete mongoose.models.User;
// }

export default mongoose.models.User || mongoose.model('User', UserSchema);
