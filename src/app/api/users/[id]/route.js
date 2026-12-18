import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { updateUserSchema } from "@/lib/validations";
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

export async function PATCH(request, context) {
  const { user: actor, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        cafeId: actor.cafeId,
        deletedAt: null,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const data = parsed.data;
    if (existing.id === actor.id) {
      if (data.isActive === false) {
        return NextResponse.json(
          { error: "You cannot deactivate your own owner account" },
          { status: 400 }
        );
      }
      if (data.role && data.role !== USER_ROLES.OWNER) {
        return NextResponse.json(
          { error: "You cannot demote your own owner account" },
          { status: 400 }
        );
      }
    }

    const nextRole = data.role ?? existing.role;
    let nextCollectPayment =
      data.canCollectPayment !== undefined
        ? data.canCollectPayment
        : existing.canCollectPayment;

    if (nextRole === USER_ROLES.OWNER || nextRole === USER_ROLES.MANAGER) {
      nextCollectPayment = true;
    } else if (nextRole === USER_ROLES.KITCHEN) {
      nextCollectPayment = false;
    }

    const updatePayload = {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.role !== undefined ? { role: data.role } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      canCollectPayment: nextCollectPayment,
    };

    if (data.password && data.password.length >= 8) {
      updatePayload.passwordHash = await hashPassword(data.password);
    }

    const updatedUser = await prisma.user.update({
      where: { id: existing.id },
      data: updatePayload,
      select: USER_PUBLIC_SELECT,
    });

    await recordAuditLog({
      cafeId: actor.cafeId,
      userId: actor.id,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: updatedUser.id,
      metadata: {
        role: updatedUser.role,
        isActive: updatedUser.isActive,
        canCollectPayment: updatedUser.canCollectPayment,
        passwordReset: Boolean(data.password),
      },
      request,
    });

    return NextResponse.json({ user: updatedUser }, { status: 200 });
  } catch (error) {
    console.error("Update user error:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, context) {
  const { user: actor, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    if (id === actor.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        cafeId: actor.cafeId,
        deletedAt: null,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.user.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        deletedAt: new Date(),
      },
    });

    await recordAuditLog({
      cafeId: actor.cafeId,
      userId: actor.id,
      action: "USER_DEACTIVATED",
      entityType: "User",
      entityId: existing.id,
      metadata: { targetEmail: existing.email },
      request,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Delete user error:", error);
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
}
