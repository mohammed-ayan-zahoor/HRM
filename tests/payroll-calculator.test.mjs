import assert from "node:assert";
import { calculatePayroll } from "../lib/payroll/calculate.js";

const MASTER = [
  { _id: "c_hra", name: "HRA", type: "earning", calculationType: "percentage", percentageBasis: "basic", defaultValue: 40, recurrence: "recurring", proratable: true, isActive: true },
  { _id: "c_trv", name: "Travel Allowance", type: "earning", calculationType: "flat", percentageBasis: "basic", defaultValue: 2000, recurrence: "recurring", proratable: true, isActive: true },
  { _id: "c_pf", name: "PF Contribution", type: "deduction", calculationType: "percentage", percentageBasis: "basic", defaultValue: 12, recurrence: "recurring", proratable: false, isActive: true },
];

const cases = [
  {
    name: "1. Full month (S1: Basic 50,000, no absences)",
    run: () => calculatePayroll({ employee: { basicSalary: 50000 }, month: 11, year: 2026, components: MASTER }),
    check: (r) => {
      assert.strictEqual(r.basicSalary, 50000);
      assert.strictEqual(r.grossEarnings, 72000); // 50k + 20k + 2k
      assert.strictEqual(r.totalDeductions, 6000); // 12% of 50k
      assert.strictEqual(r.netSalary, 66000);
    },
  },
  {
    name: "2. B2 Base salary only (S2: Basic 30,000)",
    run: () => calculatePayroll({ employee: { basicSalary: 30000 }, month: 11, year: 2026, components: MASTER }),
    check: (r) => {
      assert.strictEqual(r.grossEarnings, 44000); // 30k + 12k + 2k
      assert.strictEqual(r.totalDeductions, 3600);
      assert.strictEqual(r.netSalary, 40400);
    },
  },
  {
    name: "3. B3 Overrides replace master (S3: Basic 40,000, HRA=20,000, PF=1,800)",
    run: () =>
      calculatePayroll({
        employee: {
          basicSalary: 40000,
          earnings: [{ component: { _id: "c_hra", name: "HRA" }, amount: 20000 }],
          deductions: [{ component: { _id: "c_pf", name: "PF Contribution" }, amount: 1800 }],
        },
        month: 11,
        year: 2026,
        components: MASTER,
      }),
    check: (r) => {
      assert.strictEqual(r.earnings.filter((e) => e.componentName === "HRA").length, 1);
      assert.strictEqual(r.grossEarnings, 62000); // 40k + 20k + 2k
      assert.strictEqual(r.totalDeductions, 1800);
      assert.strictEqual(r.netSalary, 60200);
    },
  },
  {
    name: "4. B4 Zero-override excludes master component",
    run: () =>
      calculatePayroll({
        employee: {
          basicSalary: 40000,
          earnings: [{ component: { _id: "c_trv", name: "Travel Allowance" }, amount: 0 }],
        },
        month: 11,
        year: 2026,
        components: MASTER,
      }),
    check: (r) => {
      assert.strictEqual(r.earnings.find((e) => e.componentName === "Travel Allowance").amount, 0);
      assert.strictEqual(r.grossEarnings, 56000); // 40k + 16k + 0
    },
  },
  {
    name: "5. 2 absent days prorate Basic, HRA, and Travel Allowance by 28/30",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: MASTER,
        attendanceLogs: [
          { date: "2026-11-05", status: "absent" },
          { date: "2026-11-06", status: "absent" },
        ],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 2);
      assert.strictEqual(r.basicSalary, 28000);
      assert.strictEqual(r.earnings.find((e) => e.componentName === "HRA").amount, 11200);
      assert.strictEqual(r.earnings.find((e) => e.componentName === "Travel Allowance").amount, 1867);
    },
  },
  {
    name: "6. Half day counts 0.5 unpaid",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        attendanceLogs: [{ date: "2026-11-10", status: "half_day" }],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 0.5);
      assert.strictEqual(r.basicSalary, 29500);
    },
  },
  {
    name: "7. Late status counts as present (not penalized as unpaid)",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        attendanceLogs: [{ date: "2026-11-10", status: "late", lateMinutes: 10 }],
      }),
    check: (r) => {
      assert.strictEqual(r.attendanceSummary.present, 1);
      assert.strictEqual(r.unpaidDays, 0);
      assert.strictEqual(r.basicSalary, 30000);
    },
  },
  {
    name: "8. Joined mid-month (Nov 16 -> 15/30 days)",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000, joiningDate: "2026-11-16" },
        month: 11,
        year: 2026,
        components: [],
      }),
    check: (r) => {
      assert.strictEqual(r.paidDays, 15);
      assert.strictEqual(r.basicSalary, 15000);
    },
  },
  {
    name: "9. Exited mid-month (Nov 15 -> 15/30 days)",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000, exitDate: "2026-11-15" },
        month: 11,
        year: 2026,
        components: [],
      }),
    check: (r) => {
      assert.strictEqual(r.paidDays, 15);
      assert.strictEqual(r.basicSalary, 15000);
    },
  },
  {
    name: "10. Paid leave does not reduce salary",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        attendanceLogs: [{ date: "2026-11-12", status: "on_leave" }],
        leaveRequests: [{ status: "APPROVED", startDate: "2026-11-12", endDate: "2026-11-12", leaveType: { isPaid: true } }],
      }),
    check: (r) => {
      assert.strictEqual(r.attendanceSummary.onLeave, 1);
      assert.strictEqual(r.unpaidDays, 0);
      assert.strictEqual(r.basicSalary, 30000);
    },
  },
  {
    name: "11. Unpaid leave (isPaid: false) reduces paidDays",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        attendanceLogs: [
          { date: "2026-11-12", status: "on_leave" },
          { date: "2026-11-13", status: "on_leave" },
          { date: "2026-11-14", status: "on_leave" },
        ],
        leaveRequests: [{ status: "APPROVED", startDate: "2026-11-12", endDate: "2026-11-14", leaveType: { isPaid: false } }],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 3);
      assert.strictEqual(r.basicSalary, 27000);
    },
  },
  {
    name: "12. Holiday & Sunday weekly off (even if marked absent without punch) are paid",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        holidays: ["2026-11-01", "2026-11-14"],
        attendanceLogs: [{ date: "2026-11-14", status: "absent" }],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 0);
      assert.strictEqual(r.basicSalary, 30000);
    },
  },
  {
    name: "13. proratable: false flat earning is NOT reduced by absences",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [{ _id: "f1", name: "Fixed Bonus", type: "earning", calculationType: "flat", defaultValue: 3000, proratable: false }],
        attendanceLogs: [{ date: "2026-11-05", status: "absent" }],
      }),
    check: (r) => {
      assert.strictEqual(r.earnings[0].amount, 3000);
    },
  },
  {
    name: "14. LOP waived when attendanceDeductionEnabled is false",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        settings: { attendanceDeductionEnabled: false },
        components: [],
        attendanceLogs: [{ date: "2026-11-05", status: "absent" }],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 0);
      assert.strictEqual(r.basicSalary, 30000);
    },
  },
  {
    name: "15. percentageBasis: gross deduction",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 10000 },
        month: 11,
        year: 2026,
        components: [
          { _id: "e1", name: "HRA", type: "earning", calculationType: "flat", defaultValue: 5000 },
          { _id: "d1", name: "Gross Ded", type: "deduction", calculationType: "percentage", percentageBasis: "gross", defaultValue: 10 },
        ],
      }),
    check: (r) => {
      assert.strictEqual(r.grossEarnings, 15000);
      assert.strictEqual(r.totalDeductions, 1500);
    },
  },
  {
    name: "16. daysBasis: fixed_26 with 2 absences",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 26000 },
        month: 11,
        year: 2026,
        settings: { daysBasis: "fixed_26" },
        components: [],
        attendanceLogs: [
          { date: "2026-11-05", status: "absent" },
          { date: "2026-11-06", status: "absent" },
        ],
      }),
    check: (r) => {
      assert.strictEqual(r.payableDays, 26);
      assert.strictEqual(r.paidDays, 24);
      assert.strictEqual(r.basicSalary, 24000);
    },
  },
  {
    name: "17. Rounding modes (floor vs ceil)",
    run: () => ({
      fl: calculatePayroll({
        employee: { basicSalary: 10000 },
        month: 11,
        year: 2026,
        settings: { rounding: "floor" },
        components: [],
        attendanceLogs: [{ date: "2026-11-05", status: "absent" }],
      }),
      ce: calculatePayroll({
        employee: { basicSalary: 10000 },
        month: 11,
        year: 2026,
        settings: { rounding: "ceil" },
        components: [],
        attendanceLogs: [{ date: "2026-11-05", status: "absent" }],
      }),
    }),
    check: ({ fl, ce }) => {
      assert.strictEqual(fl.basicSalary, 9666);
      assert.strictEqual(ce.basicSalary, 9667);
    },
  },
  {
    name: "18. Overtime & timing penalty calculation",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        settings: {
          overtimeEnabled: true,
          overtimeBufferMins: 30,
          overtimeRatePerHour: 200,
          deductionRatePerHour: 100,
          checkInGraceMins: 15,
        },
        components: [],
        attendanceLogs: [{ date: "2026-11-10", status: "late", lateMinutes: 45, overtimeMinutes: 150 }],
      }),
    check: (r) => {
      assert.strictEqual(r.earnings[0].amount, 400); // floor((150-30)/60) = 2 * 200
      assert.strictEqual(r.deductions[0].amount, 100); // ceil(45/60) = 1 * 100
    },
  },
  {
    name: "19. Variable monthly customEarnings & customDeductions",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 20000 },
        month: 11,
        year: 2026,
        components: [],
        monthInputs: {
          customEarnings: [{ componentName: "Spot Bonus", amount: 5000 }],
          customDeductions: [{ componentName: "Fine", amount: 500 }],
        },
      }),
    check: (r) => {
      assert.strictEqual(r.grossEarnings, 25000);
      assert.strictEqual(r.totalDeductions, 500);
      assert.strictEqual(r.netSalary, 24500);
    },
  },
  {
    name: "20. Negative net pay clamps to 0 and emits warning",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 1000 },
        month: 11,
        year: 2026,
        components: [{ _id: "d1", name: "Loan", type: "deduction", calculationType: "flat", defaultValue: 5000 }],
      }),
    check: (r) => {
      assert.strictEqual(r.netSalary, 0);
      assert.strictEqual(r.warnings.length, 1);
    },
  },
  {
    name: "21. IST midnight UTC date (2026-11-29T18:30:00.000Z = Nov 30 IST) maps to Nov 30",
    run: () =>
      calculatePayroll({
        employee: { basicSalary: 30000 },
        month: 11,
        year: 2026,
        components: [],
        attendanceLogs: [{ date: new Date("2026-11-29T18:30:00.000Z"), status: "absent" }],
      }),
    check: (r) => {
      assert.strictEqual(r.unpaidDays, 1);
      assert.strictEqual(r.basicSalary, 29000);
    },
  },
];

let passed = 0;
for (const c of cases) {
  const res = c.run();
  c.check(res);
  passed++;
  console.log(`✓ ${c.name}`);
}
console.log(`\nALL ${passed} CALCULATOR UNIT TESTS PASSED`);
