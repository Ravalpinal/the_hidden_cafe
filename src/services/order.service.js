import crypto from "node:crypto";
import prisma from "@/lib/prisma";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/constants";
import { computeCartSummary, computeItemTotals } from "@/lib/pricing";
import { flushOutboxEvents } from "@/services/outbox.service";

export class OrderValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "OrderValidationError";
    this.statusCode = statusCode;
  }
}

function generateOrderNumber() {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yy = String(ist.getUTCFullYear()).slice(-2);
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HC-${yy}${mm}${dd}-${rand}`;
}

export function serializeCustomerOrder(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table?.tableNumber || "",
    customerName: order.customerName || "",
    specialInstructions: order.specialInstructions || "",
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod || null,
    subtotal: Number(order.subtotal),
    taxRate: Number(order.taxRate),
    taxAmount: Number(order.taxAmount),
    totalAmount: Number(order.totalAmount),
    paidAmount: Number(order.paidAmount),
    createdAt: order.createdAt.toISOString(),
    items: (order.items || []).map((item) => ({
      id: item.id,
      productName: item.productNameSnapshot,
      variantName: item.variantNameSnapshot || null,
      unitPrice: Number(item.unitPriceSnapshot),
      addOnsTotal: Number(item.addOnsTotalSnapshot),
      quantity: item.quantity,
      lineTotal: Number(item.lineTotal),
      specialInstructions: item.specialInstructions || "",
      addOns: (item.addOns || []).map((addon) => ({
        id: addon.id,
        name: addon.addOnNameSnapshot,
        price: Number(addon.priceSnapshot),
        quantity: addon.quantity,
        total: Number(addon.totalSnapshot),
      })),
    })),
  };
}

/**
 * Validates all cart items against live DB prices & availability,
 * calculates totals independently on the server, opens/reuses an active TableSession,
 * creates Order + OrderItems + OrderStatusHistory + PrintJob + OutboxEvent atomically.
 */
export async function createCustomerOrder(input) {
  const {
    tableToken,
    idempotencyKey = null,
    customerName = null,
    specialInstructions = null,
    items,
  } = input;

  // 1. Idempotency check to prevent duplicate order submission on retries/double-clicks
  if (idempotencyKey) {
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey },
      include: {
        table: { select: { tableNumber: true } },
        items: { include: { addOns: true } },
      },
    });
    if (existingOrder) {
      return { order: serializeCustomerOrder(existingOrder), deduplicated: true };
    }
  }

  // 2. Resolve table and cafe settings
  const table = await prisma.cafeTable.findUnique({
    where: { qrToken: tableToken },
    include: {
      cafe: {
        include: { settings: true },
      },
    },
  });

  if (!table) {
    throw new OrderValidationError("Invalid table QR code.", 404);
  }
  if (!table.isActive || !table.cafe?.isActive) {
    throw new OrderValidationError(
      `Table ${table.tableNumber} is currently inactive.`,
      410
    );
  }

  // 3. Load all referenced products, variants, and allowed add-ons in one query
  const productIds = [...new Set(items.map((item) => item.productId))];
  const dbProducts = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      cafeId: table.cafeId,
    },
    include: {
      category: { select: { isActive: true, isArchived: true } },
      variants: true,
      productAddOns: {
        include: { addOn: true },
      },
    },
  });

  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  // 4. Independently validate availability & calculate each line item from DB prices
  const computedItems = items.map((reqItem) => {
    const dbProduct = productMap.get(reqItem.productId);
    if (
      !dbProduct ||
      dbProduct.isArchived ||
      !dbProduct.category?.isActive ||
      dbProduct.category?.isArchived
    ) {
      throw new OrderValidationError(
        "One or more items in your cart are no longer on the menu.",
        400
      );
    }

    if (!dbProduct.isAvailable) {
      throw new OrderValidationError(
        `"${dbProduct.name}" is currently sold out. Please remove it from your cart.`,
        400
      );
    }

    let selectedVariant = null;
    if (dbProduct.variants.length > 0) {
      const availableVariants = dbProduct.variants.filter((v) => v.isAvailable);
      if (availableVariants.length === 0) {
        throw new OrderValidationError(
          `No sizes are currently available for "${dbProduct.name}".`,
          400
        );
      }

      if (reqItem.variantId) {
        selectedVariant = availableVariants.find(
          (v) => v.id === reqItem.variantId
        );
        if (!selectedVariant) {
          throw new OrderValidationError(
            `Selected variation for "${dbProduct.name}" is unavailable.`,
            400
          );
        }
      } else {
        selectedVariant =
          availableVariants.find((v) => v.isDefault) || availableVariants[0];
      }
    }

    const unitPrice = selectedVariant
      ? Number(selectedVariant.price)
      : Number(dbProduct.basePrice);

    const allowedAddOnMap = new Map(
      dbProduct.productAddOns
        .filter((link) => link.addOn.isAvailable && !link.addOn.isArchived)
        .map((link) => [link.addOnId, link])
    );

    const validatedAddOns = (reqItem.addOns || []).map((reqAddOn) => {
      const link = allowedAddOnMap.get(reqAddOn.addOnId);
      if (!link) {
        throw new OrderValidationError(
          `One of the selected add-ons for "${dbProduct.name}" is unavailable.`,
          400
        );
      }

      const qty = Math.max(1, Number(reqAddOn.quantity || 1));
      if (qty > link.maxQuantity) {
        throw new OrderValidationError(
          `Maximum quantity for "${link.addOn.name}" on "${dbProduct.name}" is ${link.maxQuantity}.`,
          400
        );
      }

      const addOnPrice = Number(link.customPrice ?? link.addOn.price);
      const addOnTotal = Number((addOnPrice * qty).toFixed(2));

      return {
        addOnId: link.addOnId,
        name: link.addOn.name,
        price: addOnPrice,
        quantity: qty,
        total: addOnTotal,
      };
    });

    const itemTotals = computeItemTotals({
      unitPrice,
      addOns: validatedAddOns,
      quantity: reqItem.quantity,
    });

    return {
      productId: dbProduct.id,
      variantId: selectedVariant?.id || null,
      productNameSnapshot: dbProduct.name,
      variantNameSnapshot: selectedVariant?.name || null,
      unitPriceSnapshot: itemTotals.unitPrice,
      addOnsTotalSnapshot: itemTotals.addOnsPerUnit,
      quantity: reqItem.quantity,
      lineTotal: itemTotals.lineTotal,
      specialInstructions: reqItem.specialInstructions || null,
      addOns: validatedAddOns,
    };
  });

  const taxRatePercent = Number(table.cafe.settings?.taxRatePercent ?? 5);
  const isTaxInclusive = Boolean(table.cafe.settings?.isTaxInclusive);
  const orderSummary = computeCartSummary({
    items: computedItems,
    taxRatePercent,
    isTaxInclusive,
  });

  const autoPrintKitchen = table.cafe.settings?.autoPrintKitchen ?? true;
  const printRetryLimit = table.cafe.settings?.printRetryLimit ?? 3;
  const orderNumber = generateOrderNumber();

  // 5. Atomic database transaction
  const createdOrder = await prisma.$transaction(
    async (tx) => {
      // Reuse active TableSession or create one and mark table occupied
      let activeSession = await tx.tableSession.findFirst({
        where: { tableId: table.id, status: "ACTIVE" },
        orderBy: { openedAt: "desc" },
      });

      if (!activeSession) {
        activeSession = await tx.tableSession.create({
          data: {
            cafeId: table.cafeId,
            tableId: table.id,
            sessionToken: crypto.randomBytes(16).toString("hex"),
            status: "ACTIVE",
          },
        });
      }

      if (!table.isOccupied) {
        await tx.cafeTable.update({
          where: { id: table.id },
          data: { isOccupied: true },
        });
        await tx.outboxEvent.create({
          data: {
            cafeId: table.cafeId,
            eventType: "table.updated",
            aggregateType: "CafeTable",
            aggregateId: table.id,
            payload: {
              tableId: table.id,
              tableNumber: table.tableNumber,
              isOccupied: true,
              isActive: table.isActive,
            },
          },
        });
      }

      const order = await tx.order.create({
        data: {
          cafeId: table.cafeId,
          tableId: table.id,
          tableSessionId: activeSession.id,
          orderNumber,
          idempotencyKey: idempotencyKey || null,
          customerName: customerName || null,
          specialInstructions: specialInstructions || null,
          orderStatus: ORDER_STATUSES.NEW,
          paymentStatus: PAYMENT_STATUSES.PENDING,
          paymentMethod: null,
          subtotal: orderSummary.subtotal.toFixed(2),
          taxRate: taxRatePercent.toFixed(2),
          taxAmount: orderSummary.taxAmount.toFixed(2),
          totalAmount: orderSummary.totalAmount.toFixed(2),
          paidAmount: "0.00",
        },
      });

      for (const item of computedItems) {
        await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: item.productId,
            variantId: item.variantId,
            productNameSnapshot: item.productNameSnapshot,
            variantNameSnapshot: item.variantNameSnapshot,
            unitPriceSnapshot: item.unitPriceSnapshot.toFixed(2),
            addOnsTotalSnapshot: item.addOnsTotalSnapshot.toFixed(2),
            quantity: item.quantity,
            lineTotal: item.lineTotal.toFixed(2),
            specialInstructions: item.specialInstructions,
            ...(item.addOns.length > 0
              ? {
                  addOns: {
                    createMany: {
                      data: item.addOns.map((addon) => ({
                        addOnId: addon.addOnId,
                        addOnNameSnapshot: addon.name,
                        priceSnapshot: addon.price.toFixed(2),
                        quantity: addon.quantity,
                        totalSnapshot: addon.total.toFixed(2),
                      })),
                    },
                  },
                }
              : {}),
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: ORDER_STATUSES.NEW,
          note: "Order placed via table QR code",
        },
      });

      const kitchenTicketPayload = {
        cafeName: table.cafe.name,
        orderNumber: order.orderNumber,
        tableNumber: table.tableNumber,
        customerName: order.customerName,
        specialInstructions: order.specialInstructions,
        createdAt: order.createdAt.toISOString(),
        items: computedItems.map((item) => ({
          name: item.productNameSnapshot,
          variant: item.variantNameSnapshot,
          quantity: item.quantity,
          addOns: item.addOns.map((a) => ({
            name: a.name,
            quantity: a.quantity,
          })),
          specialInstructions: item.specialInstructions,
        })),
      };

      let printJobId = null;
      if (autoPrintKitchen) {
        const printJob = await tx.printJob.create({
          data: {
            cafeId: table.cafeId,
            orderId: order.id,
            jobType: "KITCHEN_TICKET",
            status: "PENDING",
            payload: kitchenTicketPayload,
            maxAttempts: printRetryLimit,
          },
        });
        printJobId = printJob.id;
      }

      await tx.outboxEvent.create({
        data: {
          cafeId: table.cafeId,
          eventType: "order.created",
          aggregateType: "Order",
          aggregateId: order.id,
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            tableId: table.id,
            tableNumber: table.tableNumber,
            orderStatus: order.orderStatus,
            paymentStatus: order.paymentStatus,
            totalAmount: Number(order.totalAmount),
            printJobId,
          },
        },
      });

      return tx.order.findUnique({
        where: { id: order.id },
        include: {
          table: { select: { tableNumber: true } },
          items: { include: { addOns: true } },
        },
      });
    },
    { maxWait: 10000, timeout: 20000 }
  );

  await flushOutboxEvents(table.cafeId).catch(() => {});

  return {
    order: serializeCustomerOrder(createdOrder),
    deduplicated: false,
  };
}

const STATUS_TIMESTAMP_FIELD = {
  [ORDER_STATUSES.ACCEPTED]: "acceptedAt",
  [ORDER_STATUSES.PREPARING]: "preparingAt",
  [ORDER_STATUSES.READY]: "readyAt",
  [ORDER_STATUSES.SERVED]: "servedAt",
  [ORDER_STATUSES.COMPLETED]: "completedAt",
};

const STATUS_OUTBOX_EVENT = {
  [ORDER_STATUSES.ACCEPTED]: "order.accepted",
  [ORDER_STATUSES.PREPARING]: "order.preparing",
  [ORDER_STATUSES.READY]: "order.ready",
  [ORDER_STATUSES.COMPLETED]: "order.completed",
};

export async function listAdminOrders(
  cafeId,
  {
    status = "ALL",
    paymentStatus = "ALL",
    search = "",
    dateFrom = "",
    dateTo = "",
  } = {}
) {
  const where = { cafeId };

  if (status === "ACTIVE") {
    where.orderStatus = {
      in: [
        ORDER_STATUSES.NEW,
        ORDER_STATUSES.ACCEPTED,
        ORDER_STATUSES.PREPARING,
        ORDER_STATUSES.READY,
        ORDER_STATUSES.SERVED,
      ],
    };
  } else if (status && status !== "ALL") {
    where.orderStatus = status;
  }

  if (paymentStatus && paymentStatus !== "ALL") {
    where.paymentStatus = paymentStatus;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(`${dateFrom}T00:00:00.000+05:30`);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(`${dateTo}T23:59:59.999+05:30`);
    }
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { table: { tableNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [orders, groupedCounts, settings] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        table: { select: { tableNumber: true } },
        items: { include: { addOns: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.groupBy({
      by: ["orderStatus"],
      where: { cafeId },
      _count: { id: true },
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: { currencySymbol: true },
    }),
  ]);

  const countsByStatus = {
    NEW: 0,
    ACCEPTED: 0,
    PREPARING: 0,
    READY: 0,
    SERVED: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  for (const row of groupedCounts) {
    countsByStatus[row.orderStatus] = row._count.id;
  }

  return {
    currencySymbol: settings?.currencySymbol || "₹",
    countsByStatus,
    orders: orders.map((order) => ({
      ...serializeCustomerOrder(order),
      cancellationReason: order.cancellationReason || "",
    })),
  };
}

export async function getAdminOrderDetail(cafeId, orderId) {
  const [order, settings] = await Promise.all([
    prisma.order.findFirst({
      where: { id: orderId, cafeId },
      include: {
        table: { select: { id: true, tableNumber: true, displayName: true } },
        cafe: { select: { name: true } },
        cancelledBy: { select: { name: true, role: true } },
        items: { include: { addOns: true } },
        payments: {
          include: { recordedBy: { select: { name: true, role: true } } },
          orderBy: { createdAt: "desc" },
        },
        statusHistory: {
          include: { changedBy: { select: { name: true, role: true } } },
          orderBy: { createdAt: "asc" },
        },
        printJobs: {
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: { currencySymbol: true },
    }),
  ]);

  if (!order) return null;

  return {
    cafeName: order.cafe?.name || "The Hidden Café & Restro",
    currencySymbol: settings?.currencySymbol || "₹",
    order: {
      ...serializeCustomerOrder(order),
      tableId: order.table?.id || "",
      cancellationReason: order.cancellationReason || "",
      cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
      cancelledByName: order.cancelledBy?.name || null,
      payments: order.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        isRefund: p.isRefund,
        referenceNumber: p.referenceNumber || "",
        notes: p.notes || "",
        recordedByName: p.recordedBy?.name || "System",
        paidAt: p.paidAt.toISOString(),
      })),
      statusHistory: order.statusHistory.map((h) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        note: h.note || "",
        changedByName: h.changedBy?.name || "System",
        createdAt: h.createdAt.toISOString(),
      })),
      printJobs: order.printJobs.map((pj) => ({
        id: pj.id,
        jobType: pj.jobType,
        status: pj.status,
        attempts: pj.attempts,
        maxAttempts: pj.maxAttempts,
        lastError: pj.lastError || "",
        isReprint: pj.isReprint,
        payload: pj.payload,
        createdAt: pj.createdAt.toISOString(),
        printedAt: pj.printedAt ? pj.printedAt.toISOString() : null,
      })),
    },
  };
}

export async function updateOrderStatus({
  cafeId,
  orderId,
  actor,
  nextStatus,
  note = null,
  allowedTargetStatuses = null,
  request = null,
}) {
  if (
    allowedTargetStatuses &&
    !allowedTargetStatuses.includes(nextStatus)
  ) {
    throw new OrderValidationError(
      `You are not permitted to move an order to "${nextStatus}".`,
      403
    );
  }

  const ipAddress = request
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      request.headers.get("x-real-ip") ||
      null
    : null;
  const userAgent = request ? request.headers.get("user-agent") || null : null;

  const updated = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, cafeId },
        include: { table: { select: { tableNumber: true } } },
      });

      if (!existing) {
        throw new OrderValidationError("Order not found.", 404);
      }

      if (existing.orderStatus === ORDER_STATUSES.CANCELLED) {
        throw new OrderValidationError(
          "Cancelled orders cannot be updated.",
          400
        );
      }

      if (existing.orderStatus === nextStatus) {
        return tx.order.findUnique({
          where: { id: existing.id },
          include: {
            table: { select: { tableNumber: true } },
            items: { include: { addOns: true } },
          },
        });
      }

      const timestampField = STATUS_TIMESTAMP_FIELD[nextStatus];
      const updateData = {
        orderStatus: nextStatus,
        ...(timestampField ? { [timestampField]: new Date() } : {}),
      };

      const order = await tx.order.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          table: { select: { tableNumber: true } },
          items: { include: { addOns: true } },
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: existing.orderStatus,
          toStatus: nextStatus,
          changedById: actor.id,
          note: note || null,
        },
      });

      const specificEvent = STATUS_OUTBOX_EVENT[nextStatus] || "order.updated";
      await tx.outboxEvent.create({
        data: {
          cafeId,
          eventType: specificEvent,
          aggregateType: "Order",
          aggregateId: order.id,
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            tableNumber: order.table?.tableNumber || "",
            fromStatus: existing.orderStatus,
            orderStatus: order.orderStatus,
            paymentStatus: order.paymentStatus,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          cafeId,
          userId: actor.id,
          action: "ORDER_STATUS_UPDATED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            fromStatus: existing.orderStatus,
            toStatus: nextStatus,
          },
          ipAddress,
          userAgent,
        },
      });

      return order;
    },
    { maxWait: 10000, timeout: 20000 }
  );

  await flushOutboxEvents(cafeId).catch(() => {});

  return serializeCustomerOrder(updated);
}

export async function cancelCustomerOrder({
  cafeId,
  orderId,
  actor,
  reason,
  request = null,
}) {
  const ipAddress = request
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      request.headers.get("x-real-ip") ||
      null
    : null;
  const userAgent = request ? request.headers.get("user-agent") || null : null;

  const cancelled = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, cafeId },
        include: { table: { select: { tableNumber: true } } },
      });

      if (!existing) {
        throw new OrderValidationError("Order not found.", 404);
      }
      if (existing.orderStatus === ORDER_STATUSES.CANCELLED) {
        throw new OrderValidationError("Order is already cancelled.", 400);
      }
      if (existing.orderStatus === ORDER_STATUSES.COMPLETED) {
        throw new OrderValidationError(
          "Completed orders cannot be cancelled.",
          400
        );
      }

      const order = await tx.order.update({
        where: { id: existing.id },
        data: {
          orderStatus: ORDER_STATUSES.CANCELLED,
          cancelledAt: new Date(),
          cancelledById: actor.id,
          cancellationReason: reason,
        },
        include: {
          table: { select: { tableNumber: true } },
          items: { include: { addOns: true } },
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: existing.orderStatus,
          toStatus: ORDER_STATUSES.CANCELLED,
          changedById: actor.id,
          note: `Cancelled: ${reason}`,
        },
      });

      await tx.outboxEvent.create({
        data: {
          cafeId,
          eventType: "order.updated",
          aggregateType: "Order",
          aggregateId: order.id,
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            tableNumber: order.table?.tableNumber || "",
            fromStatus: existing.orderStatus,
            orderStatus: ORDER_STATUSES.CANCELLED,
            cancellationReason: reason,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          cafeId,
          userId: actor.id,
          action: "ORDER_CANCELLED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            fromStatus: existing.orderStatus,
            reason,
          },
          ipAddress,
          userAgent,
        },
      });

      return order;
    },
    { maxWait: 10000, timeout: 20000 }
  );

  await flushOutboxEvents(cafeId).catch(() => {});

  return {
    ...serializeCustomerOrder(cancelled),
    cancellationReason: cancelled.cancellationReason || "",
  };
}

/**
 * Formats an order strictly for Kitchen Display (excludes financial figures).
 */
export function serializeKitchenOrder(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table?.tableNumber || "",
    customerName: order.customerName || "",
    orderStatus: order.orderStatus,
    specialInstructions: order.specialInstructions || "",
    createdAt: order.createdAt.toISOString(),
    preparingAt: order.preparingAt ? order.preparingAt.toISOString() : null,
    readyAt: order.readyAt ? order.readyAt.toISOString() : null,
    items: (order.items || []).map((item) => ({
      id: item.id,
      productName: item.productNameSnapshot,
      variantName: item.variantNameSnapshot || null,
      quantity: item.quantity,
      specialInstructions: item.specialInstructions || "",
      addOns: (item.addOns || []).map((addon) => ({
        id: addon.id,
        name: addon.addOnNameSnapshot,
        quantity: addon.quantity,
      })),
    })),
    latestPrintJob: order.printJobs?.[0]
      ? {
          id: order.printJobs[0].id,
          status: order.printJobs[0].status,
          attempts: order.printJobs[0].attempts,
          maxAttempts: order.printJobs[0].maxAttempts,
          lastError: order.printJobs[0].lastError || "",
          isReprint: order.printJobs[0].isReprint,
          printedAt: order.printJobs[0].printedAt
            ? order.printJobs[0].printedAt.toISOString()
            : null,
        }
      : null,
  };
}

export async function listKitchenOrders(cafeId) {
  const [orders, settings] = await Promise.all([
    prisma.order.findMany({
      where: {
        cafeId,
        orderStatus: {
          in: [
            ORDER_STATUSES.NEW,
            ORDER_STATUSES.ACCEPTED,
            ORDER_STATUSES.PREPARING,
            ORDER_STATUSES.READY,
          ],
        },
      },
      include: {
        table: { select: { tableNumber: true } },
        items: { include: { addOns: true } },
        printJobs: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: { kitchenSoundEnabled: true },
    }),
  ]);

  return {
    kitchenSoundEnabled: settings?.kitchenSoundEnabled ?? true,
    serverTimeMs: Date.now(),
    orders: orders.map(serializeKitchenOrder),
  };
}
