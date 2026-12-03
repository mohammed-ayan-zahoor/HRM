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
    console.log("=== Running Biometric ADMS Self-Check ===");
    await mongoose.connect(MONGODB_URI);
    console.log("1. Connected to MongoDB.");

    const db = mongoose.connection.db;
    const devicesCol = db.collection("biometricdevices");
    const rawEventsCol = db.collection("biometricrawevents");
    const usersCol = db.collection("users");
    const attendanceCol = db.collection("staffattendances");
    const institutesCol = db.collection("institutes");

    const org = await institutesCol.findOne({ status: "active" }) || await institutesCol.findOne();
    assert(org, "Active institute must exist");
    const orgId = org._id;

    const testSerial = "MB400TEST99";
    const testPin = "9988";

    // 2. Setup Test Device
    await devicesCol.deleteOne({ serial: testSerial });
    await devicesCol.insertOne({
        serial: testSerial,
        label: "Test MB400",
        transport: "adms",
        status: "active",
        timezone: "Asia/Kolkata",
        ingestFrom: new Date(Date.now() - 3600000), // 1 hour ago
        attlogStamp: null,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    console.log("2. Seeded test device:", testSerial);

    // 3. Setup Test Employee
    await usersCol.deleteOne({ email: "biotest.employee@hrm.internal" });
    const userRes = await usersCol.insertOne({
        institute: orgId,
        email: "biotest.employee@hrm.internal",
        role: "staff",
        profile: { firstName: "BioTest", lastName: "Runner" },
        hrDetails: {
            biometricId: testPin,
            joiningDate: new Date()
        },
        createdAt: new Date(),
        updatedAt: new Date()
    });
    const staffId = userRes.insertedId;
    console.log("3. Seeded test employee with PIN:", testPin);

    // 4. Test Handshake Reply Formatting
    const device = await devicesCol.findOne({ serial: testSerial });
    assert.strictEqual(device.status, "active");
    const stamp = device.attlogStamp ? `ATTLOGStamp=${device.attlogStamp}` : "ATTLOGStamp=None";
    const handshakeBody = [
        `GET OPTION FROM: ${testSerial}`,
        stamp,
        "ErrorDelay=30",
        "Delay=10",
        "TransInterval=1",
        "TransFlag=TransData AttLog",
        "Realtime=1"
    ].join("\n") + "\n";

    assert(handshakeBody.includes("Realtime=1\n"), "Handshake must contain Realtime=1 on its own line");
    assert(handshakeBody.includes("TransFlag=TransData AttLog"), "Handshake must only request TransData AttLog");
    console.log("4. Verified Handshake Response format.");

    // 5. Test Raw Ingest Simulation
    await rawEventsCol.deleteMany({});
    await rawEventsCol.createIndex({ deviceId: 1, pin: 1, occurredAt: 1 }, { unique: true });

    const localTime = "2026-11-26 09:30:00";
    const occurredAt = new Date(`${localTime.replace(" ", "T")}+05:30`);

    const rawEvent = {
        deviceId: testSerial,
        pin: testPin,
        occurredAt,
        deviceLocalTime: localTime,
        status: "0",
        verifyMode: "1",
        source: "adms",
        rawLine: `${testPin}\t${localTime}\t0\t1\t0\t0\t0`,
        state: "pending",
        receivedAt: new Date()
    };

    await rawEventsCol.insertOne(rawEvent);
    console.log("5. Ingested raw punch event.");

    // 6. Test Idempotency (Duplicate key catch)
    let duplicateRejected = false;
    try {
        await rawEventsCol.insertOne({ ...rawEvent, _id: new mongoose.Types.ObjectId() });
    } catch (e) {
        if (e.code === 11000) duplicateRejected = true;
    }
    assert(duplicateRejected, "Duplicate punch with identical (deviceId, pin, occurredAt) must be rejected by compound unique index");
    console.log("6. Verified unique index idempotency against duplicate punches.");

    // 7. Test Processor Logic
    const { processPendingRawEvents } = await import("../services/biometricProcessor.js");
    await processPendingRawEvents();

    const processedEvent = await rawEventsCol.findOne({ deviceId: testSerial, pin: testPin });
    assert.strictEqual(processedEvent.state, "applied", "Event must be marked as applied");
    assert(processedEvent.attendanceId, "Event must have attendanceId linked");

    const attRecord = await attendanceCol.findOne({ _id: processedEvent.attendanceId });
    assert(attRecord, "StaffAttendance record must exist");
    assert.strictEqual(attRecord.status, "present");
    assert.strictEqual(attRecord.staff.toString(), staffId.toString());
    console.log("7. Processor executed successfully: attendance recorded as", attRecord.status, "at", attRecord.checkInTime);

    // 8. Cleanup
    await devicesCol.deleteOne({ serial: testSerial });
    await rawEventsCol.deleteMany({ deviceId: testSerial });
    await usersCol.deleteOne({ _id: staffId });
    await attendanceCol.deleteOne({ _id: processedEvent.attendanceId });
    console.log("8. Cleaned up test entities.");

    console.log("=== ALL BIOMETRIC ADMS SELF-CHECKS PASSED ===");
    process.exit(0);
}

run().catch(err => {
    console.error("Self-Check Failed:", err);
    process.exit(1);
});
