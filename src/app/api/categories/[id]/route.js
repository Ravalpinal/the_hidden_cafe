import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { categorySchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { generateUniqueCategorySlug } from "@/services/menu.service";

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

    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    const data = parsed.data;
    const slug =
      data.name !== existing.name
        ? await generateUniqueCategorySlug(user.cafeId, data.name, existing.id)
        : existing.slug;

    const updated = await prisma.category.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        slug,
        description: data.description || null,
        imageUrl: data.imageUrl || null,
        sortOrder: data.sortOrder,
        isActive: data.isActive,
        ...(data.isArchived !== undefined ? { isArchived: data.isArchived } : {}),
      },
      include: {
        _count: {
          select: { products: { where: { isArchived: false } } },
        },
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "CATEGORY_UPDATED",
      entityType: "Category",
      entityId: updated.id,
      metadata: {
        name: updated.name,
        isActive: updated.isActive,
        isArchived: updated.isArchived,
      },
      request,
    });

    return NextResponse.json(
      {
        category: {
          id: updated.id,
          cafeId: updated.cafeId,
          name: updated.name,
          slug: updated.slug,
          description: updated.description || "",
          imageUrl: updated.imageUrl || "",
          sortOrder: updated.sortOrder,
          isActive: updated.isActive,
          isArchived: updated.isArchived,
          productCount: updated._count.products,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json(
      { error: "Failed to update category" },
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
    const existing = await prisma.category.findFirst({
      where: { id, cafeId: user.cafeId },
      include: {
        _count: {
          select: { products: { where: { isArchived: false } } },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    if (existing._count.products > 0) {
      return NextResponse.json(
        {
          error: `Cannot archive category while ${existing._count.products} active product(s) belong to it. Archive or reassign those products first.`,
        },
        { status: 400 }
      );
    }

    await prisma.category.update({
      where: { id: existing.id },
      data: {
        isArchived: true,
        isActive: false,
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "CATEGORY_ARCHIVED",
      entityType: "Category",
      entityId: existing.id,
      metadata: { name: existing.name },
      request,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Archive category error:", error);
    return NextResponse.json(
      { error: "Failed to archive category" },
      { status: 500 }
    );
  }
}
