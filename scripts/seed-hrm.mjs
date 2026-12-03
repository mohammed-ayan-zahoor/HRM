import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

// Load .env.local if MONGODB_URI isn't already set
if (!process.env.MONGODB_URI) {
  const envPath = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  }
}

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ims-v2";

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;

  // 1. Organization
  let org = await db.collection("institutes").findOne({ status: "active" });
  if (!org) {
    const res = await db.collection("institutes").insertOne({
      name: "Valueans",
      code: "VAL",
      status: "active",
      isActive: true,
      type: "corporate",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    org = { _id: res.insertedId };
  }
  const instituteId = org._id;

  // 2. Admin user
  const adminHash = await bcrypt.hash("admin123", 10);
  await db.collection("users").updateOne(
    { email: "admin@hrm.local" },
    {
      $setOnInsert: {
        institute: instituteId,
        email: "admin@hrm.local",
        passwordHash: adminHash,
        role: "super_admin",
        isActive: true,
        deletedAt: null,
        profile: { firstName: "Angela", lastName: "L." },
        createdAt: new Date(),
      },
      $set: { updatedAt: new Date() },
    },
    { upsert: true }
  );
  const adminDoc = await db.collection("users").findOne({ email: "admin@hrm.local" });

  // 3. Departments
  const upsertDept = async (name, code, shiftStart, shiftEnd) => {
    await db.collection("departments").updateOne(
      { institute: instituteId, code, deletedAt: null },
      {
        $setOnInsert: { institute: instituteId, code, deletedAt: null, createdAt: new Date() },
        $set: {
          name,
          isActive: true,
          shiftTimings: { useCustomShift: true, shiftStart, shiftEnd, checkInGraceMins: 15 },
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
    return db.collection("departments").findOne({ institute: instituteId, code, deletedAt: null });
  };
  const engDept = await upsertDept("Engineering", "ENG", "09:30", "18:30");
  const opsDept = await upsertDept("Operations", "OPS", "09:00", "18:00");

  // 4. Designations
  const upsertDesig = async (name, departmentId) => {
    await db.collection("designations").updateOne(
      { institute: instituteId, name, deletedAt: null },
      {
        $setOnInsert: { institute: instituteId, name, deletedAt: null, createdAt: new Date() },
        $set: { department: departmentId, isActive: true, updatedAt: new Date() },
      },
      { upsert: true }
    );
    return db.collection("designations").findOne({ institute: instituteId, name, deletedAt: null });
  };
  const sweDesig = await upsertDesig("Software Engineer", engDept._id);
  const qaDesig = await upsertDesig("QA Analyst", engDept._id);
  const opsDesig = await upsertDesig("Operations Lead", opsDept._id);

  // 5. Leave Types
  const upsertLT = async (name, code, maxDaysPerYear) => {
    await db.collection("leavetypes").updateOne(
      { institute: instituteId, code, deletedAt: null },
      {
        $setOnInsert: { institute: instituteId, code, deletedAt: null, createdAt: new Date() },
        $set: { name, maxDaysPerYear, isActive: true, updatedAt: new Date() },
      },
      { upsert: true }
    );
  };
  await upsertLT("Casual Leave", "CL", 12);
  await upsertLT("Sick Leave", "SL", 8);

  // 6. Salary Components (3 master items)
  const upsertComp = async (name, type, calculationType, defaultValue) => {
    await db.collection("salarycomponents").updateOne(
      { institute: instituteId, name, type },
      {
        $setOnInsert: { institute: instituteId, name, type, createdAt: new Date() },
        $set: {
          calculationType,
          percentageBasis: "basic",
          defaultValue,
          recurrence: "recurring",
          isTaxable: true,
          proratable: true,
          includeInPFWage: false,
          includeInESIWage: false,
          appliesTo: { scope: "all", departmentIds: [], employeeIds: [] },
          isActive: true,
          deletedAt: null,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
    return db.collection("salarycomponents").findOne({ institute: instituteId, name, type });
  };
  const hraComp = await upsertComp("HRA", "earning", "percentage", 40);
  const travelComp = await upsertComp("Travel Allowance", "earning", "flat", 2000);
  const pfComp = await upsertComp("PF Contribution", "deduction", "percentage", 12);

  // 7. 6 Seed Employees (S1..S6)
  const staffHash = await bcrypt.hash("staff123", 10);
  const hireDate = new Date("2026-11-01T00:00:00.000+05:30");

  const seedStaff = [
    {
      key: "S1",
      email: "rahul.verma@hrm.local",
      firstName: "Rahul",
      lastName: "Verma",
      phone: "9876543210",
      department: engDept._id,
      designation: sweDesig._id,
      biometricId: "1043",
      basicSalary: 50000,
      panNumber: "ABCDE1234F",
      uanNumber: "100123456789",
      esiNumber: "",
      bankDetails: {
        accountName: "Rahul Verma",
        bankName: "HDFC Bank",
        accountNumber: "50100234567890",
        ifscCode: "HDFC0001234",
        branch: "Indiranagar",
      },
      earnings: [],
      deductions: [],
      deletedAt: null,
      isActive: true,
    },
    {
      key: "S2",
      email: "meera.nair@hrm.local",
      firstName: "Meera",
      lastName: "Nair",
      phone: "9876543211",
      department: opsDept._id,
      designation: opsDesig._id,
      biometricId: "1044",
      basicSalary: 30000,
      panNumber: "",
      uanNumber: "",
      esiNumber: "",
      bankDetails: {
        accountName: "Meera Nair",
        bankName: "ICICI Bank",
        accountNumber: "000401234567",
        ifscCode: "ICIC0000004",
        branch: "MG Road",
      },
      earnings: [],
      deductions: [],
      deletedAt: null,
      isActive: true,
    },
    {
      key: "S3",
      email: "priya.sharma@hrm.local",
      firstName: "Priya",
      lastName: "Sharma",
      phone: "9876543212",
      department: engDept._id,
      designation: qaDesig._id,
      biometricId: "1042",
      basicSalary: 40000,
      panNumber: "FGHIJ5678K",
      uanNumber: "100987654321",
      esiNumber: "",
      bankDetails: {
        accountName: "Priya Sharma",
        bankName: "SBI",
        accountNumber: "30123456789",
        ifscCode: "SBIN0001234",
        branch: "Koramangala",
      },
      earnings: [{ component: hraComp._id, amount: 20000 }],
      deductions: [{ component: pfComp._id, amount: 1800 }],
      deletedAt: null,
      isActive: true,
    },
    {
      key: "S4",
      email: "kiran.das@hrm.local",
      firstName: "Kiran",
      lastName: "Das",
      phone: "9876543213",
      department: opsDept._id,
      designation: opsDesig._id,
      biometricId: "1045",
      basicSalary: 18000,
      panNumber: "KLMNO4321P",
      uanNumber: "100112233445",
      esiNumber: "31001234560001001",
      bankDetails: {
        accountName: "Kiran Das",
        bankName: "Axis Bank",
        accountNumber: "918010023456789",
        ifscCode: "UTIB0000123",
        branch: "HSR Layout",
      },
      earnings: [],
      deductions: [],
      deletedAt: null,
      isActive: true,
    },
    {
      key: "S5",
      email: "vikram.rao@hrm.local",
      firstName: "Vikram",
      lastName: "Rao",
      phone: "9876543214",
      department: engDept._id,
      designation: sweDesig._id,
      biometricId: "1046",
      basicSalary: 35000,
      panNumber: "PQRST9876M",
      uanNumber: "",
      esiNumber: "",
      bankDetails: {
        accountName: "Vikram Rao",
        bankName: "Kotak Bank",
        accountNumber: "1122334455",
        ifscCode: "KKBK0000456",
        branch: "Whitefield",
      },
      earnings: [],
      deductions: [],
      deletedAt: new Date("2026-11-20T00:00:00.000+05:30"),
      isActive: false,
    },
    {
      key: "S6",
      email: "anita.roy@hrm.local",
      firstName: "Anita",
      lastName: "Roy",
      phone: "9876543215",
      department: engDept._id,
      designation: qaDesig._id,
      biometricId: "1047",
      basicSalary: 25000,
      panNumber: "",
      uanNumber: "",
      esiNumber: "",
      bankDetails: { accountName: "", bankName: "", accountNumber: "", ifscCode: "", branch: "" },
      earnings: [],
      deductions: [],
      deletedAt: null,
      isActive: true,
    },
  ];

  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const todayMidnight = new Date(`${todayStr}T00:00:00.000+05:30`);

  for (const s of seedStaff) {
    await db.collection("users").updateOne(
      { email: s.email },
      {
        $setOnInsert: {
          institute: instituteId,
          email: s.email,
          createdAt: new Date(),
        },
        $set: {
          passwordHash: staffHash,
          role: "staff",
          isActive: s.isActive,
          deletedAt: s.deletedAt,
          department: s.department,
          profile: {
            firstName: s.firstName,
            lastName: s.lastName,
            phone: s.phone,
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${s.email}`,
          },
          hrDetails: {
            designation: s.designation,
            joiningDate: hireDate,
            basicSalary: s.basicSalary,
            biometricId: s.biometricId,
            panNumber: s.panNumber,
            uanNumber: s.uanNumber,
            esiNumber: s.esiNumber,
            bankDetails: s.bankDetails,
            earnings: s.earnings,
            deductions: s.deductions,
          },
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
    const userDoc = await db.collection("users").findOne({ email: s.email });

    if (!s.deletedAt) {
      await db.collection("staffattendances").updateOne(
        { institute: instituteId, staff: userDoc._id, date: todayMidnight },
        {
          $setOnInsert: { institute: instituteId, staff: userDoc._id, date: todayMidnight, createdAt: new Date() },
          $set: {
            status: s.key === "S1" ? "late" : "present",
            checkInTime: s.key === "S1" ? "10:15" : "09:20",
            checkOutTime: "18:30",
            lateMinutes: s.key === "S1" ? 45 : 0,
            markedBy: adminDoc._id,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } else {
      // Historical record + payslip for S5 archived employee
      const histDate = new Date("2026-11-10T00:00:00.000+05:30");
      await db.collection("staffattendances").updateOne(
        { institute: instituteId, staff: userDoc._id, date: histDate },
        {
          $setOnInsert: { institute: instituteId, staff: userDoc._id, date: histDate, createdAt: new Date() },
          $set: { status: "present", checkInTime: "09:15", checkOutTime: "18:15", markedBy: adminDoc._id, updatedAt: new Date() },
        },
        { upsert: true }
      );
      await db.collection("payslips").updateOne(
        { institute: instituteId, staff: userDoc._id, month: 10, year: 2026 },
        {
          $setOnInsert: {
            institute: instituteId,
            staff: userDoc._id,
            month: 10,
            year: 2026,
            basicSalary: 35000,
            earnings: [
              { componentName: "HRA", amount: 14000 },
              { componentName: "Travel Allowance", amount: 2000 },
            ],
            deductions: [{ componentName: "PF Contribution", amount: 4200 }],
            netSalary: 46800,
            paymentStatus: "paid",
            paymentDate: new Date("2026-10-31T00:00:00.000+05:30"),
            paymentMode: "Bank Transfer",
            generatedBy: adminDoc._id,
            createdAt: new Date(),
          },
          $set: { updatedAt: new Date() },
        },
        { upsert: true }
      );
    }
  }

  // Phase 4 idempotent backfill for existing SalaryComponents & Staff overrides/statutory
  await db.collection("salarycomponents").updateMany(
    { institute: instituteId, "appliesTo.scope": { $exists: false } },
    {
      $set: {
        isTaxable: true,
        proratable: true,
        includeInPFWage: false,
        includeInESIWage: false,
        appliesTo: { scope: "all", departmentIds: [], employeeIds: [] },
      },
    }
  );
  const staffDocs = await db
    .collection("users")
    .find({ institute: instituteId, role: "staff" })
    .toArray();
  for (const u of staffDocs) {
    const hr = u.hrDetails || {};
    const patch = {};
    if (!hr.statutory) {
      patch["hrDetails.statutory"] = {
        pfApplicable: true,
        esiApplicable: true,
        ptApplicable: true,
        tdsApplicable: false,
        tdsAmount: 0,
      };
    }
    if (Array.isArray(hr.earnings) && hr.earnings.some((e) => !e.mode)) {
      patch["hrDetails.earnings"] = hr.earnings.map((e) => ({ mode: "flat", ...e }));
    }
    if (Array.isArray(hr.deductions) && hr.deductions.some((d) => !d.mode)) {
      patch["hrDetails.deductions"] = hr.deductions.map((d) => ({ mode: "flat", ...d }));
    }
    if (!hr.employmentType) patch["hrDetails.employmentType"] = "full_time";
    if (!hr.employmentStatus) patch["hrDetails.employmentStatus"] = u.deletedAt ? "archived" : "active";
    if (!u.employeeCode) {
      const counterRes = await db.collection("counters").findOneAndUpdate(
        { _id: `emp_code_${instituteId}` },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: "after" }
      );
      const seq = counterRes?.seq ?? counterRes?.value?.seq ?? 1;
      patch.employeeCode = `EMP-${String(seq).padStart(4, "0")}`;
    }
    if (Object.keys(patch).length > 0) {
      await db.collection("users").updateOne({ _id: u._id }, { $set: patch });
    }
  }

  const activeCount = await db.collection("users").countDocuments({
    institute: instituteId,
    role: "staff",
    deletedAt: null,
  });
  const compCount = await db.collection("salarycomponents").countDocuments({ institute: instituteId, deletedAt: null });
  console.log(`SEED COMPLETE: ${activeCount} active staff, 1 archived (S5), ${compCount} salary components.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
