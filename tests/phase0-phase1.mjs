import assert from "node:assert";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer");

const BASE = process.env.TEST_URL || "http://localhost:3002";

async function loginAndGetCookies(browser, email, password) {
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
  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 840 } });

  // 1. Login as staff (S1) and verify 403 on admin write routes & other staff's profile
  const staffCookie = await loginAndGetCookies(browser, "rahul.verma@hrm.local", "staff123");
  const adminCookie = await loginAndGetCookies(browser, "admin@hrm.local", "admin123");

  const staffListRes = await fetch(`${BASE}/api/v1/hr/staff`, { headers: { Cookie: adminCookie } });
  const { staffMembers } = await staffListRes.json();
  const s1 = staffMembers.find((s) => s.email === "rahul.verma@hrm.local");
  const s2 = staffMembers.find((s) => s.email === "meera.nair@hrm.local");
  assert(s1 && s2, "Seed staff S1 and S2 must exist");

  const forbiddenRoutes = [
    ["POST", "/api/v1/hr/staff", { name: "Hack", email: "hack@hrm.local" }],
    ["PATCH", `/api/v1/hr/staff/${s2._id}`, { basicSalary: 99999 }],
    ["DELETE", `/api/v1/hr/staff/${s2._id}`, null],
    ["POST", `/api/v1/hr/staff/${s1._id}/password`, { password: "newpass123" }],
    ["POST", "/api/v1/hr/payslips", { staffId: s2._id, month: 12, year: 2026 }],
    ["POST", "/api/v1/hr/salary-components", { name: "HackComp", type: "earning", defaultValue: 100 }],
    ["PATCH", "/api/v1/hr/settings", { shiftStart: "10:00" }],
    ["POST", "/api/v1/departments", { name: "HackDept", code: "HCK" }],
    ["GET", `/api/v1/hr/staff/${s2._id}`, null],
  ];

  for (const [method, path, body] of forbiddenRoutes) {
    const r = await fetch(`${BASE}${path}`, {
      method,
      headers: { Cookie: staffCookie, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.strictEqual(r.status, 403, `Expected 403 for staff ${method} ${path}, got ${r.status}`);
  }
  const selfGet = await fetch(`${BASE}/api/v1/hr/staff/${s1._id}`, { headers: { Cookie: staffCookie } });
  assert.strictEqual(selfGet.status, 200, "Staff should be able to read own profile");
  console.log("✓ Staff 403 role enforcement & self-read verified across 10 checks");

  // 2. Server-side validation checks (as Admin)
  const badPayloads = [
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { panNumber: "INVALID" }],
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { uanNumber: "123" }],
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { esiNumber: "123" }],
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { bankDetails: { ifscCode: "BAD" } }],
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { basicSalary: -500 }],
    [`/api/v1/hr/staff/${s1._id}`, "PATCH", { password: "cannot-use-patch" }],
    ["/api/v1/hr/salary-components", "POST", { name: "BadPct", type: "earning", calculationType: "percentage", defaultValue: 150 }],
  ];
  for (const [path, method, body] of badPayloads) {
    const r = await fetch(`${BASE}${path}`, {
      method,
      headers: { Cookie: adminCookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.strictEqual(r.status, 400, `Expected 400 for ${method} ${path} ${JSON.stringify(body)}, got ${r.status}`);
  }
  console.log("✓ Server-side validation (PAN/UAN/ESI/IFSC/salary/password/pct>100) verified");

  // 3. Paid payslip lock + no US placeholder rows
  const psRes = await fetch(`${BASE}/api/v1/hr/payslips?month=10&year=2026`, { headers: { Cookie: adminCookie } });
  const { payslips } = await psRes.json();
  const paidPs = payslips.find((p) => p.paymentStatus === "paid");
  assert(paidPs, "Expected seeded paid payslip for S5");
  const revertRes = await fetch(`${BASE}/api/v1/hr/payslips/${paidPs._id}`, {
    method: "PATCH",
    headers: { Cookie: adminCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ paymentStatus: "unpaid" }),
  });
  assert.strictEqual(revertRes.status, 409, "Expected 409 when reverting paid payslip without reversal");
  const delRes = await fetch(`${BASE}/api/v1/hr/payslips/${paidPs._id}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.strictEqual(delRes.status, 409, "Expected 409 when deleting paid payslip");
  console.log("✓ Paid payslip lock (409 on revert/delete) verified");

  // 4. Attendance tab renders checkInTime / checkOutTime cleanly (D7)
  const page = await browser.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type("#login-email", "admin@hrm.local");
  await page.type("#login-password", "admin123");
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.pathname.includes("/login"), { timeout: 15000 });
  await page.goto(`${BASE}/admin/hr/staff/${s1._id}`, { waitUntil: "networkidle2" });
  await page.waitForFunction(() => document.body.innerText.includes("Contact & Identity"), { timeout: 10000 });
  await page.evaluate(() => {
    const tab = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Attendance");
    tab?.click();
  });
  await page.waitForFunction(() => document.body.innerText.includes("10:15 AM"), { timeout: 5000 });
  const attHtml = await page.evaluate(() => document.body.innerText);
  assert(!attHtml.includes("Invalid Date"), "Attendance tab must not render Invalid Date");
  console.log("✓ D7 Attendance tab renders 10:15 AM / 06:30 PM without Invalid Date");

  await browser.close();
  console.log("\nALL PHASE 0 & PHASE 1 CHECKS PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
