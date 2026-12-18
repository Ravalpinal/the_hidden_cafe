import prisma from "@/lib/prisma";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/constants";

/**
 * Returns the start of the current day in Asia/Kolkata (+05:30) as a UTC Date.
 */
function getStartOfTodayIST() {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  istNow.setUTCHours(0, 0, 0, 0);
  return new Date(istNow.getTime() - istOffsetMs);
}

/**
 * Fetches live dashboard KPIs and recent orders from PostgreSQL.
 * @param {string} cafeId
 */
export async function getDashboardSummary(cafeId) {
  const todayStart = getStartOfTodayIST();

  const [
    totalOrdersToday,
    todaySalesAgg,
    pendingOrders,
    preparingOrders,
    readyOrders,
    totalTables,
    occupiedTables,
    categoriesCount,
    productsCount,
    availableProductsCount,
    pendingPaymentAgg,
    recentOrders,
    cafeSettings,
  ] = await Promise.all([
    prisma.order.count({
      where: {
        cafeId,
        createdAt: { gte: todayStart },
        orderStatus: { not: ORDER_STATUSES.CANCELLED },
      },
    }),
    prisma.order.aggregate({
      where: {
        cafeId,
        createdAt: { gte: todayStart },
        orderStatus: { not: ORDER_STATUSES.CANCELLED },
      },
      _sum: { totalAmount: true },
    }),
    prisma.order.count({
      where: {
        cafeId,
        orderStatus: { in: [ORDER_STATUSES.NEW, ORDER_STATUSES.ACCEPTED] },
      },
    }),
    prisma.order.count({
      where: {
        cafeId,
        orderStatus: ORDER_STATUSES.PREPARING,
      },
    }),
    prisma.order.count({
      where: {
        cafeId,
        orderStatus: ORDER_STATUSES.READY,
      },
    }),
    prisma.cafeTable.count({
      where: { cafeId, isActive: true },
    }),
    prisma.cafeTable.count({
      where: { cafeId, isActive: true, isOccupied: true },
    }),
    prisma.category.count({
      where: { cafeId, isActive: true, isArchived: false },
    }),
    prisma.product.count({
      where: { cafeId, isArchived: false },
    }),
    prisma.product.count({
      where: { cafeId, isArchived: false, isAvailable: true },
    }),
    prisma.order.aggregate({
      where: {
        cafeId,
        paymentStatus: PAYMENT_STATUSES.PENDING,
        orderStatus: { not: ORDER_STATUSES.CANCELLED },
      },
      _sum: { totalAmount: true },
      _count: { id: true },
    }),
    prisma.order.findMany({
      where: { cafeId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        totalAmount: true,
        createdAt: true,
        table: { select: { tableNumber: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: {
        currencySymbol: true,
        taxRatePercent: true,
        taxLabel: true,
      },
    }),
  ]);

  return {
    currencySymbol: cafeSettings?.currencySymbol || "₹",
    taxLabel: cafeSettings?.taxLabel || "GST",
    taxRatePercent: Number(cafeSettings?.taxRatePercent ?? 5),
    kpis: {
      totalOrdersToday,
      totalSalesToday: Number(todaySalesAgg._sum.totalAmount ?? 0),
      pendingOrders,
      preparingOrders,
      readyOrders,
      totalTables,
      occupiedTables,
      availableTables: Math.max(0, totalTables - occupiedTables),
      categoriesCount,
      productsCount,
      availableProductsCount,
      pendingPaymentsCount: pendingPaymentAgg._count.id,
      pendingPaymentsAmount: Number(pendingPaymentAgg._sum.totalAmount ?? 0),
    },
    recentOrders: recentOrders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.table?.tableNumber || "—",
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      totalAmount: Number(order.totalAmount),
      itemCount: order._count.items,
      createdAt: order.createdAt.toISOString(),
    })),
  };
}
