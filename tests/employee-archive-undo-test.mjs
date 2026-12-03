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
    console.log("=== Running Employee Archive & Undo (Restore) Self-Check ===");
    await mongoose.connect(MONGODB_URI);

    const db = mongoose.connection.db;
    const usersCol = db.collection("users");
    const institutesCol = db.collection("institutes");

    const org = await institutesCol.findOne({ status: "active" }) || await institutesCol.findOne();
    assert(org, "Active institute must exist");

    const testEmail = "test.archive.undo@hrm.internal";
    await usersCol.deleteOne({ email: testEmail });

    // 1. Create employee
    const userRes = await usersCol.insertOne({
        institute: org._id,
        email: testEmail,
        role: "staff",
        profile: { firstName: "Undo", lastName: "Tester" },
        deletedAt: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    const staffId = userRes.insertedId.toString();
    console.log("1. Created test employee:", staffId);

    // 2. Archive (DELETE)
    const delRes = await fetch(`http://localhost:3002/api/v1/hr/staff/${staffId}`, {
        method: "DELETE"
    });
    assert.strictEqual(delRes.status, 200, "DELETE must return 200");
    const archivedUser = await usersCol.findOne({ _id: userRes.insertedId });
    assert(archivedUser.deletedAt != null, "User must have deletedAt set after archive");
    console.log("2. Verified employee archived (soft-deleted).");

    // 3. Undo / Restore (PATCH with restore: true)
    const restoreRes = await fetch(`http://localhost:3002/api/v1/hr/staff/${staffId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true })
    });
    assert.strictEqual(restoreRes.status, 200, "Restore PATCH must return 200");
    const restoredUser = await usersCol.findOne({ _id: userRes.insertedId });
    assert.strictEqual(restoredUser.deletedAt, null, "User must have deletedAt reset to null");
    assert.strictEqual(restoredUser.isActive, true, "User must be active");
    console.log("3. Verified employee restored successfully via Undo action.");

    // Clean up
    await usersCol.deleteOne({ _id: userRes.insertedId });
    await mongoose.disconnect();
    console.log("=== ARCHIVE & UNDO SELF-CHECK PASSED ===");
}

run().catch(err => {
    console.error("Test Failed:", err);
    process.exit(1);
});
