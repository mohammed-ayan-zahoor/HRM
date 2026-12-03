import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { createAuditLog } from "@/services/auditService";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

export async function POST(req, { params }) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope, ["super_admin", "admin"]);
    if (denied) return denied;

    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const id = resolvedParams?.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
    }

    const { password } = await req.json();
    const trimmed = typeof password === "string" ? password.trim() : "";
    if (trimmed.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: scope.instituteId, deletedAt: null });
    if (!staff) {
      return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
    }

    staff.passwordHash = await bcrypt.hash(trimmed, 10);
    await staff.save();

    try {
      await createAuditLog({
        actor: scope.user.id,
        action: "hr.staff.password_reset",
        resource: { type: "User", id: staff._id },
        institute: scope.instituteId,
        details: { staffEmail: staff.email },
      });
    } catch (_) {}

    return NextResponse.json({ message: "Password updated successfully" });
  } catch (error) {
    console.error("Failed to update staff password:", error);
    return NextResponse.json({ error: "Failed to update password" }, { status: 500 });
  }
}
