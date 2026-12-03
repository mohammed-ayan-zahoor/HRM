import mongoose from "mongoose";
import assert from "assert";
import fs from "fs";

if (!process.env.MONGODB_URI) {
    try {
        const env = fs.readFileSync(".env.local", "utf8");
        const match = env.match(/MONGODB_URI=(.+)/);
        if (match) process.env.MONGODB_URI = match[1].trim();
    } catch (_) {}
}
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ims-v2";

async function run() {
    console.log("=== Running Feature 4: Live Punch Sync & Attendance Sheet Refresh Self-Check ===");
    await mongoose.connect(MONGODB_URI);

    const db = mongoose.connection.db;
    const rawEventsCol = db.collection("biometricrawevents");
    const usersCol = db.collection("users");
    const attendanceCol = db.collection("staffattendances");
    const institutesCol = db.collection("institutes");
    const devicesCol = db.collection("biometricdevices");

    const org = await institutesCol.findOne({ status: "active" }) || await institutesCol.findOne();
    assert(org, "Active institute must exist");
    const orgId = org._id;

    const testPin = "3033";
    const testSerial = "MB400-SYNC-TEST";
    const testEmail = "biometric.sync.worker@hrm.internal";

    // 1. Setup Biometric Device
    await devicesCol.updateOne(
        { serial: testSerial },
        {
            $set: {
                institute: orgId,
                serial: testSerial,
                name: "Sync Test Device",
                location: "Main Entrance",
                status: "active",
                transport: "adms",
                timezone: "Asia/Kolkata",
                ingestFrom: new Date("2026-11-26T00:00:00.000+05:30"),
                attlogStamp: "0",
                lastSeenAt: new Date(),
                updatedAt: new Date()
            }
        },
        { upsert: true }
    );

    // 2. Setup Test Employee with PIN 3033
    await usersCol.deleteOne({ email: testEmail });
    const userRes = await usersCol.insertOne({
        institute: orgId,
        email: testEmail,
        role: "staff",
        profile: { firstName: "Sync", lastName: "Tester" },
        hrDetails: { biometricId: testPin },
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    const staffId = userRes.insertedId;
    console.log("1. Created employee with Biometric PIN:", testPin);

    // 3. Clear existing attendance and raw events for today
    const todayStr = "2026-11-26";
    const todayDate = new Date(`${todayStr}T00:00:00.000+05:30`);
    await attendanceCol.deleteMany({ staff: staffId, date: todayDate });
    await rawEventsCol.deleteMany({ pin: testPin });

    // 4. Simulate Live Check-In Punch at 09:15 AM
    const checkInLocal = `${todayStr} 09:15:00`;
    const checkInPayload = `${testPin}\t${checkInLocal}\t0\t1\t0\t0\t0`;

    const pushRes = await fetch(`http://localhost:3002/iclock/cdata?SN=${testSerial}&table=ATTLOG`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: checkInPayload
    });

    assert.strictEqual(pushRes.status, 200, "ADMS endpoint must return HTTP 200");
    const pushBody = await pushRes.text();
    console.log("2. Live push response:", pushBody.trim());
    assert(pushBody.startsWith("OK: 1"), `Response must acknowledge 1 record: got ${pushBody}`);

    // Wait for asynchronous processor
    await new Promise(r => setTimeout(r, 1500));

    // 5. Query StaffAttendance
    const attendanceDoc = await attendanceCol.findOne({ staff: staffId, date: todayDate });
    assert(attendanceDoc, "Attendance document must be created for staff on punch date");
    console.log("3. Attendance created:", {
        checkInTime: attendanceDoc.checkInTime,
        status: attendanceDoc.status,
        source: attendanceDoc.source,
        lateMinutes: attendanceDoc.lateMinutes
    });
    assert.strictEqual(attendanceDoc.status, "present");
    assert.strictEqual(attendanceDoc.checkInTime, "09:15 AM");
    assert.strictEqual(attendanceDoc.source, "biometric");

    // 6. Simulate Live Check-Out Punch at 06:15 PM (18:15:00)
    const checkOutLocal = `${todayStr} 18:15:00`;
    const checkOutPayload = `${testPin}\t${checkOutLocal}\t0\t1\t0\t0\t0`;

    const checkOutRes = await fetch(`http://localhost:3002/iclock/cdata?SN=${testSerial}&table=ATTLOG`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: checkOutPayload
    });
    assert.strictEqual(checkOutRes.status, 200);

    // Wait for processor
    await new Promise(r => setTimeout(r, 1500));

    const updatedAttendance = await attendanceCol.findOne({ staff: staffId, date: todayDate });
    console.log("4. Attendance updated after check-out:", {
        checkInTime: updatedAttendance.checkInTime,
        checkOutTime: updatedAttendance.checkOutTime,
        status: updatedAttendance.status
    });
    assert.strictEqual(updatedAttendance.checkInTime, "09:15 AM");
    assert.strictEqual(updatedAttendance.checkOutTime, "06:15 PM");

    // 7. Verify Attendance API query returns this record for today
    const apiRes = await fetch(`http://localhost:3002/api/v1/hr/attendance?date=${todayStr}`);
    assert.strictEqual(apiRes.status, 200, "GET /api/v1/hr/attendance must return 200");
    const apiData = await apiRes.json();
    const myRecord = (apiData.records || []).find(r => r.staff?._id === staffId.toString() || r.staff?.email === testEmail);
    assert(myRecord, "API response must include the employee attendance record");
    console.log("5. Verified in GET /api/v1/hr/attendance:", {
        staffName: `${myRecord.staff?.profile?.firstName} ${myRecord.staff?.profile?.lastName}`,
        checkInTime: myRecord.checkInTime,
        checkOutTime: myRecord.checkOutTime,
        workingHours: myRecord.workingHours,
        status: myRecord.status
    });
    assert(myRecord.workingHours > 0, "API must return calculated workingHours");

    // Clean up
    await usersCol.deleteOne({ _id: staffId });
    await attendanceCol.deleteMany({ staff: staffId });
    await rawEventsCol.deleteMany({ pin: testPin });
    await devicesCol.deleteOne({ serial: testSerial });
    console.log("6. Cleaned up test records.");

    await mongoose.disconnect();
    console.log("=== FEATURE 4 SELF-CHECK PASSED ===");
}

run().catch(err => {
    console.error("Self-Check Failed:", err);
    process.exit(1);
});
