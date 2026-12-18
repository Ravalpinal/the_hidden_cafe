import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { categorySchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  generateUniqueCategorySlug,
  listAdminCategories,
} from "@/services/menu.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const includeArchived =
    request.nextUrl.searchParams.get("includeArchived") === "true";

  const categories = await listAdminCategories(user.cafeId, {
    includeArchived,
  });

  return NextResponse.json({ categories }, { status: 200 });
}

export async function POST(request) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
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

    const data = parsed.data;
    const slug = await generateUniqueCategorySlug(user.cafeId, data.name);

    const created = await prisma.category.create({
      data: {
        cafeId: user.cafeId,
        name: data.name,
        slug,
        description: data.description || null,
        imageUrl: data.imageUrl || null,
        sortOrder: data.sortOrder,
        isActive: data.isActive,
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
      action: "CATEGORY_CREATED",
      entityType: "Category",
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug },
      request,
    });

    return NextResponse.json(
      {
        category: {
          id: created.id,
          cafeId: created.cafeId,
          name: created.name,
          slug: created.slug,
          description: created.description || "",
          imageUrl: created.imageUrl || "",
          sortOrder: created.sortOrder,
          isActive: created.isActive,
          isArchived: created.isArchived,
          productCount: created._count.products,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 }
    );
  }
}
