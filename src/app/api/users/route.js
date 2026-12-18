import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { createUserSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const USER_PUBLIC_SELECT = {
  id: true,
  cafeId: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  canCollectPayment: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  const users = await prisma.user.findMany({
    where: {
      cafeId: user.cafeId,
      deletedAt: null,
    },
    select: USER_PUBLIC_SELECT,
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json({ users }, { status: 200 });
}

export async function POST(request) {
  const { user: actor, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { name, email, password, role, canCollectPayment } = parsed.data;

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, deletedAt: true },
    });

    if (existing && !existing.deletedAt) {
      return NextResponse.json(
        { error: "An active user with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const normalizedCollectPayment =
      role === USER_ROLES.OWNER || role === USER_ROLES.MANAGER
        ? true
        : role === USER_ROLES.KITCHEN
        ? false
        : Boolean(canCollectPayment);

    const createdUser = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            cafeId: actor.cafeId,
            name,
            passwordHash,
            role,
            canCollectPayment: normalizedCollectPayment,
            isActive: true,
            deletedAt: null,
          },
          select: USER_PUBLIC_SELECT,
        })
      : await prisma.user.create({
          data: {
            cafeId: actor.cafeId,
            name,
            email,
            passwordHash,
            role,
            canCollectPayment: normalizedCollectPayment,
            isActive: true,
          },
          select: USER_PUBLIC_SELECT,
        });

    await recordAuditLog({
      cafeId: actor.cafeId,
      userId: actor.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: createdUser.id,
      metadata: {
        targetEmail: createdUser.email,
        role: createdUser.role,
        canCollectPayment: createdUser.canCollectPayment,
      },
      request,
    });

    return NextResponse.json({ user: createdUser }, { status: 201 });
  } catch (error) {
    console.error("Create user error:", error);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}
