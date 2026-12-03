import { NextResponse } from "next/server";
import { getAuthScope, requireRole, requireSelfOrRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { createAuditLog } from "@/services/auditService";
import mongoose from "mongoose";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export async function GET(req, { params }) {
  try {
    const scope = await getAuthScope();
    const { instituteId } = scope;
    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const id = resolvedParams?.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
    }
    const denied = requireSelfOrRole(scope, id);
    if (denied) return denied;

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null })
      .select("hrDetails.documents")
      .lean();
    if (!staff) return NextResponse.json({ error: "Staff member not found" }, { status: 404 });

    return NextResponse.json({ documents: staff.hrDetails?.documents || [] });
  } catch (error) {
    console.error("Error listing documents:", error);
    return NextResponse.json({ error: "Failed to list documents" }, { status: 500 });
  }
}

export async function POST(req, { params }) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope);
    if (denied) return denied;
    const { instituteId, user } = scope;

    const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
    const id = resolvedParams?.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const title = String(formData.get("title") || "").trim();
    const category = String(formData.get("category") || "Other").trim();

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "File is required" }, { status: 400 });
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, DOCX" },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "File size exceeds 5 MB limit" }, { status: 400 });
    }

    await connectDB();
    const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null });
    if (!staff) return NextResponse.json({ error: "Staff member not found" }, { status: 404 });

    const safeOriginal = path.basename(file.name || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${safeOriginal}`;
    const relDir = path.join("uploads", "hr-docs", String(instituteId), String(id));
    const absDir = path.join(process.cwd(), relDir);
    await fs.mkdir(absDir, { recursive: true });

    const buffer = Buffer.from(await file.arrayBuffer());
    const relPath = path.join(relDir, uniqueName);
    await fs.writeFile(path.join(process.cwd(), relPath), buffer);

    if (!staff.hrDetails) staff.hrDetails = {};
    if (!Array.isArray(staff.hrDetails.documents)) staff.hrDetails.documents = [];
    const docEntry = {
      title: title || safeOriginal,
      category: category || "Other",
      fileName: safeOriginal,
      mimeType: file.type,
      size: file.size,
      storagePath: relPath,
      uploadedBy: user?.id || user?._id || null,
      uploadedAt: new Date(),
    };
    staff.hrDetails.documents.push(docEntry);
    await staff.save();

    const savedDoc = staff.hrDetails.documents[staff.hrDetails.documents.length - 1];
    try {
      await createAuditLog({
        actor: user?.id || user?._id || "system",
        action: "hr.staff.document.upload",
        resource: { type: "User", id: staff._id },
        institute: instituteId,
        details: { docId: savedDoc._id, title: savedDoc.title, category: savedDoc.category },
      });
    } catch {}

    return NextResponse.json({ document: savedDoc }, { status: 201 });
  } catch (error) {
    console.error("Error uploading document:", error);
    return NextResponse.json({ error: "Failed to upload document" }, { status: 500 });
  }
}
