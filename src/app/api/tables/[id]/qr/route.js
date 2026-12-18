import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { ORDER_STATUSES, USER_ROLES } from "@/lib/constants";
import { recordAuditLog } from "@/lib/audit";
import {
  createUniqueTableToken,
  serializeTable,
} from "@/services/table.service";

const OPEN_ORDER_STATUSES = [
  ORDER_STATUSES.NEW,
  ORDER_STATUSES.ACCEPTED,
  ORDER_STATUSES.PREPARING,
  ORDER_STATUSES.READY,
  ORDER_STATUSES.SERVED,
];

export async function POST(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.cafeTable.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const newToken = await createUniqueTableToken(existing.tableNumber);

    const updated = await prisma.cafeTable.update({
      where: { id: existing.id },
      data: { qrToken: newToken },
      include: {
        sessions: {
          where: { status: "ACTIVE" },
          orderBy: { openedAt: "desc" },
          take: 1,
        },
        orders: {
          where: { orderStatus: { in: OPEN_ORDER_STATUSES } },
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
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "TABLE_QR_REGENERATED",
      entityType: "CafeTable",
      entityId: updated.id,
      metadata: { tableNumber: updated.tableNumber },
      request,
    });

    const table = await serializeTable(updated, request.nextUrl.origin);
    return NextResponse.json({ table }, { status: 200 });
  } catch (error) {
    console.error("Regenerate QR error:", error);
    return NextResponse.json(
      { error: "Failed to regenerate QR token" },
      { status: 500 }
    );
  }
}
