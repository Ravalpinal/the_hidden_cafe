import prisma from "@/lib/prisma";
import { slugify } from "@/utils/format";

export async function generateUniqueCategorySlug(cafeId, name, excludeId = null) {
  const base = slugify(name) || "category";
  let candidate = base;
  let suffix = 1;

  while (true) {
    const existing = await prisma.category.findFirst({
      where: {
        cafeId,
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (!existing) return candidate;
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
}

export async function generateUniqueProductSlug(cafeId, name, excludeId = null) {
  const base = slugify(name) || "item";
  let candidate = base;
  let suffix = 1;

  while (true) {
    const existing = await prisma.product.findFirst({
      where: {
        cafeId,
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (!existing) return candidate;
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
}

export function serializeProduct(product) {
  return {
    id: product.id,
    cafeId: product.cafeId,
    categoryId: product.categoryId,
    categoryName: product.category?.name || "",
    name: product.name,
    slug: product.slug,
    description: product.description || "",
    basePrice: Number(product.basePrice),
    priceLabel: product.priceLabel || "",
    imageUrl: product.imageUrl || "",
    foodType: product.foodType,
    isAvailable: product.isAvailable,
    isFeatured: product.isFeatured,
    isArchived: product.isArchived,
    sortOrder: product.sortOrder,
    variants: (product.variants || []).map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: Number(variant.price),
      isDefault: variant.isDefault,
      isAvailable: variant.isAvailable,
      sortOrder: variant.sortOrder,
    })),
    addOns: (product.productAddOns || []).map((link) => ({
      id: link.id,
      addOnId: link.addOnId,
      name: link.addOn?.name || "",
      type: link.addOn?.type || "ADD_ON",
      defaultPrice: Number(link.addOn?.price ?? 0),
      customPrice: link.customPrice !== null ? Number(link.customPrice) : null,
      maxQuantity: link.maxQuantity,
      isRequired: link.isRequired,
      isAvailable: link.addOn?.isAvailable ?? true,
    })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export async function listAdminCategories(cafeId, { includeArchived = false } = {}) {
  const categories = await prisma.category.findMany({
    where: {
      cafeId,
      ...(includeArchived ? {} : { isArchived: false }),
    },
    include: {
      _count: {
        select: {
          products: {
            where: { isArchived: false },
          },
        },
      },
    },
    orderBy: [{ isArchived: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return categories.map((cat) => ({
    id: cat.id,
    cafeId: cat.cafeId,
    name: cat.name,
    slug: cat.slug,
    description: cat.description || "",
    imageUrl: cat.imageUrl || "",
    sortOrder: cat.sortOrder,
    isActive: cat.isActive,
    isArchived: cat.isArchived,
    productCount: cat._count.products,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  }));
}

export async function listAdminAddOns(cafeId, { includeArchived = false } = {}) {
  const addOns = await prisma.addOn.findMany({
    where: {
      cafeId,
      ...(includeArchived ? {} : { isArchived: false }),
    },
    orderBy: [{ isArchived: "asc" }, { type: "asc" }, { name: "asc" }],
  });

  return addOns.map((item) => ({
    id: item.id,
    cafeId: item.cafeId,
    name: item.name,
    type: item.type,
    price: Number(item.price),
    foodType: item.foodType,
    isAvailable: item.isAvailable,
    isArchived: item.isArchived,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }));
}

export async function listAdminProducts(
  cafeId,
  { categoryId = null, search = "", includeArchived = false } = {}
) {
  const products = await prisma.product.findMany({
    where: {
      cafeId,
      ...(includeArchived ? {} : { isArchived: false }),
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
            ],
          }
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
    orderBy: [
      { isArchived: "asc" },
      { category: { sortOrder: "asc" } },
      { sortOrder: "asc" },
      { name: "asc" },
    ],
  });

  return products.map(serializeProduct);
}
