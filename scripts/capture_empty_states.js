import puppeteer from "puppeteer";
import fs from "fs";
import path from "path";

const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/6a28b7ad-2761-48ad-b874-c827511f8c37/screenshots";
if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

const views = [
  { name: "departments", url: "http://localhost:3002/admin/departments" },
  { name: "employees", url: "http://localhost:3002/" },
  { name: "designations", url: "http://localhost:3002/admin/hr/designations" },
  { name: "leave_types", url: "http://localhost:3002/admin/hr/leave-types" },
  { name: "salary_components", url: "http://localhost:3002/admin/hr/salary-components" },
  { name: "attendance", url: "http://localhost:3002/admin/hr/attendance" },
  { name: "leaves_management", url: "http://localhost:3002/admin/hr/leave-requests" },
  { name: "payroll", url: "http://localhost:3002/admin/hr/payslips" },
];

async function capture() {
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();

  for (const v of views) {
    console.log(`Capturing ${v.name}...`);
    // 1. Desktop (1280x800)
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(v.url, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 600));
    const desktopPath = path.join(ARTIFACT_DIR, `${v.name}_desktop_1280.png`);
    await page.screenshot({ path: desktopPath, fullPage: false });
    console.log(`  -> Desktop saved to ${desktopPath}`);

    // 2. Mobile (390x844)
    await page.setViewport({ width: 390, height: 844 });
    await new Promise((r) => setTimeout(r, 400));
    const mobilePath = path.join(ARTIFACT_DIR, `${v.name}_mobile_390.png`);
    await page.screenshot({ path: mobilePath, fullPage: false });
    console.log(`  -> Mobile saved to ${mobilePath}`);
  }

  await browser.close();
  console.log("All screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Capture error:", err);
  process.exit(1);
});
