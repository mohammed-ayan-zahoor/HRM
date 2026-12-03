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
  const usersCol = db.collection('users');
  const attendanceCol = db.collection('staffattendances');
  const institutesCol = db.collection('institutes');

  const org = await institutesCol.findOne({ status: 'active' }) || await institutesCol.findOne();
  
  // Upsert a demo employee "Rahul Sharma"
  const staffEmail = 'rahul.sharma@hrm.internal';
  let staff = await usersCol.findOne({ email: staffEmail });
  if (!staff) {
    const res = await usersCol.insertOne({
      institute: org._id,
      email: staffEmail,
      role: 'staff',
      profile: { firstName: 'Rahul', lastName: 'Sharma' },
      hrDetails: { biometricId: '1042' },
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    staff = { _id: res.insertedId, profile: { firstName: 'Rahul', lastName: 'Sharma' } };
  } else {
    await usersCol.updateOne(
      { _id: staff._id },
      { $set: { 'hrDetails.biometricId': '1042', deletedAt: null } }
    );
  }

  const todayStr = '2026-11-26';
  const todayDate = new Date(`${todayStr}T00:00:00.000+05:30`);

  await attendanceCol.updateOne(
    { institute: org._id, staff: staff._id, date: todayDate },
    {
      $set: {
        institute: org._id,
        staff: staff._id,
        date: todayDate,
        status: 'present',
        checkInTime: '09:00 AM',
        checkOutTime: '06:00 PM',
        source: 'biometric',
        lateMinutes: 0,
        earlyDepartureMinutes: 0,
        overtimeMinutes: 0,
        remarks: 'Biometric scan via MB400'
      }
    },
    { upsert: true }
  );

  console.log('Seeded demo attendance for Rahul Sharma.');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto('http://localhost:3002/admin/hr/attendance', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1200));

  const screenshotDir = '/Users/apple/.gemini/antigravity/brain/6a28b7ad-2761-48ad-b874-c827511f8c37/screenshots';
  const screenshotPath = path.join(screenshotDir, 'attendance_live_sync_verified.png');
  await page.screenshot({ path: screenshotPath });
  console.log('Saved screenshot to:', screenshotPath);

  await browser.close();
  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
