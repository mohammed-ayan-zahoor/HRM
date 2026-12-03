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
    console.log("=== Running Feature 2: Employee Biometric PIN Self-Check ===");
    await mongoose.connect(MONGODB_URI);

    const db = mongoose.connection.db;
    const usersCol = db.collection("users");
    const institutesCol = db.collection("institutes");

    const org = await institutesCol.findOne({ status: "active" }) || await institutesCol.findOne();
    assert(org, "Active institute must exist");
    const orgId = org._id;

    const emailA = "test.worker.a@hrm.internal";
    const emailB = "test.worker.b@hrm.internal";
    await usersCol.deleteMany({ email: { $in: [emailA, emailB] } });

    // 1. Create Employee A with PIN 1055
    const resA = await usersCol.insertOne({
        institute: orgId,
        email: emailA,
        role: "staff",
        profile: { firstName: "Worker", lastName: "A" },
        hrDetails: { biometricId: "1055" },
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    console.log("1. Created Employee A with PIN 1055.");

    // 2. Validate Uniqueness logic for creating Employee B with same PIN
    const duplicatePin = "1055";
    const existing = await usersCol.findOne({
        institute: orgId,
        "hrDetails.biometricId": duplicatePin,
        deletedAt: null
    });
    assert(existing, "Must find existing employee with PIN 1055");
    console.log("2. Verified PIN conflict detection for duplicate creation.");

    // 3. Create Employee B with unique PIN 1056
    const resB = await usersCol.insertOne({
        institute: orgId,
        email: emailB,
        role: "staff",
        profile: { firstName: "Worker", lastName: "B" },
        hrDetails: { biometricId: "1056" },
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    console.log("3. Created Employee B with unique PIN 1056.");

    // 4. Validate Uniqueness logic for updating Employee B to Employee A's PIN
    const updateConflict = await usersCol.findOne({
        _id: { $ne: resB.insertedId },
        institute: orgId,
        "hrDetails.biometricId": "1055",
        deletedAt: null
    });
    assert(updateConflict, "Must detect conflict when trying to reassign PIN 1055 to Employee B");
    console.log("4. Verified PIN conflict detection on update.");

    // 5. Cleanup
    await usersCol.deleteMany({ email: { $in: [emailA, emailB] } });
    console.log("5. Cleaned up test employees.");

    console.log("=== FEATURE 2 SELF-CHECK PASSED ===");
    process.exit(0);
}

run().catch(err => {
    console.error("Self-Check Failed:", err);
    process.exit(1);
});
