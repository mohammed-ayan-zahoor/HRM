import { NextResponse } from "next/server";
import { getAuthScope, requireSelfOrRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import mongoose from "mongoose";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(req, { params }) {
  try {
    const scope = await getAuthScope();
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const id = resolvedParams?.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
    }
    const denied = requireSelfOrRole(scope, id);
    if (denied) return denied;

    const formData = await req.formData();
    const file = formData.get("avatar");
    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json({ error: "Photo file is required" }, { status: 400 });
    }

    const ext = ALLOWED_IMAGE_TYPES.get(file.type);
    if (!ext) {
      return NextResponse.json({ error: "Photo must be JPG, PNG, or WEBP" }, { status: 400 });
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: "Photo must be under 2 MB" }, { status: 400 });
    }

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: scope.instituteId, deletedAt: null });
    if (!staff) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const dir = path.join(process.cwd(), "uploads", "avatars");
    await fs.mkdir(dir, { recursive: true });

    try {
      const existingFiles = await fs.readdir(dir);
      const prefix = `${staff._id.toString()}_`;
      await Promise.all(
        existingFiles
          .filter((f) => f.startsWith(prefix))
          .map((f) => fs.unlink(path.join(dir, f)).catch(() => {}))
      );
    } catch {}

    const fileName = `${staff._id.toString()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(dir, fileName), buffer);

    const avatarUrl = `/api/v1/hr/profile/avatar?file=${encodeURIComponent(fileName)}`;
    staff.profile.avatar = avatarUrl;
    await staff.save();

    return NextResponse.json({ avatar: avatarUrl });
  } catch (error) {
    console.error("POST /api/v1/hr/staff/[id]/avatar error:", error);
    return NextResponse.json({ error: "Failed to upload photo" }, { status: error.status || 500 });
  }
}
