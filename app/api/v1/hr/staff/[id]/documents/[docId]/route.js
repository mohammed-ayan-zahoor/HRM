import { NextResponse } from "next/server";
import { getAuthScope, requireRole, requireSelfOrRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import mongoose from "mongoose";
import fs from "fs/promises";
import path from "path";

export async function GET(req, { params }) {
  try {
    const scope = await getAuthScope();
    const { instituteId } = scope;
    const resolved = await (params instanceof Promise ? params : Promise.resolve(params));
    const { id, docId } = resolved || {};
    if (!id || !mongoose.Types.ObjectId.isValid(id) || !docId || !mongoose.Types.ObjectId.isValid(docId)) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }
    const denied = requireSelfOrRole(scope, id);
    if (denied) return denied;

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null })
      .select("hrDetails.documents")
      .lean();
    if (!staff) return NextResponse.json({ error: "Staff member not found" }, { status: 404 });

    const doc = (staff.hrDetails?.documents || []).find((d) => String(d._id) === String(docId));
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const absPath = path.resolve(process.cwd(), doc.storagePath);
    const uploadsRoot = path.resolve(process.cwd(), "uploads", "hr-docs");
    if (!absPath.startsWith(uploadsRoot)) {
      return NextResponse.json({ error: "Invalid document path" }, { status: 403 });
    }

    const fileBuffer = await fs.readFile(absPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${doc.fileName || "document"}"`,
      },
    });
  } catch (error) {
    console.error("Error downloading document:", error);
    return NextResponse.json({ error: "Failed to download document" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope);
    if (denied) return denied;
    const { instituteId } = scope;

    const resolved = await (params instanceof Promise ? params : Promise.resolve(params));
    const { id, docId } = resolved || {};
    if (!id || !mongoose.Types.ObjectId.isValid(id) || !docId || !mongoose.Types.ObjectId.isValid(docId)) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null });
    if (!staff) return NextResponse.json({ error: "Staff member not found" }, { status: 404 });

    const docs = staff.hrDetails?.documents || [];
    const idx = docs.findIndex((d) => String(d._id) === String(docId));
    if (idx === -1) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const [removed] = docs.splice(idx, 1);
    await staff.save();

    try {
      const absPath = path.resolve(process.cwd(), removed.storagePath);
      const uploadsRoot = path.resolve(process.cwd(), "uploads", "hr-docs");
      if (absPath.startsWith(uploadsRoot)) {
        await fs.unlink(absPath);
      }
    } catch {}

    return NextResponse.json({ message: "Document deleted" });
  } catch (error) {
    console.error("Error deleting document:", error);
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 });
  }
}
