import prisma from "@/lib/prisma";

/**
 * Resolves a table by qrToken and loads the active cafe menu.
 * Returns `{ status: "INVALID" | "INACTIVE" | "OK", ... }`.
 * @param {string} tableToken
 */
export async function getCustomerMenuByToken(tableToken) {
  if (!tableToken || typeof tableToken !== "string") {
    return { status: "INVALID" };
  }

  const table = await prisma.cafeTable.findUnique({
    where: { qrToken: tableToken },
    include: {
      cafe: {
        include: { settings: true },
      },
    },
  });

  if (!table) {
    return { status: "INVALID" };
  }

  if (!table.isActive || !table.cafe?.isActive) {
    return {
      status: "INACTIVE",
      tableNumber: table.tableNumber,
      cafeName: table.cafe?.name || "The Hidden Café & Restro",
    };
  }

  const categories = await prisma.category.findMany({
    where: {
      cafeId: table.cafeId,
      isActive: true,
      isArchived: false,
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      products: {
        where: { isArchived: false },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          variants: {
            where: { isAvailable: true },
            orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
          },
          productAddOns: {
            where: {
              addOn: {
                isAvailable: true,
                isArchived: false,
              },
            },
            include: { addOn: true },
            orderBy: { addOn: { name: "asc" } },
          },
        },
      },
    },
  });

  const formattedCategories = categories
    .filter((cat) => cat.products.length > 0)
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description || "",
      products: cat.products.map((product) => ({
        id: product.id,
        categoryId: product.categoryId,
        name: product.name,
        slug: product.slug,
        description: product.description || "",
        basePrice: Number(product.basePrice),
        priceLabel: product.priceLabel || "",
        imageUrl: product.imageUrl || "",
        foodType: product.foodType,
        isAvailable: product.isAvailable,
        isFeatured: product.isFeatured,
        variants: product.variants.map((v) => ({
          id: v.id,
          name: v.name,
          price: Number(v.price),
          isDefault: v.isDefault,
        })),
        addOns: product.productAddOns.map((link) => ({
          addOnId: link.addOnId,
          name: link.addOn.name,
          type: link.addOn.type,
          foodType: link.addOn.foodType,
          price: Number(link.customPrice ?? link.addOn.price),
          maxQuantity: link.maxQuantity,
          isRequired: link.isRequired,
        })),
      })),
    }));

  return {
    status: "OK",
    cafe: {
      id: table.cafe.id,
      name: table.cafe.name,
      tagline: table.cafe.tagline || "",
      city: table.cafe.city || "",
      logoUrl: table.cafe.logoUrl || "",
      currencySymbol: table.cafe.settings?.currencySymbol || "₹",
      taxLabel: table.cafe.settings?.taxLabel || "GST",
      taxRatePercent: Number(table.cafe.settings?.taxRatePercent ?? 5),
      isTaxInclusive: Boolean(table.cafe.settings?.isTaxInclusive),
    },
    table: {
      id: table.id,
      tableNumber: table.tableNumber,
      displayName: table.displayName || table.tableNumber,
      capacity: table.capacity,
      qrToken: table.qrToken,
    },
    categories: formattedCategories,
  };
}

/**
 * Fetches full details for a single non-archived product (for customer product modal).
 * @param {string} productId
 */
export async function getCustomerProductById(productId) {
  if (!productId) return null;

  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      isArchived: false,
      category: { isActive: true, isArchived: false },
      cafe: { isActive: true },
    },
    include: {
      category: { select: { id: true, name: true } },
      variants: {
        where: { isAvailable: true },
        orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
      },
      productAddOns: {
        where: {
          addOn: {
            isAvailable: true,
            isArchived: false,
          },
        },
        include: { addOn: true },
        orderBy: { addOn: { name: "asc" } },
      },
    },
  });

  if (!product) return null;

  return {
    id: product.id,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    name: product.name,
    slug: product.slug,
    description: product.description || "",
    basePrice: Number(product.basePrice),
    priceLabel: product.priceLabel || "",
    imageUrl: product.imageUrl || "",
    foodType: product.foodType,
    isAvailable: product.isAvailable,
    isFeatured: product.isFeatured,
    variants: product.variants.map((v) => ({
      id: v.id,
      name: v.name,
      price: Number(v.price),
      isDefault: v.isDefault,
    })),
    addOns: product.productAddOns.map((link) => ({
      addOnId: link.addOnId,
      name: link.addOn.name,
      type: link.addOn.type,
      foodType: link.addOn.foodType,
      price: Number(link.customPrice ?? link.addOn.price),
      maxQuantity: link.maxQuantity,
      isRequired: link.isRequired,
    })),
  };
}
