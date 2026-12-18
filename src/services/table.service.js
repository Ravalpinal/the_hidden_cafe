import prisma from "@/lib/prisma";
import { ORDER_STATUSES } from "@/lib/constants";
import {
  buildTableMenuUrl,
  generateQrDataUrl,
  generateSecureTableToken,
} from "@/lib/qr";

const OPEN_ORDER_STATUSES = [
  ORDER_STATUSES.NEW,
  ORDER_STATUSES.ACCEPTED,
  ORDER_STATUSES.PREPARING,
  ORDER_STATUSES.READY,
  ORDER_STATUSES.SERVED,
];

export async function serializeTable(table, baseUrl) {
  const menuUrl = buildTableMenuUrl(table.qrToken, baseUrl);
  const qrDataUrl = await generateQrDataUrl(menuUrl);
  const activeSession = table.sessions?.[0] || null;

  return {
    id: table.id,
    cafeId: table.cafeId,
    tableNumber: table.tableNumber,
    displayName: table.displayName || "",
    capacity: table.capacity,
    qrToken: table.qrToken,
    menuUrl,
    qrDataUrl,
    isActive: table.isActive,
    isOccupied: table.isOccupied,
    activeSession: activeSession
      ? {
          id: activeSession.id,
          status: activeSession.status,
          openedAt: activeSession.openedAt.toISOString(),
        }
      : null,
    currentOrders: (table.orders || []).map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      totalAmount: Number(order.totalAmount),
      createdAt: order.createdAt.toISOString(),
      itemCount: order._count?.items ?? 0,
    })),
    createdAt: table.createdAt.toISOString(),
    updatedAt: table.updatedAt.toISOString(),
  };
}

export async function listCafeTables(cafeId, baseUrl) {
  const tables = await prisma.cafeTable.findMany({
    where: { cafeId },
    include: {
      sessions: {
        where: { status: "ACTIVE" },
        orderBy: { openedAt: "desc" },
        take: 1,
      },
      orders: {
        where: {
          orderStatus: { in: OPEN_ORDER_STATUSES },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          orderNumber: true,
          orderStatus: true,
          paymentStatus: true,
          totalAmount: true,
          createdAt: true,
          _count: { select: { items: true } },
        },
      },
    },
    orderBy: [{ isActive: "desc" }, { tableNumber: "asc" }],
  });

  return Promise.all(tables.map((t) => serializeTable(t, baseUrl)));
}

export async function createUniqueTableToken(tableNumber) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const token = generateSecureTableToken(tableNumber);
    const existing = await prisma.cafeTable.findUnique({
      where: { qrToken: token },
      select: { id: true },
    });
    if (!existing) return token;
  }
  throw new Error("Unable to generate a unique QR token");
}
