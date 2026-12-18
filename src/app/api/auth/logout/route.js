import { NextResponse } from "next/server";
import { clearSessionCookie, getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request) {
  try {
    const user = await getServerSession();
    await clearSessionCookie();

    if (user) {
      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "AUTH_LOGOUT",
        entityType: "User",
        entityId: user.id,
        request,
      });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Logout error:", error);
    await clearSessionCookie();
    return NextResponse.json({ ok: true }, { status: 200 });
  }
}
