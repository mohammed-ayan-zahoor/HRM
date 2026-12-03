import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import Institute from "../models/Institute.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import Designation from "../models/Designation.js";
import LeaveType from "../models/LeaveType.js";
import LeaveRequest from "../models/LeaveRequest.js";
import SalaryComponent from "../models/SalaryComponent.js";
import StaffAttendance from "../models/StaffAttendance.js";
import HRSettings from "../models/HRSettings.js";
import fs from "fs";

// Load MONGODB_URI from .env.local
const envFile = fs.readFileSync(".env.local", "utf8");
const match = envFile.match(/MONGODB_URI=(.+)/);
const MONGODB_URI = match ? match[1].trim() : "mongodb://127.0.0.1:27017/hrm";

console.log("Connecting to MongoDB at:", MONGODB_URI);

async function seed() {
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB successfully.");

    // 1. Single Tenant Organization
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
        console.log("Created Single Tenant Organization:", org.name);
    } else {
        org.name = "Quantech Infosystem LLP";
        org.code = "QIS";
        org.status = "active";
        org.isActive = true;
        await org.save();
        console.log("Using Single Tenant Organization:", org.name);
    }
    await Institute.deleteMany({ _id: { $ne: org._id } });
    const orgId = org._id;

    // 2. Default HR Settings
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
        console.log("Created Default HR Settings.");
    }

    // 3. Departments
    const deptData = [
        { name: "Product Design", code: "DES", shiftTimings: { startTime: "09:30", endTime: "18:30" } },
        { name: "Engineering", code: "ENG", shiftTimings: { startTime: "09:30", endTime: "18:30" } },
        { name: "Sales & Marketing", code: "MKT", shiftTimings: { startTime: "10:00", endTime: "19:00" } },
        { name: "Human Resources", code: "HR", shiftTimings: { startTime: "09:00", endTime: "18:00" } },
        { name: "Operations", code: "OPS", shiftTimings: { startTime: "09:00", endTime: "18:00" } },
    ];

    const departments = {};
    for (const d of deptData) {
        let dept = await Department.findOne({ institute: orgId, code: d.code, deletedAt: null });
        if (!dept) {
            dept = await Department.create({ institute: orgId, ...d });
        }
        departments[d.name] = dept;
    }
    console.log("Departments seeded.");

    // 4. Designations
    const desigData = [
        { name: "UX/UI Designer" },
        { name: "Full Stack Developer" },
        { name: "Frontend Engineer" },
        { name: "DevOps Engineer" },
        { name: "QA Lead" },
        { name: "Sales Manager" },
        { name: "Business Developer" },
        { name: "Graphic Designer" },
        { name: "HR Manager" },
    ];

    const designations = {};
    for (const d of desigData) {
        let desig = await Designation.findOne({ institute: orgId, name: d.name, deletedAt: null });
        if (!desig) {
            desig = await Designation.create({ institute: orgId, name: d.name, isActive: true });
        }
        designations[d.name] = desig;
    }
    console.log("Designations seeded.");

    // 5. Leave Types
    const leaveData = [
        { name: "Casual Leave", code: "CL", defaultDaysPerYear: 12, isPaid: true, allowCarryForward: false },
        { name: "Sick Leave", code: "SL", defaultDaysPerYear: 10, isPaid: true, allowCarryForward: false },
        { name: "Paid Leave", code: "PL", defaultDaysPerYear: 15, isPaid: true, allowCarryForward: true, maxCarryForwardDays: 10 },
    ];

    const leaveTypes = {};
    for (const l of leaveData) {
        let lt = await LeaveType.findOne({ institute: orgId, code: l.code, deletedAt: null });
        if (!lt) {
            lt = await LeaveType.create({ institute: orgId, ...l });
        }
        leaveTypes[l.code] = lt;
    }
    console.log("Leave types seeded.");

    // 6. Salary Components
    const compData = [
        { name: "Basic Salary", type: "earning", calculationType: "flat", defaultValue: 30000, isStatutory: true },
        { name: "House Rent Allowance", type: "earning", calculationType: "percentage", percentageBasis: "basic", defaultValue: 40, isStatutory: false },
        { name: "Special Allowance", type: "earning", calculationType: "flat", defaultValue: 8000, isStatutory: false },
        { name: "Provident Fund", type: "deduction", calculationType: "percentage", percentageBasis: "basic", defaultValue: 12, isStatutory: true },
        { name: "Professional Tax", type: "deduction", calculationType: "flat", defaultValue: 200, isStatutory: true },
    ];

    const salaryComponents = {};
    for (const c of compData) {
        let sc = await SalaryComponent.findOne({ institute: orgId, name: c.name, deletedAt: null });
        if (!sc) {
            sc = await SalaryComponent.create({ institute: orgId, ...c });
        }
        salaryComponents[c.name] = sc;
    }
    console.log("Salary components seeded.");

    // 7. Admin User
    const defaultPasswordHash = await bcrypt.hash("admin123", 10);
    let admin = await User.findOne({ email: "admin@hrm.local", deletedAt: null });
    if (!admin) {
        admin = await User.create({
            institute: orgId,
            email: "admin@hrm.local",
            passwordHash: defaultPasswordHash,
            role: "super_admin",
            allowLogin: true,
            enrollmentNumber: "EMP-001",
            profile: {
                firstName: "Angela",
                lastName: "L.",
                phone: "+91 98765 00001",
                gender: "Female",
                avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150"
            },
            department: departments["Human Resources"]._id,
            hrDetails: {
                designation: designations["HR Manager"]._id,
                basicSalary: 65000,
                joiningDate: new Date("2024-01-15"),
                biometricId: "1001"
            }
        });
        console.log("Created Admin User: admin@hrm.local (Password: admin123)");
    }

    // 8. Employees
    const initialStaff = [
        {
            firstName: "Nahid",
            lastName: "Hasan",
            email: "nahid@gmail.com",
            phone: "+91 98765 11001",
            gender: "Male",
            avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
            role: "staff",
            deptName: "Product Design",
            desigName: "UX/UI Designer",
            empId: "EMP-002",
            biometricId: "1002",
            basicSalary: 55000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Lizay",
            lastName: "Kion",
            email: "kion65@gmail.com",
            phone: "+91 98765 11002",
            gender: "Female",
            avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
            role: "staff",
            deptName: "Sales & Marketing",
            desigName: "Sales Manager",
            empId: "EMP-003",
            biometricId: "1003",
            basicSalary: 60000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Husaain",
            lastName: "Khan",
            email: "husaain89@gmail.com",
            phone: "+91 98765 11003",
            gender: "Male",
            avatar: "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150",
            role: "staff",
            deptName: "Engineering",
            desigName: "Full Stack Developer",
            empId: "EMP-004",
            biometricId: "1004",
            basicSalary: 75000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Henry",
            lastName: "Ken",
            email: "henry.ken@gmail.com",
            phone: "+91 98765 11004",
            gender: "Male",
            avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
            role: "staff",
            deptName: "Engineering",
            desigName: "DevOps Engineer",
            empId: "EMP-005",
            biometricId: "1005",
            basicSalary: 70000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Hiba",
            lastName: "Kiani",
            email: "kiani3hiba@gmail.com",
            phone: "+91 98765 11005",
            gender: "Female",
            avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
            role: "staff",
            deptName: "Product Design",
            desigName: "Graphic Designer",
            empId: "EMP-006",
            biometricId: "1006",
            basicSalary: 45000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Maheen",
            lastName: "",
            email: "maheen.34@gmail.com",
            phone: "+91 98765 11006",
            gender: "Female",
            avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
            role: "staff",
            deptName: "Sales & Marketing",
            desigName: "Business Developer",
            empId: "EMP-007",
            biometricId: "1007",
            basicSalary: 48000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Abdullah",
            lastName: "",
            email: "abdullah90@gmail.com",
            phone: "+91 98765 11007",
            gender: "Male",
            avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
            role: "staff",
            deptName: "Engineering",
            desigName: "Frontend Engineer",
            empId: "EMP-008",
            biometricId: "1008",
            basicSalary: 62000,
            joiningDate: new Date("2024-03-17")
        },
        {
            firstName: "Sidra",
            lastName: "Qayum",
            email: "qayum.sidra@gmail.com",
            phone: "+91 98765 11008",
            gender: "Female",
            avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150",
            role: "staff",
            deptName: "Engineering",
            desigName: "QA Lead",
            empId: "EMP-009",
            biometricId: "1009",
            basicSalary: 52000,
            joiningDate: new Date("2024-03-17")
        }
    ];

    const staffDocs = [];
    for (const s of initialStaff) {
        let emp = await User.findOne({ email: s.email, deletedAt: null });
        if (!emp) {
            emp = await User.create({
                institute: orgId,
                email: s.email,
                passwordHash: defaultPasswordHash,
                role: s.role,
                allowLogin: true,
                enrollmentNumber: s.empId,
                profile: {
                    firstName: s.firstName,
                    lastName: s.lastName,
                    phone: s.phone,
                    gender: s.gender,
                    avatar: s.avatar
                },
                department: departments[s.deptName]?._id,
                hrDetails: {
                    designation: designations[s.desigName]?._id,
                    basicSalary: s.basicSalary,
                    joiningDate: s.joiningDate,
                    biometricId: s.biometricId,
                    panNumber: "ABCDE1234F",
                    bankDetails: {
                        accountName: `${s.firstName} ${s.lastName}`.trim(),
                        accountNumber: "9876543210123",
                        bankName: "HDFC Bank",
                        ifscCode: "HDFC0001234",
                        branch: "Main Branch"
                    },
                    earnings: [
                        { component: salaryComponents["House Rent Allowance"]._id, amount: Math.round(s.basicSalary * 0.4) },
                        { component: salaryComponents["Special Allowance"]._id, amount: 5000 }
                    ],
                    deductions: [
                        { component: salaryComponents["Provident Fund"]._id, amount: Math.round(s.basicSalary * 0.12) },
                        { component: salaryComponents["Professional Tax"]._id, amount: 200 }
                    ],
                    leaveBalances: [
                        { leaveType: leaveTypes["CL"]._id, allowedDays: 12, takenDays: 2 },
                        { leaveType: leaveTypes["SL"]._id, allowedDays: 10, takenDays: 1 },
                        { leaveType: leaveTypes["PL"]._id, allowedDays: 15, takenDays: 0 }
                    ]
                }
            });
            console.log(`Created employee: ${s.firstName} ${s.lastName}`);
        }
        staffDocs.push(emp);
    }

    // 9. Sample Attendance Records for Today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < staffDocs.length; i++) {
        const emp = staffDocs[i];
        let att = await StaffAttendance.findOne({ institute: orgId, staff: emp._id, date: today });
        if (!att) {
            const inTime = new Date(today);
            inTime.setHours(9, 15 + (i * 3), 0);
            const status = i === 1 ? "on_leave" : (i === 4 ? "half_day" : "present");

            att = await StaffAttendance.create({
                institute: orgId,
                staff: emp._id,
                date: today,
                status: status,
                inTime: status !== "on_leave" ? inTime : null,
                outTime: null,
                workingHours: status === "present" ? 8.5 : (status === "half_day" ? 4.0 : 0),
                isLate: i > 2,
                lateMinutes: i > 2 ? 15 : 0,
                verificationMode: "fingerprint"
            });
        }
    }
    console.log("Attendance records seeded.");

    // 10. Sample Leave Requests
    let sampleLeave = await LeaveRequest.findOne({ institute: orgId, user: staffDocs[1]._id });
    if (!sampleLeave) {
        sampleLeave = await LeaveRequest.create({
            institute: orgId,
            user: staffDocs[1]._id,
            leaveType: leaveTypes["CL"]._id,
            startDate: new Date(today),
            endDate: new Date(today.getTime() + 86400000),
            reason: "Personal family function",
            status: "PENDING",
            appliedAt: new Date()
        });
        console.log("Sample leave request created.");
    }

    console.log("\n=================================");
    console.log("SEED COMPLETED SUCCESSFULLY!");
    console.log("Admin Email: admin@hrm.local");
    console.log("Admin Password: admin123");
    console.log("Total Employees:", staffDocs.length);
    console.log("=================================\n");

    await mongoose.disconnect();
    process.exit(0);
}

seed().catch(err => {
    console.error("Seed failed:", err);
    process.exit(1);
});
