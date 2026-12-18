import crypto from "node:crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { hasAllowedRole } from "@/lib/rbac";

/**
 * Verifies the printer agent secret header using constant-time comparison
 * and resolves the target cafeId.
 */
export async function authenticatePrinterAgent(request) {
  const configuredSecret = process.env.PRINTER_AGENT_SECRET;
  const providedSecret = request.headers.get("x-printer-agent-secret");

  if (!configuredSecret || !providedSecret) {
    return null;
  }

  const a = Buffer.from(configuredSecret, "utf8");
  const b = Buffer.from(providedSecret, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const cafeSlug = request.headers.get("x-cafe-slug");
  const cafe = await prisma.cafe.findFirst({
    where: {
      isActive: true,
      ...(cafeSlug ? { slug: cafeSlug } : {}),
    },
    select: { id: true, name: true, slug: true },
  });

  return cafe;
}

/**
 * Authorizes either an authenticated staff user with allowedRoles or the
 * local thermal printer agent presenting a valid PRINTER_AGENT_SECRET.
 */
export async function requirePrintApiAccess(request, allowedRoles = []) {
  const user = await getServerSession();
  if (user) {
    if (!hasAllowedRole(user, allowedRoles)) {
      return {
        errorResponse: NextResponse.json(
          { error: "Forbidden: insufficient role permissions" },
          { status: 403 }
        ),
      };
    }
    return { mode: "USER", user, cafeId: user.cafeId, errorResponse: null };
  }

  const printerCafe = await authenticatePrinterAgent(request);
  if (printerCafe) {
    return {
      mode: "PRINTER_AGENT",
      user: null,
      cafeId: printerCafe.id,
      errorResponse: null,
    };
  }

  return {
    errorResponse: NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    ),
  };
}
