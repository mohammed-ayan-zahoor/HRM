import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getTenantScope } from "@/lib/tenant";
import mongoose from "mongoose";

export const ADMIN_HR_ROLES = ["super_admin", "admin", "hr"];

/**
 * Universal auth & single-tenant scope resolver for HRM API routes.
 */
export async function getAuthScope() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }

  const { instituteId, user } = await getTenantScope(session);
  const effectiveUser = session.user || user;
  if (!effectiveUser.id && effectiveUser._id) {
    effectiveUser.id = effectiveUser._id.toString();
  }
  if (!effectiveUser._id && effectiveUser.id) {
    effectiveUser._id = new mongoose.Types.ObjectId(effectiveUser.id);
  }

  const role = String(effectiveUser?.role || "").toLowerCase();
  const isAdmin = ADMIN_HR_ROLES.includes(role);

  return {
    session,
    user: effectiveUser,
    role,
    instituteId: new mongoose.Types.ObjectId(instituteId),
    instituteIdStr: instituteId.toString(),
    isAdmin,
  };
}

/**
 * Enforce role check on HR API routes. Returns a 403 NextResponse if forbidden, or null if allowed.
 */
export function requireRole(scope, allowedRoles = ADMIN_HR_ROLES) {
  const role = String(scope?.role || scope?.user?.role || "").toLowerCase();
  if (!allowedRoles.includes(role)) {
    return NextResponse.json(
      { error: "Forbidden: insufficient permissions" },
      { status: 403 }
    );
  }
  return null;
}

/**
 * Allow either an allowed HR/Admin role OR the user reading their own record.
 */
export function requireSelfOrRole(scope, targetUserId, allowedRoles = ADMIN_HR_ROLES) {
  const role = String(scope?.role || scope?.user?.role || "").toLowerCase();
  if (allowedRoles.includes(role)) return null;
  const selfId = String(scope?.user?.id || scope?.user?._id || "");
  if (selfId && targetUserId && selfId === String(targetUserId)) return null;
  return NextResponse.json(
    { error: "Forbidden: insufficient permissions" },
    { status: 403 }
  );
}
