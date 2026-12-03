import puppeteer from 'puppeteer';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

// Read .env.local for MONGODB_URI
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...rest] = trimmed.split('=');
    if (key && rest.length) {
      process.env[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '');
    }
  }
}

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ims-v2';

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;
  const rawEventsCol = db.collection('biometricrawevents');

  // Insert a test unmatched event
  await rawEventsCol.deleteMany({ pin: '9911' });
  const localTime = '2026-11-26 09:30:00';
  const occurredAt = new Date(`${localTime.replace(' ', 'T')}+05:30`);
  await rawEventsCol.insertOne({
    deviceId: 'MB400-OFFICE-01',
    pin: '9911',
    occurredAt,
    deviceLocalTime: localTime,
    status: '0',
    verifyMode: '1',
    source: 'adms',
    rawLine: `9911\t${localTime}\t0\t1\t0\t0\t0`,
    state: 'unmatched',
    error: 'No active employee registered with Biometric ID 9911',
    receivedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date()
  });

  console.log('Seeded unmatched punch for PIN 9911.');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  console.log('Navigating to http://localhost:3002/admin/hr/attendance ...');
  await page.goto('http://localhost:3002/admin/hr/attendance', { waitUntil: 'networkidle2' });

  // Wait for the banner with "Review & Link Punches"
  await page.waitForFunction(() => {
    return Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Review & Link Punches'));
  }, { timeout: 8000 });

  // Click the review button
  const clicked = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Review & Link Punches'));
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });

  console.log('Clicked Review button:', clicked);
  // Wait for modal transition
  await new Promise(r => setTimeout(r, 1200));

  const screenshotDir = '/Users/apple/.gemini/antigravity/brain/6a28b7ad-2761-48ad-b874-c827511f8c37/screenshots';
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }
  const screenshotPath = path.join(screenshotDir, 'unmatched_punches_review_modal.png');
  await page.screenshot({ path: screenshotPath });
  console.log('Saved screenshot to:', screenshotPath);

  await browser.close();
  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
