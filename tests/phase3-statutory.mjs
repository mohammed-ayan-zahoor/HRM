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
  // Pure unit checks for C1-C5
  // C1: Turn PF off -> no PF in deductions
  const c1On = calculatePayroll({
    employee: { basicSalary: 30000 },
    month: 11,
    year: 2026,
    settings: { statutory: { pf: { enabled: true, employeeRate: 12, employerRate: 12, wageCeiling: 15000, capEnabled: true } } },
  });
  const c1Off = calculatePayroll({
    employee: { basicSalary: 30000 },
    month: 11,
    year: 2026,
    settings: { statutory: { pf: { enabled: false, employeeRate: 12, employerRate: 12, wageCeiling: 15000, capEnabled: true } } },
  });
  assert.strictEqual(c1On.deductions.find((d) => d.componentName === "Provident Fund (PF)").amount, 1800);
  assert.strictEqual(c1Off.deductions.find((d) => d.componentName === "Provident Fund (PF)"), undefined);
  console.log("✓ C1: PF toggle off removes PF deduction");

  // C2: PF ceiling 20,000 -> Basic 30,000 gives PF 2,400 instead of 1,800
  const c2 = calculatePayroll({
    employee: { basicSalary: 30000 },
    month: 11,
    year: 2026,
    settings: { statutory: { pf: { enabled: true, employeeRate: 12, employerRate: 12, wageCeiling: 20000, capEnabled: true } } },
  });
  assert.strictEqual(c2.deductions.find((d) => d.componentName === "Provident Fund (PF)").amount, 2400);
  console.log("✓ C2: PF ceiling 20,000 -> 2,400");

  // C3: PT slabs (below, at, above slab edge + month exception)
  const ptCfg = {
    enabled: true,
    slabs: [
      { min: 0, max: 14999, amount: 0 },
      { min: 15000, max: 24999, amount: 150 },
      { min: 25000, max: null, amount: 200, monthExceptions: [{ month: 2, amount: 300 }] },
    ],
  };
  const ptBelow = calculatePayroll({ employee: { basicSalary: 14999 }, month: 11, year: 2026, settings: { statutory: { pt: ptCfg } } });
  const ptAt = calculatePayroll({ employee: { basicSalary: 15000 }, month: 11, year: 2026, settings: { statutory: { pt: ptCfg } } });
  const ptAbove = calculatePayroll({ employee: { basicSalary: 25000 }, month: 11, year: 2026, settings: { statutory: { pt: ptCfg } } });
  const ptFeb = calculatePayroll({ employee: { basicSalary: 25000 }, month: 2, year: 2026, settings: { statutory: { pt: ptCfg } } });
  assert.strictEqual(ptBelow.deductions.find((d) => d.componentName === "Professional Tax (PT)"), undefined);
  assert.strictEqual(ptAt.deductions.find((d) => d.componentName === "Professional Tax (PT)").amount, 150);
  assert.strictEqual(ptAbove.deductions.find((d) => d.componentName === "Professional Tax (PT)").amount, 200);
  assert.strictEqual(ptFeb.deductions.find((d) => d.componentName === "Professional Tax (PT)").amount, 300);
  console.log("✓ C3: PT slab edges & Feb month exception");

  // C4: ESI on for gross 20,000 (150) and off for gross 22,000 (0)
  const esiCfg = { enabled: true, employeeRate: 0.75, employerRate: 3.25, grossCeiling: 21000 };
  const esiOn = calculatePayroll({ employee: { basicSalary: 20000 }, month: 11, year: 2026, settings: { statutory: { esi: esiCfg } } });
  const esiOff = calculatePayroll({ employee: { basicSalary: 22000 }, month: 11, year: 2026, settings: { statutory: { esi: esiCfg } } });
  assert.strictEqual(esiOn.deductions.find((d) => d.componentName === "Employee State Insurance (ESI)").amount, 150);
  assert.strictEqual(esiOff.deductions.find((d) => d.componentName === "Employee State Insurance (ESI)"), undefined);
  console.log("✓ C4: ESI on at 20,000 (150) and off at 22,000");

  // C5: Employee flag pfApplicable: false overrides company setting
  const c5 = calculatePayroll({
    employee: { basicSalary: 30000, statutory: { pfApplicable: false } },
    month: 11,
    year: 2026,
    settings: { statutory: { pf: { enabled: true, employeeRate: 12, employerRate: 12, wageCeiling: 15000, capEnabled: true } } },
  });
  assert.strictEqual(c5.deductions.find((d) => d.componentName === "Provident Fund (PF)"), undefined);
  console.log("✓ C5: Employee pfApplicable=false overrides company PF");

  // C6 & C8: Integration checks against live server
  const browser = await puppeteer.launch({ headless: true });
  const adminCookie = await loginCookie(browser, "admin@hrm.local", "admin123");
  const staffCookie = await loginCookie(browser, "rahul.verma@hrm.local", "staff123");

  // C8: Non-admin gets 403 on POST /api/v1/hr/payroll-settings
  const forbidRes = await fetch(`${BASE}/api/v1/hr/payroll-settings`, {
    method: "POST",
    headers: { Cookie: staffCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ effectiveFrom: "2026-12-01" }),
  });
  assert.strictEqual(forbidRes.status, 403, "Non-admin must receive 403");

  // C6: Save settings effective next month (2026-12-01) -> querying month=11&year=2026 still returns prior version
  const beforeNov = await (await fetch(`${BASE}/api/v1/hr/payroll-settings?month=11&year=2026`, { headers: { Cookie: adminCookie } })).json();
  const nextMonthSave = await fetch(`${BASE}/api/v1/hr/payroll-settings`, {
    method: "POST",
    headers: { Cookie: adminCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...beforeNov.settings,
      effectiveFrom: "2026-12-01",
      statutory: { ...beforeNov.settings.statutory, pf: { ...beforeNov.settings.statutory.pf, wageCeiling: 20000 } },
    }),
  });
  assert.strictEqual(nextMonthSave.status, 201);

  const afterNov = await (await fetch(`${BASE}/api/v1/hr/payroll-settings?month=11&year=2026`, { headers: { Cookie: adminCookie } })).json();
  const afterDec = await (await fetch(`${BASE}/api/v1/hr/payroll-settings?month=12&year=2026`, { headers: { Cookie: adminCookie } })).json();
  assert.strictEqual(afterNov.settings.statutory.pf.wageCeiling, beforeNov.settings.statutory.pf.wageCeiling, "Nov settings must not change for Dec effectiveFrom");
  assert.strictEqual(afterDec.settings.statutory.pf.wageCeiling, 20000, "Dec settings must pick up 20000 ceiling");
  assert(afterDec.auditLogs.length > 0, "Audit log entry must exist");

  // Verify /admin/hr/payroll-settings UI loads cleanly
  const page = await browser.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type("#login-email", "admin@hrm.local");
  await page.type("#login-password", "admin123");
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.pathname.includes("/login"), { timeout: 15000 });
  await page.goto(`${BASE}/admin/hr/payroll-settings`, { waitUntil: "networkidle2" });
  await page.waitForFunction(() => document.body.innerText.includes("1. Statutory Deductions"), { timeout: 10000 });
  await browser.close();

  console.log("✓ C6 & C8: Effective-date versioning, audit log, 403 non-admin, and UI verified");
  console.log("\nALL PHASE 3 STATUTORY & SETTINGS TESTS PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
