import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  await connection();
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;

    const [cafe, tableCount, categoryCount, productCount] = await Promise.all([
      prisma.cafe.findFirst({
        where: { isActive: true },
        select: { id: true, name: true, city: true, currency: true },
      }),
      prisma.cafeTable.count({ where: { isActive: true } }),
      prisma.category.count({ where: { isActive: true, isArchived: false } }),
      prisma.product.count({ where: { isArchived: false } }),
    ]);

    return NextResponse.json(
      {
        status: "ok",
        database: "connected",
        timestamp,
        cafe: cafe ?? null,
        counts: {
          tables: tableCount,
          categories: categoryCount,
          products: productCount,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "disconnected",
        timestamp,
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Database connection unavailable",
      },
      { status: 503 }
    );
  }
}
