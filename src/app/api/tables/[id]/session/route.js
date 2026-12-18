import crypto from "node:crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { ORDER_STATUSES, USER_ROLES } from "@/lib/constants";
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

export async function POST(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const action = body?.action === "OPEN" ? "OPEN" : "CLOSE";
    const force = Boolean(body?.force);

    const tableRecord = await prisma.cafeTable.findFirst({
      where: { id, cafeId: user.cafeId },
      include: {
        sessions: {
          where: { status: "ACTIVE" },
          orderBy: { openedAt: "desc" },
        },
        orders: {
          where: { orderStatus: { in: OPEN_ORDER_STATUSES } },
          select: { id: true, orderNumber: true },
        },
      },
    });

    if (!tableRecord) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    if (action === "OPEN") {
      if (!tableRecord.isActive) {
        return NextResponse.json(
          { error: "Cannot open session on a deactivated table" },
          { status: 400 }
        );
      }

      if (tableRecord.sessions.length === 0) {
        await prisma.$transaction([
          prisma.tableSession.create({
            data: {
              cafeId: user.cafeId,
              tableId: tableRecord.id,
              sessionToken: crypto.randomBytes(16).toString("hex"),
              status: "ACTIVE",
            },
          }),
          prisma.cafeTable.update({
            where: { id: tableRecord.id },
            data: { isOccupied: true },
          }),
          prisma.outboxEvent.create({
            data: {
              cafeId: user.cafeId,
              eventType: "table.updated",
              aggregateType: "CafeTable",
              aggregateId: tableRecord.id,
              payload: {
                tableId: tableRecord.id,
                tableNumber: tableRecord.tableNumber,
                isOccupied: true,
                isActive: tableRecord.isActive,
              },
            },
          }),
        ]);
      } else {
        await prisma.$transaction([
          prisma.cafeTable.update({
            where: { id: tableRecord.id },
            data: { isOccupied: true },
          }),
          prisma.outboxEvent.create({
            data: {
              cafeId: user.cafeId,
              eventType: "table.updated",
              aggregateType: "CafeTable",
              aggregateId: tableRecord.id,
              payload: {
                tableId: tableRecord.id,
                tableNumber: tableRecord.tableNumber,
                isOccupied: true,
                isActive: tableRecord.isActive,
              },
            },
          }),
        ]);
      }

      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "TABLE_SESSION_OPENED",
        entityType: "CafeTable",
        entityId: tableRecord.id,
        metadata: { tableNumber: tableRecord.tableNumber },
        request,
      });
    } else {
      // CLOSE dining session explicitly
      if (tableRecord.orders.length > 0 && !force) {
        return NextResponse.json(
          {
            error: `Table still has ${tableRecord.orders.length} open order(s). Complete or cancel open orders before closing the dining session.`,
          },
          { status: 400 }
        );
      }

      await prisma.$transaction([
        prisma.tableSession.updateMany({
          where: { tableId: tableRecord.id, status: "ACTIVE" },
          data: {
            status: "CLOSED",
            closedAt: new Date(),
            closedById: user.id,
          },
        }),
        prisma.cafeTable.update({
          where: { id: tableRecord.id },
          data: { isOccupied: false },
        }),
        prisma.outboxEvent.create({
          data: {
            cafeId: user.cafeId,
            eventType: "table.updated",
            aggregateType: "CafeTable",
            aggregateId: tableRecord.id,
            payload: {
              tableId: tableRecord.id,
              tableNumber: tableRecord.tableNumber,
              isOccupied: false,
              isActive: tableRecord.isActive,
            },
          },
        }),
      ]);

      await recordAuditLog({
        cafeId: user.cafeId,
        userId: user.id,
        action: "TABLE_SESSION_CLOSED",
        entityType: "CafeTable",
        entityId: tableRecord.id,
        metadata: { tableNumber: tableRecord.tableNumber, force },
        request,
      });
    }

    await flushOutboxEvents(user.cafeId).catch(() => {});

    const refreshed = await prisma.cafeTable.findUnique({
      where: { id: tableRecord.id },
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

    const table = await serializeTable(refreshed, request.nextUrl.origin);
    return NextResponse.json({ table }, { status: 200 });
  } catch (error) {
    console.error("Table session update error:", error);
    return NextResponse.json(
      { error: "Failed to update dining session" },
      { status: 500 }
    );
  }
}
