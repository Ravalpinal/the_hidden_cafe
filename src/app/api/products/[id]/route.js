import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { productSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  generateUniqueProductSlug,
  serializeProduct,
} from "@/services/menu.service";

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

    const existing = await prisma.product.findFirst({
      where: { id, cafeId: user.cafeId },
      include: { variants: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Fast availability or archive patch when full payload isn't sent
    if (
      body.quickToggle === true &&
      (body.isAvailable !== undefined || body.isArchived !== undefined)
    ) {
      const updatedQuick = await prisma.product.update({
        where: { id: existing.id },
        data: {
          ...(body.isAvailable !== undefined
            ? { isAvailable: Boolean(body.isAvailable) }
            : {}),
          ...(body.isArchived !== undefined
            ? { isArchived: Boolean(body.isArchived) }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true } },
          variants: { orderBy: [{ sortOrder: "asc" }, { price: "asc" }] },
          productAddOns: {
            include: { addOn: true },
            orderBy: { addOn: { name: "asc" } },
          },
        },
      });

      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "PRODUCT_UPDATED",
        entityType: "Product",
        entityId: updatedQuick.id,
        metadata: {
          isAvailable: updatedQuick.isAvailable,
          isArchived: updatedQuick.isArchived,
        },
        request,
      });

      return NextResponse.json(
        { product: serializeProduct(updatedQuick) },
        { status: 200 }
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

    const slug =
      data.name !== existing.name
        ? await generateUniqueProductSlug(user.cafeId, data.name, existing.id)
        : existing.slug;

    const normalizedVariants = [...data.variants];
    if (
      normalizedVariants.length > 0 &&
      !normalizedVariants.some((v) => v.isDefault)
    ) {
      normalizedVariants[0].isDefault = true;
    }

    const updated = await prisma.$transaction(
      async (tx) => {
        await tx.product.update({
          where: { id: existing.id },
          data: {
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
            ...(data.isArchived !== undefined
              ? { isArchived: data.isArchived }
              : {}),
            sortOrder: data.sortOrder,
          },
        });

        // Sync variants while preserving IDs for unchanged variants
        const incomingIds = new Set(
          normalizedVariants.map((v) => v.id).filter(Boolean)
        );
        const toDeleteIds = existing.variants
          .filter((v) => !incomingIds.has(v.id))
          .map((v) => v.id);

        const variantOps = [];
        if (toDeleteIds.length > 0) {
          variantOps.push(
            tx.productVariant.deleteMany({
              where: { productId: existing.id, id: { in: toDeleteIds } },
            })
          );
        }

        const existingVariantIds = new Set(existing.variants.map((v) => v.id));
        const newVariants = [];

        for (let index = 0; index < normalizedVariants.length; index++) {
          const variant = normalizedVariants[index];
          const variantData = {
            name: variant.name,
            price: variant.price.toFixed(2),
            isDefault: Boolean(variant.isDefault),
            isAvailable: Boolean(variant.isAvailable),
            sortOrder: variant.sortOrder ?? index,
          };

          if (variant.id && existingVariantIds.has(variant.id)) {
            variantOps.push(
              tx.productVariant.update({
                where: { id: variant.id },
                data: variantData,
              })
            );
          } else {
            newVariants.push({ productId: existing.id, ...variantData });
          }
        }

        if (newVariants.length > 0) {
          variantOps.push(tx.productVariant.createMany({ data: newVariants }));
        }

        variantOps.push(
          tx.productAddOn.deleteMany({
            where: { productId: existing.id },
          })
        );

        await Promise.all(variantOps);

        if (data.addOns.length > 0) {
          await tx.productAddOn.createMany({
            data: data.addOns.map((link) => ({
              productId: existing.id,
              addOnId: link.addOnId,
              maxQuantity: link.maxQuantity ?? 2,
              isRequired: Boolean(link.isRequired),
              customPrice:
                link.customPrice !== null && link.customPrice !== undefined
                  ? Number(link.customPrice).toFixed(2)
                  : null,
            })),
          });
        }

        return tx.product.findUnique({
          where: { id: existing.id },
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
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: updated.id,
      metadata: {
        name: updated.name,
        basePrice: Number(updated.basePrice),
        isAvailable: updated.isAvailable,
      },
      request,
    });

    return NextResponse.json(
      { product: serializeProduct(updated) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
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
    const existing = await prisma.product.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: {
        isArchived: true,
        isAvailable: false,
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "PRODUCT_ARCHIVED",
      entityType: "Product",
      entityId: existing.id,
      metadata: { name: existing.name },
      request,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Archive product error:", error);
    return NextResponse.json(
      { error: "Failed to archive product" },
      { status: 500 }
    );
  }
}
