import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function generateQrToken(tableNumber) {
  const randomPart = crypto.randomBytes(8).toString("hex");
  return `hc-${tableNumber.toLowerCase()}-${randomPart}`;
}

async function main() {
  console.log("Seeding The Hidden Café & Restro database...");

  // 1. Cafe
  console.log("[1/6] Upserting Cafe...");
  const cafe = await prisma.cafe.upsert({
    where: { slug: "the-hidden-cafe" },
    update: {
      name: "The Hidden Café & Restro",
      tagline: "A little away from the noise. A little closer to peace.",
      city: "Surat",
      address: "Your next favourite hideaway, Surat",
      currency: "INR",
      isActive: true,
    },
    create: {
      name: "The Hidden Café & Restro",
      slug: "the-hidden-cafe",
      tagline: "A little away from the noise. A little closer to peace.",
      city: "Surat",
      address: "Your next favourite hideaway, Surat",
      currency: "INR",
      isActive: true,
    },
  });

  // 2. Cafe Settings
  console.log("[2/6] Upserting CafeSettings...");
  await prisma.cafeSettings.upsert({
    where: { cafeId: cafe.id },
    update: {},
    create: {
      cafeId: cafe.id,
      taxRatePercent: "5.00",
      taxLabel: "GST",
      isTaxInclusive: false,
      allowPartialPayments: false,
      autoPrintKitchen: true,
      printRetryLimit: 3,
      currencySymbol: "₹",
      receiptFooter: "Thank you for visiting The Hidden Café & Restro, Surat!",
      kitchenSoundEnabled: true,
    },
  });

  // 3. Users (Owner, Manager, Staff, Kitchen)
  console.log("[3/6] Upserting Staff Users...");
  const defaultPasswordHash = await bcrypt.hash("CafeAdmin@123", 10);
  const users = [
    {
      name: "Cafe Owner",
      email: "owner@thehiddencafe.in",
      role: "OWNER",
      canCollectPayment: true,
    },
    {
      name: "Floor Manager",
      email: "manager@thehiddencafe.in",
      role: "MANAGER",
      canCollectPayment: true,
    },
    {
      name: "Counter Staff",
      email: "staff@thehiddencafe.in",
      role: "STAFF",
      canCollectPayment: true,
    },
    {
      name: "Kitchen Chef",
      email: "kitchen@thehiddencafe.in",
      role: "KITCHEN",
      canCollectPayment: false,
    },
  ];

  await Promise.all(
    users.map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: {
          name: user.name,
          role: user.role,
          canCollectPayment: user.canCollectPayment,
          isActive: true,
          deletedAt: null,
        },
        create: {
          cafeId: cafe.id,
          name: user.name,
          email: user.email,
          passwordHash: defaultPasswordHash,
          role: user.role,
          canCollectPayment: user.canCollectPayment,
          isActive: true,
        },
      })
    )
  );

  // 4. Tables (T-01 to T-08)
  console.log("[4/6] Upserting Tables T-01..T-08...");
  await Promise.all(
    Array.from({ length: 8 }, (_, idx) => {
      const i = idx + 1;
      const tableNumber = `T-${String(i).padStart(2, "0")}`;
      return prisma.cafeTable.upsert({
        where: {
          cafeId_tableNumber: {
            cafeId: cafe.id,
            tableNumber,
          },
        },
        update: {},
        create: {
          cafeId: cafe.id,
          tableNumber,
          displayName: `Table ${i}`,
          capacity: i <= 4 ? 4 : 6,
          qrToken: generateQrToken(tableNumber),
          isActive: true,
          isOccupied: false,
        },
      });
    })
  );

  // 5. Add-Ons
  console.log("[5/6] Upserting Add-Ons...");
  const addOnDefs = [
    { name: "Extra Cheese", type: "TOPPING", price: "40.00" },
    { name: "Peri Peri Masala", type: "TOPPING", price: "20.00" },
    { name: "Chocolate Drizzle", type: "ADD_ON", price: "30.00" },
    { name: "Vanilla Ice Cream Scoop", type: "ADD_ON", price: "45.00" },
  ];

  const addOnMap = {};
  for (const def of addOnDefs) {
    const existing = await prisma.addOn.findFirst({
      where: { cafeId: cafe.id, name: def.name },
    });
    if (existing) {
      addOnMap[def.name] = existing;
    } else {
      addOnMap[def.name] = await prisma.addOn.create({
        data: {
          cafeId: cafe.id,
          name: def.name,
          type: def.type,
          price: def.price,
          foodType: "VEG",
          isAvailable: true,
        },
      });
    }
  }

  // 6. Categories & Menu Items from The Hidden Café & Restro menu PDF
  console.log("[6/6] Upserting Categories & Menu Items...");
  const menuData = [
    {
      name: "Tea & Coffee",
      description: "Freshly brewed teas, hot coffees, and signature cold coffee",
      sortOrder: 1,
      items: [
        { name: "Masala Tea", basePrice: "29.00", description: "Traditional spiced Indian chai" },
        { name: "Special Tea", basePrice: "59.00", description: "House special aromatic brewed tea" },
        { name: "Black Coffee", basePrice: "59.00", description: "Rich, bold freshly brewed black coffee" },
        { name: "Green Tea", basePrice: "59.00", description: "Light and soothing steamed green tea" },
        { name: "Hot Coffee", basePrice: "59.00", description: "Creamy classic hot café coffee" },
        { name: "Bournvita", basePrice: "79.00", description: "Warm malted chocolate milk drink" },
        { name: "Hot Chocolate", basePrice: "89.00", description: "Velvety melted chocolate in steamed milk" },
        {
          name: "Cold Coffee",
          basePrice: "129.00",
          description: "Chilled blended coffee topped with frothy crema",
          variants: [
            { name: "Regular", price: "129.00", isDefault: true },
            { name: "Large", price: "169.00", isDefault: false },
          ],
          addOns: ["Chocolate Drizzle", "Vanilla Ice Cream Scoop"],
        },
      ],
    },
    {
      name: "Shakes & Mojitos",
      description: "Refreshing coolers and thick indulgent shakes",
      sortOrder: 2,
      items: [
        { name: "Green Apple", basePrice: "139.00", description: "Crisp tangy green apple mojito cooler" },
        { name: "Mint Mojito", basePrice: "149.00", description: "Fresh crushed mint & lime fizz" },
        {
          name: "Chocolate Shake",
          basePrice: "149.00",
          description: "Thick rich chocolate milkshake",
          addOns: ["Chocolate Drizzle", "Vanilla Ice Cream Scoop"],
        },
        {
          name: "Oreo Shake",
          basePrice: "159.00",
          description: "Creamy shake blended with crushed Oreo cookies",
          addOns: ["Chocolate Drizzle", "Vanilla Ice Cream Scoop"],
        },
        {
          name: "Biscuit Shake",
          basePrice: "159.00",
          description: "Smooth caramelized biscuit shake",
          addOns: ["Vanilla Ice Cream Scoop"],
        },
        {
          name: "KitKat Shake",
          basePrice: "169.00",
          description: "Crunchy wafer chocolate KitKat shake",
          addOns: ["Chocolate Drizzle", "Vanilla Ice Cream Scoop"],
        },
      ],
    },
    {
      name: "Cold Drinks",
      description: "Chilled bottled beverages",
      sortOrder: 3,
      items: [
        {
          name: "Cold Drink",
          basePrice: "40.00",
          priceLabel: "M.R.P.",
          description: "Chilled carbonated beverage (billed at M.R.P.)",
        },
      ],
    },
    {
      name: "Maggi",
      description: "Hot comfort bowls straight from the kitchen",
      sortOrder: 4,
      items: [
        {
          name: "Masala Maggi",
          basePrice: "79.00",
          description: "Classic street-style masala Maggi",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
        {
          name: "Veg Maggi",
          basePrice: "99.00",
          description: "Maggi tossed with fresh garden vegetables",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
        {
          name: "Cheese Maggi",
          basePrice: "129.00",
          description: "Creamy melted cheese masala Maggi",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
        {
          name: "Veg Cheese Maggi",
          basePrice: "149.00",
          description: "Loaded vegetable & melted cheese Maggi",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
      ],
    },
    {
      name: "French Fries",
      description: "Crispy golden potato fries",
      sortOrder: 5,
      items: [
        {
          name: "Salted Fries",
          basePrice: "99.00",
          description: "Classic crispy golden salted fries",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
        {
          name: "Peri Peri Fries",
          basePrice: "139.00",
          description: "Spicy peri peri seasoned crispy fries",
          addOns: ["Extra Cheese"],
        },
      ],
    },
    {
      name: "Sandwiches",
      description: "Freshly toasted and grilled café sandwiches",
      sortOrder: 6,
      items: [
        {
          name: "Veg Sandwich",
          basePrice: "99.00",
          description: "Fresh vegetable sandwich with house chutney",
          addOns: ["Extra Cheese"],
        },
        {
          name: "Veg Cheese Sandwich",
          basePrice: "129.00",
          description: "Crisp veggies layered with melted cheese",
          addOns: ["Extra Cheese"],
        },
        {
          name: "Open Cheese Toast",
          basePrice: "149.00",
          description: "Toasted bread topped with spiced melted cheese",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
        {
          name: "Veg Cheese Grill",
          basePrice: "169.00",
          description: "Hearty jumbo grilled veg & cheese sandwich",
          addOns: ["Extra Cheese"],
        },
      ],
    },
    {
      name: "Breads",
      description: "Warm buttery & garlicky café breads",
      sortOrder: 7,
      items: [
        { name: "Butter Bread", basePrice: "59.00", description: "Soft toasted bread with rich butter" },
        { name: "Jam Butter Bread", basePrice: "79.00", description: "Sweet fruit jam & butter toasted bread" },
        {
          name: "Garlic Bread",
          basePrice: "139.00",
          description: "Crisp herb-infused garlic butter bread",
          addOns: ["Extra Cheese"],
        },
        {
          name: "Cheese Garlic Bread",
          basePrice: "189.00",
          description: "Oven-baked garlic bread loaded with mozzarella",
          addOns: ["Extra Cheese", "Peri Peri Masala"],
        },
      ],
    },
  ];

  for (const catDef of menuData) {
    const catSlug = slugify(catDef.name);
    const category = await prisma.category.upsert({
      where: {
        cafeId_slug: {
          cafeId: cafe.id,
          slug: catSlug,
        },
      },
      update: {
        name: catDef.name,
        description: catDef.description,
        sortOrder: catDef.sortOrder,
        isActive: true,
        isArchived: false,
      },
      create: {
        cafeId: cafe.id,
        name: catDef.name,
        slug: catSlug,
        description: catDef.description,
        sortOrder: catDef.sortOrder,
        isActive: true,
      },
    });

    for (let idx = 0; idx < catDef.items.length; idx++) {
      const item = catDef.items[idx];
      const prodSlug = slugify(item.name);

      const product = await prisma.product.upsert({
        where: {
          cafeId_slug: {
            cafeId: cafe.id,
            slug: prodSlug,
          },
        },
        update: {
          categoryId: category.id,
          name: item.name,
          description: item.description,
          basePrice: item.basePrice,
          priceLabel: item.priceLabel ?? null,
          foodType: "VEG",
          sortOrder: idx + 1,
          isArchived: false,
        },
        create: {
          cafeId: cafe.id,
          categoryId: category.id,
          name: item.name,
          slug: prodSlug,
          description: item.description,
          basePrice: item.basePrice,
          priceLabel: item.priceLabel ?? null,
          foodType: "VEG",
          isAvailable: true,
          sortOrder: idx + 1,
        },
      });

      if (item.variants && item.variants.length > 0) {
        const existingVariants = await prisma.productVariant.count({
          where: { productId: product.id },
        });
        if (existingVariants === 0) {
          for (let vIdx = 0; vIdx < item.variants.length; vIdx++) {
            const v = item.variants[vIdx];
            await prisma.productVariant.create({
              data: {
                productId: product.id,
                name: v.name,
                price: v.price,
                isDefault: v.isDefault,
                sortOrder: vIdx + 1,
              },
            });
          }
        }
      }

      if (item.addOns && item.addOns.length > 0) {
        for (const addOnName of item.addOns) {
          const addOnRecord = addOnMap[addOnName];
          if (!addOnRecord) continue;
          await prisma.productAddOn.upsert({
            where: {
              productId_addOnId: {
                productId: product.id,
                addOnId: addOnRecord.id,
              },
            },
            update: {},
            create: {
              productId: product.id,
              addOnId: addOnRecord.id,
              maxQuantity: 2,
              isRequired: false,
            },
          });
        }
      }
    }
  }

  console.log("Seed completed successfully for:", cafe.name);
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
