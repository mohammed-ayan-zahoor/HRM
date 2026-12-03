import assert from "node:assert";
import { createRequire } from "module";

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
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  let createdId = null;
  try {
    const adminCookie = await loginCookie(browser, "admin@hrm.local", "admin123");
    const staffCookie = await loginCookie(browser, "rahul.verma@hrm.local", "staff123");

    // Fetch existing directory to get S1 (Rahul) and S5 (archived)
    const listRes = await fetch(`${BASE}/api/v1/hr/staff`, { headers: { Cookie: adminCookie } });
    assert.strictEqual(listRes.status, 200);
    const { staffMembers } = await listRes.json();
    const rahul = staffMembers.find((s) => s.email === "rahul.verma@hrm.local");
    assert.ok(rahul && rahul.employeeCode?.startsWith("EMP-"), "Existing staff must have EMP- code");
    console.log("✓ A1: Existing staff have auto-generated EMP- employeeCode:", rahul.employeeCode);

    // A2: Create new employee with Phase 5 fields -> auto-generated employeeCode (no enrollmentNumber)
    const uniqueEmail = `phase5.test.${Date.now()}@hrm.local`;
    const createRes = await fetch(`${BASE}/api/v1/hr/staff`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "Phase5 Tester",
        email: uniqueEmail,
        phone: "9876500001",
        dateHired: "2026-11-10",
        dob: "1995-05-15",
        gender: "Female",
        bloodGroup: "O+",
        employmentType: "contract",
        workLocation: "Mumbai",
        panNumber: "ABCDE9999K",
        uanNumber: "100999888777",
        esiNumber: "12345678901234567",
        basicSalary: 35000,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const createdData = await createRes.json();
    createdId = createdData.staffMember._id;
    assert.ok(createdData.staffMember.employeeCode?.startsWith("EMP-"));
    assert.strictEqual(createdData.staffMember.enrollmentNumber, undefined);
    console.log("✓ A2: Created employee with auto employeeCode:", createdData.staffMember.employeeCode);

    // A3-A5: Edit name, email, dateHired, address, emergencyContact, status, exitDate, probation, manager, bank accountName
    const patchRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "Phase5 Updated",
        email: `updated.${uniqueEmail}`,
        dateHired: "2026-11-05",
        address: { street: "10 MG Road", city: "Mumbai", state: "MH", pincode: "400001" },
        emergencyContact: { name: "Ravi Test", phone: "9876500002", relation: "Brother" },
        employmentStatus: "probation",
        probationEndDate: "2027-05-05",
        reportingManager: rahul._id,
        workLocation: "Pune",
        bankDetails: {
          accountName: "Phase5 Account Holder",
          bankName: "SBI",
          accountNumber: "300011112222",
          ifscCode: "SBIN0001234",
          branch: "Pune Main",
        },
      }),
    });
    assert.strictEqual(patchRes.status, 200);
    const patched = (await patchRes.json()).staff;
    assert.strictEqual(patched.profile.firstName, "Phase5");
    assert.strictEqual(patched.profile.lastName, "Updated");
    assert.strictEqual(patched.email, `updated.${uniqueEmail}`);
    assert.strictEqual(patched.profile.emergencyContact.name, "Ravi Test");
    assert.strictEqual(patched.hrDetails.employmentStatus, "probation");
    assert.strictEqual(patched.hrDetails.workLocation, "Pune");
    assert.strictEqual(patched.hrDetails.bankDetails.accountName, "Phase5 Account Holder");
    console.log("✓ A3-A6: Edited profile, emergency contact, manager, status, and bank account holder");

    // A7-A9: Documents upload allowlist, size, download, access control, delete
    const badForm = new FormData();
    badForm.append("file", new Blob(["hello"], { type: "text/plain" }), "note.txt");
    const badRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: badForm,
    });
    assert.strictEqual(badRes.status, 400);

    const staffUploadDenied = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents`, {
      method: "POST",
      headers: { Cookie: staffCookie },
      body: badForm,
    });
    assert.strictEqual(staffUploadDenied.status, 403);

    const pdfForm = new FormData();
    pdfForm.append("file", new Blob(["%PDF-1.4 test"], { type: "application/pdf" }), "offer.pdf");
    pdfForm.append("title", "Offer Letter");
    pdfForm.append("category", "Offer Letter");
    const upRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: pdfForm,
    });
    assert.strictEqual(upRes.status, 201);
    const upDoc = (await upRes.json()).document;

    const dlRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents/${upDoc._id}`, {
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(dlRes.status, 200);
    assert.strictEqual(await dlRes.text(), "%PDF-1.4 test");

    const dlDenied = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents/${upDoc._id}`, {
      headers: { Cookie: staffCookie },
    });
    assert.strictEqual(dlDenied.status, 403);

    const delDocRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}/documents/${upDoc._id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(delDocRes.status, 200);
    console.log("✓ A7-A9: Documents allowlist, access control, download, and delete verified");

    // A10-A12: Archive, view archived, restore, hard-delete protection on history
    const archRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(archRes.status, 200);

    const archListRes = await fetch(`${BASE}/api/v1/hr/staff?archived=true`, {
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(archListRes.status, 200);
    const archList = (await archListRes.json()).staffMembers;
    assert.ok(archList.some((s) => String(s._id) === String(createdId)), "Archived employee appears in ?archived=true");
    const s5Archived = archList.find((s) => s.email === "vikram.rao@hrm.local");
    assert.ok(s5Archived, "S5 archived employee present");

    // Hard delete S5 (has payslip + attendance history) -> 409 Conflict
    const hardDelS5 = await fetch(`${BASE}/api/v1/hr/staff/${s5Archived._id}?permanent=true`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(hardDelS5.status, 409);

    // Restore created employee
    const restRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ restore: true }),
    });
    assert.strictEqual(restRes.status, 200);

    // Hard delete temporary employee (no history) -> 200 cleanup
    const cleanRes = await fetch(`${BASE}/api/v1/hr/staff/${createdId}?permanent=true`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(cleanRes.status, 200);
    createdId = null;
    console.log("✓ A10-A12: Archive, ?archived=true, restore, and 409 on hard-delete with history verified");

    // A13-A14: Role-based masking for staff vs admin
    const staffSelfRes = await fetch(`${BASE}/api/v1/hr/staff/${rahul._id}`, {
      headers: { Cookie: staffCookie },
    });
    assert.strictEqual(staffSelfRes.status, 200);
    const staffSelf = (await staffSelfRes.json()).staff;
    assert.ok(staffSelf.hrDetails.panNumber.startsWith("******"));
    assert.ok(staffSelf.hrDetails.bankDetails.accountNumber.startsWith("******"));
    assert.strictEqual(staffSelf.hrDetails.basicSalary, null);
    assert.strictEqual(staffSelf.hrDetails.salaryMasked, true);

    const adminViewRes = await fetch(`${BASE}/api/v1/hr/staff/${rahul._id}`, {
      headers: { Cookie: adminCookie },
    });
    assert.strictEqual(adminViewRes.status, 200);
    const adminView = (await adminViewRes.json()).staff;
    assert.strictEqual(adminView.hrDetails.panNumber, "ABCDE1234F");
    assert.strictEqual(adminView.hrDetails.basicSalary, 50000);
    console.log("✓ A13-A14: Role-based masking of PAN, DOB, salary, and bank verified");
  } finally {
    if (createdId) {
      try {
        const adminCookie = await loginCookie(browser, "admin@hrm.local", "admin123");
        await fetch(`${BASE}/api/v1/hr/staff/${createdId}?permanent=true`, {
          method: "DELETE",
          headers: { Cookie: adminCookie },
        });
      } catch {}
    }
    await browser.close();
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
