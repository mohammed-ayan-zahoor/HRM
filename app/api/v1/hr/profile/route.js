import { NextResponse } from "next/server";
import { getAuthScope } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function GET() {
  try {
    const scope = await getAuthScope();
    await connectDB();

    const user = await User.findOne({ _id: scope.user.id, deletedAt: null })
      .select("email role profile")
      .lean();

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({
      profile: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        firstName: user.profile?.firstName || "",
        lastName: user.profile?.lastName || "",
        phone: user.profile?.phone || "",
        avatar: user.profile?.avatar || null,
      },
    });
  } catch (error) {
    console.error("GET /api/v1/hr/profile error:", error);
    return NextResponse.json({ error: "Failed to load profile" }, { status: error.status || 500 });
  }
}

export async function PATCH(req) {
  try {
    const scope = await getAuthScope();
    await connectDB();

    const user = await User.findOne({ _id: scope.user.id, deletedAt: null }).select("+passwordHash");
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    let firstName, lastName, email, phone, currentPassword, newPassword, avatarFile;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      firstName = formData.get("firstName");
      lastName = formData.get("lastName");
      email = formData.get("email");
      phone = formData.get("phone");
      currentPassword = formData.get("currentPassword");
      newPassword = formData.get("newPassword");
      avatarFile = formData.get("avatar");
    } else {
      const body = await req.json();
      ({ firstName, lastName, email, phone, currentPassword, newPassword } = body);
    }

    // 1. Profile fields
    if (firstName !== undefined && firstName !== null) {
      const trimmedFirst = String(firstName).trim();
      if (!trimmedFirst) {
        return NextResponse.json({ error: "First name cannot be empty" }, { status: 400 });
      }
      user.profile.firstName = trimmedFirst;
    }
    if (lastName !== undefined && lastName !== null) {
      user.profile.lastName = String(lastName).trim();
    }
    if (phone !== undefined && phone !== null) {
      user.profile.phone = String(phone).trim();
    }
    if (email !== undefined && email !== null) {
      const normalizedEmail = String(email).toLowerCase().trim();
      if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
        return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
      }
      if (normalizedEmail !== user.email) {
        const existing = await User.exists({
          email: normalizedEmail,
          deletedAt: null,
          _id: { $ne: user._id },
        });
        if (existing) {
          return NextResponse.json({ error: "Email is already in use by another account" }, { status: 400 });
        }
        user.email = normalizedEmail;
      }
    }

    // 2. Avatar upload
    if (avatarFile && typeof avatarFile !== "string" && avatarFile.size > 0) {
      const ext = ALLOWED_IMAGE_TYPES.get(avatarFile.type);
      if (!ext) {
        return NextResponse.json({ error: "Avatar must be JPG, PNG, or WEBP" }, { status: 400 });
      }
      if (avatarFile.size > MAX_AVATAR_BYTES) {
        return NextResponse.json({ error: "Avatar image must be under 2 MB" }, { status: 400 });
      }

      const dir = path.join(process.cwd(), "uploads", "avatars");
      await fs.mkdir(dir, { recursive: true });

      // Remove old local avatar files for this user
      try {
        const existingFiles = await fs.readdir(dir);
        const prefix = `${user._id.toString()}_`;
        await Promise.all(
          existingFiles
            .filter((f) => f.startsWith(prefix))
            .map((f) => fs.unlink(path.join(dir, f)).catch(() => {}))
        );
      } catch {}

      const fileName = `${user._id.toString()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
      const buffer = Buffer.from(await avatarFile.arrayBuffer());
      await fs.writeFile(path.join(dir, fileName), buffer);

      user.profile.avatar = `/api/v1/hr/profile/avatar?file=${encodeURIComponent(fileName)}`;
    }

    // 3. Password change
    if (newPassword !== undefined && newPassword !== null && String(newPassword).length > 0) {
      const trimmedNew = String(newPassword).trim();
      if (trimmedNew.length < 8) {
        return NextResponse.json({ error: "New password must be at least 8 characters" }, { status: 400 });
      }
      if (!currentPassword || !(await bcrypt.compare(String(currentPassword), user.passwordHash))) {
        return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
      }
      user.passwordHash = await bcrypt.hash(trimmedNew, 10);
    }

    await user.save();

    const fullName = `${user.profile?.firstName || ""} ${user.profile?.lastName || ""}`.trim() || user.email;
    return NextResponse.json({
      message: "Profile updated successfully",
      profile: {
        id: user._id.toString(),
        name: fullName,
        email: user.email,
        role: user.role,
        firstName: user.profile?.firstName || "",
        lastName: user.profile?.lastName || "",
        phone: user.profile?.phone || "",
        avatar: user.profile?.avatar || null,
      },
    });
  } catch (error) {
    console.error("PATCH /api/v1/hr/profile error:", error);
    return NextResponse.json({ error: error.message || "Failed to update profile" }, { status: error.status || 500 });
  }
}
