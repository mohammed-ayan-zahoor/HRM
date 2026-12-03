import { NextResponse } from "next/server";
import { getAuthScope } from "@/lib/getAuthScope";
import fs from "fs/promises";
import path from "path";

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(req) {
  try {
    await getAuthScope();
    const { searchParams } = new URL(req.url);
    const file = searchParams.get("file");

    if (!file || !/^[a-zA-Z0-9_]+\.(jpg|jpeg|png|webp)$/.test(file)) {
      return NextResponse.json({ error: "Invalid avatar file" }, { status: 400 });
    }

    const avatarsRoot = path.resolve(process.cwd(), "uploads", "avatars");
    const absPath = path.resolve(avatarsRoot, file);
    if (!absPath.startsWith(avatarsRoot + path.sep)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const buffer = await fs.readFile(absPath);
    const ext = path.extname(file).toLowerCase();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": MIME_BY_EXT[ext] || "image/png",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Avatar not found" }, { status: 404 });
  }
}
