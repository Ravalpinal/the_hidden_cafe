import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { productSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  generateUniqueProductSlug,
  listAdminProducts,
  serializeProduct,
} from "@/services/menu.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const categoryId = request.nextUrl.searchParams.get("categoryId") || null;
  const search = request.nextUrl.searchParams.get("search") || "";
  const includeArchived =
    request.nextUrl.searchParams.get("includeArchived") === "true";

  const products = await listAdminProducts(user.cafeId, {
    categoryId,
    search,
    includeArchived,
  });

  return NextResponse.json({ products }, { status: 200 });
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

    const parsed = productSchema.safeParse(body);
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

    const category = await prisma.category.findFirst({
      where: { id: data.categoryId, cafeId: user.cafeId, isArchived: false },
      select: { id: true },
    });
    if (!category) {
      return NextResponse.json(
        { error: "Selected category does not exist or is archived" },
        { status: 400 }
      );
    }

    if (data.addOns.length > 0) {
      const addOnIds = data.addOns.map((a) => a.addOnId);
      const validCount = await prisma.addOn.count({
        where: { id: { in: addOnIds }, cafeId: user.cafeId, isArchived: false },
      });
      if (validCount !== new Set(addOnIds).size) {
        return NextResponse.json(
          { error: "One or more selected add-ons are invalid" },
          { status: 400 }
        );
      }
    }

    const slug = await generateUniqueProductSlug(user.cafeId, data.name);

    const normalizedVariants = [...data.variants];
    if (
      normalizedVariants.length > 0 &&
      !normalizedVariants.some((v) => v.isDefault)
    ) {
      normalizedVariants[0].isDefault = true;
    }

    const created = await prisma.$transaction(
      async (tx) => {
        const product = await tx.product.create({
          data: {
            cafeId: user.cafeId,
            categoryId: data.categoryId,
            name: data.name,
            slug,
            description: data.description || null,
            basePrice: data.basePrice.toFixed(2),
            priceLabel: data.priceLabel || null,
            imageUrl: data.imageUrl || null,
            foodType: data.foodType,
            isAvailable: data.isAvailable,
            isFeatured: data.isFeatured,
            sortOrder: data.sortOrder,
          },
        });

        await Promise.all([
          normalizedVariants.length > 0
            ? tx.productVariant.createMany({
                data: normalizedVariants.map((variant, index) => ({
                  productId: product.id,
                  name: variant.name,
                  price: variant.price.toFixed(2),
                  isDefault: Boolean(variant.isDefault),
                  isAvailable: Boolean(variant.isAvailable),
                  sortOrder: variant.sortOrder ?? index,
                })),
              })
            : Promise.resolve(),
          data.addOns.length > 0
            ? tx.productAddOn.createMany({
                data: data.addOns.map((link) => ({
                  productId: product.id,
                  addOnId: link.addOnId,
                  maxQuantity: link.maxQuantity ?? 2,
                  isRequired: Boolean(link.isRequired),
                  customPrice:
                    link.customPrice !== null && link.customPrice !== undefined
                      ? Number(link.customPrice).toFixed(2)
                      : null,
                })),
              })
            : Promise.resolve(),
        ]);

        return tx.product.findUnique({
          where: { id: product.id },
          include: {
            category: { select: { id: true, name: true } },
            variants: { orderBy: [{ sortOrder: "asc" }, { price: "asc" }] },
            productAddOns: {
              include: { addOn: true },
              orderBy: { addOn: { name: "asc" } },
            },
          },
        });
      },
      { maxWait: 10000, timeout: 20000 }
    );

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: created.id,
      metadata: {
        name: created.name,
        basePrice: Number(created.basePrice),
        variantsCount: created.variants.length,
        addOnsCount: created.productAddOns.length,
      },
      request,
    });

    return NextResponse.json(
      { product: serializeProduct(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}
