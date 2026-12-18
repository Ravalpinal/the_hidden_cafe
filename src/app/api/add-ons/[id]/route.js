import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { addOnSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function PUT(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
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

    const parsed = addOnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.addOn.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Add-on not found" }, { status: 404 });
    }

    const data = parsed.data;
    const updated = await prisma.addOn.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        type: data.type,
        price: data.price.toFixed(2),
        foodType: data.foodType,
        isAvailable: data.isAvailable,
        ...(data.isArchived !== undefined ? { isArchived: data.isArchived } : {}),
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "ADDON_UPDATED",
      entityType: "AddOn",
      entityId: updated.id,
      metadata: { name: updated.name, price: Number(updated.price) },
      request,
    });

    return NextResponse.json(
      {
        addOn: {
          id: updated.id,
          cafeId: updated.cafeId,
          name: updated.name,
          type: updated.type,
          price: Number(updated.price),
          foodType: updated.foodType,
          isAvailable: updated.isAvailable,
          isArchived: updated.isArchived,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update add-on error:", error);
    return NextResponse.json(
      { error: "Failed to update add-on" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.addOn.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Add-on not found" }, { status: 404 });
    }

    await prisma.addOn.update({
      where: { id: existing.id },
      data: {
        isArchived: true,
        isAvailable: false,
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "ADDON_ARCHIVED",
      entityType: "AddOn",
      entityId: existing.id,
      metadata: { name: existing.name },
      request,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Archive add-on error:", error);
    return NextResponse.json(
      { error: "Failed to archive add-on" },
      { status: 500 }
    );
  }
}
