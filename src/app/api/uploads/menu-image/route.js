import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";

const ALLOWED_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request) {
  const { errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "Please select an image file" },
        { status: 400 }
      );
    }

    const extension = ALLOWED_MIME_TYPES[file.type];
    if (!extension) {
      return NextResponse.json(
        { error: "Only JPG, PNG, and WebP images are supported" },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Image must be 2 MB or smaller" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `menu-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${extension}`;

    // Optional Supabase Storage upload when configured in .env
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "menu-images";

    if (supabaseUrl && supabaseServiceKey) {
      const uploadUrl = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${bucket}/${fileName}`;
      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${supabaseServiceKey}`,
          "Content-Type": file.type,
          "x-upsert": "true",
        },
        body: buffer,
      });

      if (!uploadRes.ok) {
        const msg = await uploadRes.text();
        console.error("Supabase Storage upload failed:", msg);
        return NextResponse.json(
          { error: "Cloud storage upload failed" },
          { status: 502 }
        );
      }

      const publicUrl = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${fileName}`;
      return NextResponse.json({ url: publicUrl, storage: "supabase" }, { status: 201 });
    }

    // Local fallback for development when cloud storage env vars are unset
    const uploadDir = path.join(process.cwd(), "public", "uploads", "menu");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, fileName), buffer);

    return NextResponse.json(
      { url: `/uploads/menu/${fileName}`, storage: "local" },
      { status: 201 }
    );
  } catch (error) {
    console.error("Menu image upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}
