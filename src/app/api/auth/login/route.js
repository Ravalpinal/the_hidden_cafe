import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { createSessionCookie, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getDefaultHomeForRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const body = await request.json().catch(() => null);

    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const rate = checkRateLimit(`login:${ip}:${email}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a minute and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        cafeId: true,
        name: true,
        email: true,
        passwordHash: true,
        role: true,
        canCollectPayment: true,
        isActive: true,
        deletedAt: true,
        cafe: {
          select: {
            id: true,
            name: true,
            city: true,
            currency: true,
          },
        },
      },
    });

    if (!user || user.deletedAt) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "AUTH_LOGIN_BLOCKED_INACTIVE",
        entityType: "User",
        entityId: user.id,
        request,
      });
      return NextResponse.json(
        { error: "Your account is deactivated. Please contact the cafe owner." },
        { status: 403 }
      );
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches) {
      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "AUTH_LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        request,
      });
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await createSessionCookie(user);

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "AUTH_LOGIN_SUCCESS",
      entityType: "User",
      entityId: user.id,
      metadata: { role: user.role },
      request,
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          cafeId: user.cafeId,
          name: user.name,
          email: user.email,
          role: user.role,
          canCollectPayment: user.canCollectPayment,
          cafe: user.cafe,
        },
        redirectTo: getDefaultHomeForRole(user.role),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Unable to process login right now" },
      { status: 500 }
    );
  }
}
