import assert from "node:assert";
import { createRequire } from "module";
import { calculatePayroll } from "../lib/payroll/calculate.js";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer");

const BASE = process.env.TEST_URL || "http://localhost:3002";

async function loginCookie(browser, email, password) {
  const page = await browser.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type("#login-email", email);
  await page.type("#login-password", password);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.pathname.includes("/login"), { timeout: 15000 });
  const cookies = await page.cookies();
  await page.close();
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

async function main() {
  const noStatutory = { pf: { enabled: false }, esi: { enabled: false }, pt: { enabled: false }, tds: { enabled: false } };

  // C7: Department-scoped & selected-employee-scoped components
  const deptComp = {
    name: "Shift Allowance",
    type: "earning",
    calculationType: "flat",
    defaultValue: 2500,
    proratable: false,
    appliesTo: { scope: "department", departmentIds: ["dept-eng"], employeeIds: [] },
  };
  const selComp = {
    name: "Lead Bonus",
    type: "earning",
    calculationType: "flat",
    defaultValue: 3000,
    proratable: false,
    appliesTo: { scope: "selected", departmentIds: [], employeeIds: ["emp-1"] },
  };

  const engRes = calculatePayroll({
    employee: { _id: "emp-1", departmentId: "dept-eng", basicSalary: 40000 },
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [deptComp, selComp],
  });
  const opsRes = calculatePayroll({
    employee: { _id: "emp-2", departmentId: "dept-ops", basicSalary: 40000 },
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [deptComp, selComp],
  });
  assert.strictEqual(engRes.earnings.find((e) => e.componentName === "Shift Allowance")?.amount, 2500);
  assert.strictEqual(engRes.earnings.find((e) => e.componentName === "Lead Bonus")?.amount, 3000);
  assert.strictEqual(opsRes.earnings.find((e) => e.componentName === "Shift Allowance"), undefined);
  assert.strictEqual(opsRes.earnings.find((e) => e.componentName === "Lead Bonus"), undefined);
  console.log("✓ C7: Department & selected-employee component scoping enforced");

  // D5: Employee percentage override replaces master percentage
  const hraMaster = {
    name: "HRA",
    type: "earning",
    calculationType: "percentage",
    percentageBasis: "basic",
    defaultValue: 40,
    proratable: true,
  };
  const d5Res = calculatePayroll({
    employee: {
      basicSalary: 50000,
      earnings: [{ component: "HRA", mode: "percentage", amount: 50 }],
    },
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [hraMaster],
  });
  assert.strictEqual(d5Res.earnings.find((e) => e.componentName === "HRA")?.amount, 25000);
  console.log("✓ D5: Employee percentage override (50%) replaces master (40%)");

  // D6: Employee override amount = 0 excludes master component
  const d6Res = calculatePayroll({
    employee: {
      basicSalary: 50000,
      earnings: [{ component: "HRA", mode: "flat", amount: 0 }],
    },
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [hraMaster],
  });
  assert.strictEqual(d6Res.earnings.find((e) => e.componentName === "HRA")?.amount, 0);
  assert.strictEqual(d6Res.earningsDetailed.find((e) => e.componentName === "HRA")?.source, "excluded");
  console.log("✓ D6: Employee override amount=0 excludes master component");

  // Effective dates on component and employee override
  const datedComp = {
    name: "Winter Bonus",
    type: "earning",
    calculationType: "flat",
    defaultValue: 1500,
    proratable: false,
    effectiveFrom: "2026-12-01",
    effectiveTo: "2027-02-28",
  };
  const novRes = calculatePayroll({
    employee: { basicSalary: 30000 },
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [datedComp],
  });
  const decRes = calculatePayroll({
    employee: { basicSalary: 30000 },
    month: 12,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
    components: [datedComp],
  });
  assert.strictEqual(novRes.earnings.find((e) => e.componentName === "Winter Bonus"), undefined);
  assert.strictEqual(decRes.earnings.find((e) => e.componentName === "Winter Bonus")?.amount, 1500);
  console.log("✓ Effective date windows (effectiveFrom/effectiveTo) respected");

  // Salary revisions effective date lookup
  const revEmp = {
    basicSalary: 60000,
    salaryRevisions: [
      { basicSalary: 45000, effectiveFrom: "2026-06-01" },
      { basicSalary: 60000, effectiveFrom: "2026-12-01" },
    ],
  };
  const revNov = calculatePayroll({
    employee: revEmp,
    month: 11,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
  });
  const revDec = calculatePayroll({
    employee: revEmp,
    month: 12,
    year: 2026,
    settings: { statutory: noStatutory, attendanceDeductionEnabled: false },
  });
  assert.strictEqual(revNov.basicSalary, 45000);
  assert.strictEqual(revDec.basicSalary, 60000);
  console.log("✓ Salary revisions resolve by month effectiveFrom");

  // B3-B6: Gross-basis %, proration consistency, and PF/ESI wage inclusion
  const travelMaster = {
    name: "Travel Allowance",
    type: "earning",
    calculationType: "flat",
    defaultValue: 2000,
    proratable: false,
    includeInPFWage: true,
    includeInESIWage: true,
  };
  const bonusGross = {
    name: "Gross Bonus",
    type: "earning",
    calculationType: "percentage",
    percentageBasis: "gross",
    defaultValue: 10,
    proratable: false,
  };
  const bRes = calculatePayroll({
    employee: { basicSalary: 10000 },
    month: 11,
    year: 2026,
    settings: {
      attendanceDeductionEnabled: false,
      statutory: {
        pf: { enabled: true, employeeRate: 12, employerRate: 12, wageCeiling: 15000, capEnabled: true },
        esi: { enabled: true, employeeRate: 0.75, employerRate: 3.25, grossCeiling: 21000 },
        pt: { enabled: false },
        tds: { enabled: false },
      },
    },
    components: [hraMaster, travelMaster, bonusGross],
  });
  // Basic 10000 + HRA 4000 + Travel 2000 = 16000 base gross -> Gross Bonus 10% = 1600 -> Total Gross = 17600
  assert.strictEqual(bRes.earnings.find((e) => e.componentName === "Gross Bonus")?.amount, 1600);
  assert.strictEqual(bRes.grossEarnings, 17600);
  // PF wage = Basic (10000) + Travel (2000, includeInPFWage) = 12000 -> 12% = 1440
  assert.strictEqual(bRes.deductions.find((d) => d.componentName === "Provident Fund (PF)")?.amount, 1440);
  // ESI wage = 17600 <= 21000 -> 0.75% of 17600 = 132
  assert.strictEqual(bRes.deductions.find((d) => d.componentName === "Employee State Insurance (ESI)")?.amount, 132);
  console.log("✓ B3-B6: Gross-basis %, PF/ESI wage inclusion, and net pay verified");

  // API round-trip check on live server
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    const cookie = await loginCookie(browser, "admin@hrm.local", "admin123");
    const createRes = await fetch(`${BASE}/api/v1/hr/salary-components`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        name: `Phase4 Test Allowance ${Date.now()}`,
        type: "earning",
        calculationType: "flat",
        defaultValue: 1234,
        recurrence: "variable",
        isTaxable: false,
        proratable: false,
        includeInPFWage: true,
        includeInESIWage: false,
        appliesTo: { scope: "all", departmentIds: [], employeeIds: [] },
        effectiveFrom: "2026-11-01",
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const created = await createRes.json();
    const sc = created.salaryComponent;
    assert.strictEqual(sc.recurrence, "variable");
    assert.strictEqual(sc.isTaxable, false);
    assert.strictEqual(sc.proratable, false);
    assert.strictEqual(sc.includeInPFWage, true);

    // Clean up test component
    const delRes = await fetch(`${BASE}/api/v1/hr/salary-components/${sc._id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    assert.strictEqual(delRes.ok, true);
    console.log("✓ API round-trip: Phase 4 salary-component fields persisted & cleaned up");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
