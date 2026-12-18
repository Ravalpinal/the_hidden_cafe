import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { ORDER_STATUSES, USER_ROLES } from "@/lib/constants";
import { tableSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { serializeTable } from "@/services/table.service";
import { flushOutboxEvents } from "@/services/outbox.service";

const OPEN_ORDER_STATUSES = [
  ORDER_STATUSES.NEW,
  ORDER_STATUSES.ACCEPTED,
  ORDER_STATUSES.PREPARING,
  ORDER_STATUSES.READY,
  ORDER_STATUSES.SERVED,
];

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

    const parsed = tableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.cafeTable.findFirst({
      where: { id, cafeId: user.cafeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const data = parsed.data;
    if (data.tableNumber !== existing.tableNumber) {
      const conflict = await prisma.cafeTable.findUnique({
        where: {
          cafeId_tableNumber: {
            cafeId: user.cafeId,
            tableNumber: data.tableNumber,
          },
        },
        select: { id: true },
      });
      if (conflict) {
        return NextResponse.json(
          { error: `Table "${data.tableNumber}" already exists` },
          { status: 409 }
        );
      }
    }

    if (data.isActive === false && existing.isOccupied) {
      return NextResponse.json(
        {
          error:
            "Cannot deactivate an occupied table. Close its active dining session first.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const tbl = await tx.cafeTable.update({
        where: { id: existing.id },
        data: {
          tableNumber: data.tableNumber,
          displayName: data.displayName || null,
          capacity: data.capacity,
          isActive: data.isActive,
        },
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

      await tx.outboxEvent.create({
        data: {
          cafeId: user.cafeId,
          eventType: "table.updated",
          aggregateType: "CafeTable",
          aggregateId: tbl.id,
          payload: {
            tableId: tbl.id,
            tableNumber: tbl.tableNumber,
            isOccupied: tbl.isOccupied,
            isActive: tbl.isActive,
          },
        },
      });

      return tbl;
    });

    await flushOutboxEvents(user.cafeId).catch(() => {});

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "TABLE_UPDATED",
      entityType: "CafeTable",
      entityId: updated.id,
      metadata: {
        tableNumber: updated.tableNumber,
        isActive: updated.isActive,
        capacity: updated.capacity,
      },
      request,
    });

    const table = await serializeTable(updated, request.nextUrl.origin);
    return NextResponse.json({ table }, { status: 200 });
  } catch (error) {
    console.error("Update table error:", error);
    return NextResponse.json(
      { error: "Failed to update table" },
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
    const existing = await prisma.cafeTable.findFirst({
      where: { id, cafeId: user.cafeId },
      include: {
        orders: {
          where: { orderStatus: { in: OPEN_ORDER_STATUSES } },
          select: { id: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    if (existing.isOccupied || existing.orders.length > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot deactivate table while it is occupied or has open orders.",
        },
        { status: 400 }
      );
    }

    await prisma.cafeTable.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "TABLE_DEACTIVATED",
      entityType: "CafeTable",
      entityId: existing.id,
      metadata: { tableNumber: existing.tableNumber },
      request,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Deactivate table error:", error);
    return NextResponse.json(
      { error: "Failed to deactivate table" },
      { status: 500 }
    );
  }
}
