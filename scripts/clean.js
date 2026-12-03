import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import fs from "fs";
import Institute from "../models/Institute.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Designation from "../models/Designation.js";
import LeaveType from "../models/LeaveType.js";
import LeaveRequest from "../models/LeaveRequest.js";
import SalaryComponent from "../models/SalaryComponent.js";
import StaffAttendance from "../models/StaffAttendance.js";
import Payslip from "../models/Payslip.js";
import HRSettings from "../models/HRSettings.js";
import AuditLog from "../models/AuditLog.js";

// Load MONGODB_URI from .env.local
const envFile = fs.readFileSync(".env.local", "utf8");
const match = envFile.match(/MONGODB_URI=(.+)/);
const MONGODB_URI = match ? match[1].trim() : "mongodb://127.0.0.1:27017/hrm";

console.log("Connecting to MongoDB at:", MONGODB_URI);

async function clean() {
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB.");

    // 1. Resolve Single Tenant Organization
    let org = await Institute.findOne({ status: "active" });
    if (!org) {
        org = await Institute.findOne();
    }
    if (!org) {
        org = await Institute.create({
            name: "Quantech Infosystem LLP",
            code: "QIS",
            status: "active",
            isActive: true,
            type: "corporate",
            contactPhone: "+91 98765 43210",
            address: "Tech Park, Suite 400"
        });
    } else {
        org.name = "Quantech Infosystem LLP";
        org.code = "QIS";
        org.status = "active";
        org.isActive = true;
        await org.save();
    }
    // Delete any other duplicate/legacy institute records
    await Institute.deleteMany({ _id: { $ne: org._id } });
    const orgId = org._id;

    // 2. Ensure Super Admin Account
    const hashedPassword = await bcrypt.hash("admin123", 10);
    let admin = await User.findOne({ email: "admin@hrm.local" });
    if (!admin) {
        admin = await User.create({
            institute: orgId,
            email: "admin@hrm.local",
            password: hashedPassword,
            role: "super_admin",
            name: "HR Administrator",
            profile: {
                firstName: "Angela",
                lastName: "L.",
                phone: "+91 98765 00001",
                avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
            },
            status: "active"
        });
        console.log("Super Admin created:", admin.email);
    } else {
        admin.institute = orgId;
        admin.role = "super_admin";
        admin.password = hashedPassword;
        await admin.save();
        console.log("Super Admin updated & pointed to org:", admin.email);
    }

    // 2.1 Ensure Default HR Settings
    let settings = await HRSettings.findOne({ institute: orgId });
    if (!settings) {
        settings = await HRSettings.create({
            institute: orgId,
            workingHoursPerDay: 9,
            graceTimeMinutes: 15,
            halfDayThresholdHours: 4.5,
            overtimeThresholdHours: 9.5,
            biometricSecretKey: "qis_biometric_key_2026",
            autoMarkAbsentAfterHours: 12,
            allowedIpAddresses: [],
            requireFaceVerification: false
        });
        console.log("Default HR Settings initialized.");
    }

    // 3. WIPE ALL DUMMY WORK & MASTER DATA UNCONDITIONALLY
    const deletedStaff = await User.deleteMany({
        email: { $ne: "admin@hrm.local" }
    });
    const deletedDepts = await Department.deleteMany({});
    const deletedDesigs = await Designation.deleteMany({});
    const deletedComponents = await SalaryComponent.deleteMany({});
    const deletedLeaveTypes = await LeaveType.deleteMany({});
    const deletedAttendance = await StaffAttendance.deleteMany({});
    const deletedLeaves = await LeaveRequest.deleteMany({});
    const deletedPayslips = await Payslip.deleteMany({});
    if (AuditLog) {
        await AuditLog.deleteMany({});
    }

    // Drop legacy IMS collections if they exist to keep DB pure HRM
    const legacyCollections = [
        "courses", "batches", "exams", "fees", "attendances", "academicsessions",
        "memberships", "drivers", "conversations", "batchsyllabusprogresses",
        "hostelrooms", "offlineexams", "hostelblocks", "collectors",
        "idcardtemplates", "timetables", "certificatetemplates", "voicecalllogs",
        "practicesessions", "enquiries", "certificates", "coursebundles", "notices",
        "librarytransactions", "messages", "submissions", "mousubmissions",
        "books", "examsubmissions", "subjects", "collectortransfers",
        "transportroutes", "transportfees", "transportfeepresets", "materials",
        "pdfmeidcardtemplates", "events", "hostelallotments", "feepresets",
        "pdfmestudentidcards", "librarysettings", "mastersubjects", "questions",
        "websiteconfigs", "sharedlinks", "bookcopies", "vehicles",
        "studentaccesstransactions", "websitepages", "admissionapplications",
        "offlineexamresults", "studentidcards"
    ];
    for (const col of legacyCollections) {
        try {
            await mongoose.connection.db.dropCollection(col);
        } catch (_) {}
    }

    console.log(`\n========================================`);
    console.log(`TRUE CLEAN SLATE APPLIED FOR ${org.name}`);
    console.log(`========================================`);
    console.log(`- Removed ${deletedStaff.deletedCount} employee records`);
    console.log(`- Removed ${deletedDepts.deletedCount} departments`);
    console.log(`- Removed ${deletedDesigs.deletedCount} designations`);
    console.log(`- Removed ${deletedComponents.deletedCount} salary components`);
    console.log(`- Removed ${deletedLeaveTypes.deletedCount} leave types`);
    console.log(`- Removed ${deletedAttendance.deletedCount} attendance logs`);
    console.log(`- Removed ${deletedLeaves.deletedCount} leave requests`);
    console.log(`- Removed ${deletedPayslips.deletedCount} payslips`);
    console.log(`\nActive State:`);
    console.log(`- Organization: ${org.name} (${orgId})`);
    console.log(`- Admin Account: admin@hrm.local / admin123`);
    console.log(`- All Masters & Records: 0`);
    console.log(`========================================\n`);

    await mongoose.disconnect();
}

clean().catch((err) => {
    console.error("Clean slate script error:", err);
    process.exit(1);
});
