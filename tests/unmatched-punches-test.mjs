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
    console.log("=== Running Feature 3: Unmatched Punch Review Queue Self-Check ===");
    await mongoose.connect(MONGODB_URI);

    const db = mongoose.connection.db;
    const rawEventsCol = db.collection("biometricrawevents");
    const usersCol = db.collection("users");
    const attendanceCol = db.collection("staffattendances");
    const institutesCol = db.collection("institutes");

    const org = await institutesCol.findOne({ status: "active" }) || await institutesCol.findOne();
    assert(org, "Active institute must exist");
    const orgId = org._id;

    const unassignedPin = "7788";
    const testEmail = "test.queue.worker@hrm.internal";

    // 1. Setup Test Employee WITHOUT PIN
    await usersCol.deleteOne({ email: testEmail });
    const userRes = await usersCol.insertOne({
        institute: orgId,
        email: testEmail,
        role: "staff",
        profile: { firstName: "Queue", lastName: "Worker" },
        hrDetails: { biometricId: null },
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    const staffId = userRes.insertedId;
    console.log("1. Created employee without PIN.");

    // 2. Ingest Unmatched Punch Event
    await rawEventsCol.deleteMany({ pin: unassignedPin });
    const localTime = "2026-11-26 09:30:00";
    const occurredAt = new Date(`${localTime.replace(" ", "T")}+05:30`);

    const rawEventRes = await rawEventsCol.insertOne({
        deviceId: "MB400TEST99",
        pin: unassignedPin,
        occurredAt,
        deviceLocalTime: localTime,
        status: "0",
        verifyMode: "1",
        source: "adms",
        rawLine: `${unassignedPin}\t${localTime}\t0\t1\t0\t0\t0`,
        state: "unmatched",
        error: `No active employee registered with Biometric ID ${unassignedPin}`,
        receivedAt: new Date()
    });
    const eventId = rawEventRes.insertedId;
    console.log("2. Seeded unmatched punch event in review queue.");

    // 3. Verify Query finds the unmatched event
    const unmatchedEvents = await rawEventsCol.find({
        state: { $in: ["unmatched", "needs_review"] }
    }).toArray();
    assert(unmatchedEvents.some(e => e._id.toString() === eventId.toString()), "Event must appear in review queue");
    console.log("3. Verified unmatched event surfaced in review query.");

    // 4. Link Event PIN to Employee
    await usersCol.updateOne(
        { _id: staffId },
        { $set: { "hrDetails.biometricId": unassignedPin } }
    );
    await rawEventsCol.updateMany(
        { pin: unassignedPin, state: { $in: ["unmatched", "needs_review"] } },
        { $set: { state: "pending", error: null } }
    );
    console.log("4. Linked PIN 7788 to employee and reset status to pending.");

    // 5. Run Processor to Apply
    const { processPendingRawEvents } = await import("../services/biometricProcessor.js");
    await processPendingRawEvents();

    const appliedEvent = await rawEventsCol.findOne({ _id: eventId });
    assert.strictEqual(appliedEvent.state, "applied", "Linked event must transition to applied");
    assert(appliedEvent.attendanceId, "Must have attendance record created");

    const attRecord = await attendanceCol.findOne({ _id: appliedEvent.attendanceId });
    assert(attRecord, "Attendance doc must exist");
    assert.strictEqual(attRecord.staff.toString(), staffId.toString());
    console.log("5. Processor successfully reconciled attendance for newly linked employee:", attRecord.status, "at", attRecord.checkInTime);

    // 6. Cleanup
    await usersCol.deleteOne({ _id: staffId });
    await rawEventsCol.deleteMany({ pin: unassignedPin });
    if (appliedEvent.attendanceId) {
        await attendanceCol.deleteOne({ _id: appliedEvent.attendanceId });
    }
    console.log("6. Cleaned up test records.");

    console.log("=== FEATURE 3 SELF-CHECK PASSED ===");
    process.exit(0);
}

run().catch(err => {
    console.error("Self-Check Failed:", err);
    process.exit(1);
});
