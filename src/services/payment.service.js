import prisma from "@/lib/prisma";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  USER_ROLES,
} from "@/lib/constants";
import { roundMoney } from "@/lib/pricing";
import { canUserCollectPayment } from "@/lib/rbac";
import { flushOutboxEvents } from "@/services/outbox.service";

export class PaymentError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "PaymentError";
    this.statusCode = statusCode;
  }
}

function getStartOfTodayIST() {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  istNow.setUTCHours(0, 0, 0, 0);
  return new Date(istNow.getTime() - istOffsetMs);
}

export function serializePaymentRecord(payment) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    orderNumber: payment.order?.orderNumber || "",
    tableNumber: payment.order?.table?.tableNumber || "",
    amount: Number(payment.amount),
    method: payment.method,
    status: payment.status,
    isRefund: payment.isRefund,
    referenceNumber: payment.referenceNumber || "",
    notes: payment.notes || "",
    recordedByName: payment.recordedBy?.name || "System",
    recordedByRole: payment.recordedBy?.role || "",
    paidAt: payment.paidAt.toISOString(),
    createdAt: payment.createdAt.toISOString(),
  };
}

export function serializeOrderForPayment(order) {
  const totalAmount = Number(order.totalAmount);
  const paidAmount = Number(order.paidAmount);
  const remainingAmount = Math.max(0, roundMoney(totalAmount - paidAmount));

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table?.tableNumber || "",
    customerName: order.customerName || "",
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod || null,
    subtotal: Number(order.subtotal),
    taxAmount: Number(order.taxAmount),
    totalAmount,
    paidAmount,
    remainingAmount,
    itemCount: order._count?.items ?? order.items?.length ?? 0,
    createdAt: order.createdAt.toISOString(),
    payments: (order.payments || []).map(serializePaymentRecord),
  };
}

/**
 * Lists pending-payment orders, all payment-eligible orders, payment history, and summary metrics.
 */
export async function getPaymentsOverview(
  cafeId,
  { status = null, method = null, search = "" } = {}
) {
  const todayStart = getStartOfTodayIST();

  const [orders, payments, settings] = await Promise.all([
    prisma.order.findMany({
      where: {
        cafeId,
        orderStatus: { not: ORDER_STATUSES.CANCELLED },
        ...(status ? { paymentStatus: status } : {}),
        ...(method ? { paymentMethod: method } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: "insensitive" } },
                { customerName: { contains: search, mode: "insensitive" } },
                { table: { tableNumber: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        table: { select: { tableNumber: true } },
        _count: { select: { items: true } },
        payments: {
          include: {
            recordedBy: { select: { name: true, role: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.payment.findMany({
      where: {
        cafeId,
        ...(method ? { method } : {}),
        ...(search
          ? {
              OR: [
                { referenceNumber: { contains: search, mode: "insensitive" } },
                { order: { orderNumber: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        order: {
          select: {
            orderNumber: true,
            table: { select: { tableNumber: true } },
          },
        },
        recordedBy: { select: { name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: {
        currencySymbol: true,
        allowPartialPayments: true,
      },
    }),
  ]);

  // Compute global KPI totals from DB independently of filters
  const [pendingOrdersAgg, paidTodayPayments, allPaidPayments] =
    await Promise.all([
      prisma.order.aggregate({
        where: {
          cafeId,
          paymentStatus: PAYMENT_STATUSES.PENDING,
          orderStatus: { not: ORDER_STATUSES.CANCELLED },
        },
        _sum: { totalAmount: true, paidAmount: true },
        _count: { id: true },
      }),
      prisma.payment.findMany({
        where: {
          cafeId,
          paidAt: { gte: todayStart },
          status: { in: [PAYMENT_STATUSES.PAID, PAYMENT_STATUSES.REFUNDED] },
        },
        select: { amount: true, isRefund: true, method: true },
      }),
      prisma.payment.findMany({
        where: {
          cafeId,
          status: { in: [PAYMENT_STATUSES.PAID, PAYMENT_STATUSES.REFUNDED] },
        },
        select: { amount: true, isRefund: true, method: true },
      }),
    ]);

  const totalPendingAmount = Math.max(
    0,
    roundMoney(
      Number(pendingOrdersAgg._sum.totalAmount ?? 0) -
        Number(pendingOrdersAgg._sum.paidAmount ?? 0)
    )
  );

  const collectedToday = roundMoney(
    paidTodayPayments.reduce(
      (sum, p) => sum + (p.isRefund ? -Number(p.amount) : Number(p.amount)),
      0
    )
  );

  const totalCollectedAll = roundMoney(
    allPaidPayments.reduce(
      (sum, p) => sum + (p.isRefund ? -Number(p.amount) : Number(p.amount)),
      0
    )
  );

  const methodTotals = { CASH: 0, UPI: 0, CARD: 0 };
  for (const p of allPaidPayments) {
    const delta = p.isRefund ? -Number(p.amount) : Number(p.amount);
    if (methodTotals[p.method] !== undefined) {
      methodTotals[p.method] = roundMoney(methodTotals[p.method] + delta);
    }
  }

  return {
    currencySymbol: settings?.currencySymbol || "₹",
    allowPartialPayments: Boolean(settings?.allowPartialPayments),
    summary: {
      pendingOrdersCount: pendingOrdersAgg._count.id,
      totalPendingAmount,
      collectedToday,
      totalCollectedAll,
      methodTotals,
    },
    orders: orders.map(serializeOrderForPayment),
    payments: payments.map(serializePaymentRecord),
  };
}

/**
 * Records a counter payment, failed attempt, or audited refund for an order.
 * Prevents duplicate payment records via idempotencyKey and transactional balance validation.
 */
export async function processOrderPayment({
  cafeId,
  orderId,
  actor,
  input,
  request = null,
}) {
  if (!canUserCollectPayment(actor)) {
    throw new PaymentError(
      "You are not authorized to collect or record payments.",
      403
    );
  }

  if (
    input.action === "REFUND" &&
    actor.role !== USER_ROLES.OWNER &&
    actor.role !== USER_ROLES.MANAGER
  ) {
    throw new PaymentError(
      "Only OWNER or MANAGER can record payment refunds or corrections.",
      403
    );
  }

  // Idempotency check
  if (input.idempotencyKey) {
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: {
        order: {
          include: {
            table: { select: { tableNumber: true } },
            _count: { select: { items: true } },
            payments: {
              include: { recordedBy: { select: { name: true, role: true } } },
              orderBy: { createdAt: "desc" },
            },
          },
        },
        recordedBy: { select: { name: true, role: true } },
      },
    });
    if (existingPayment) {
      return {
        deduplicated: true,
        payment: serializePaymentRecord(existingPayment),
        order: serializeOrderForPayment(existingPayment.order),
      };
    }
  }

  const settings = await prisma.cafeSettings.findUnique({
    where: { cafeId },
    select: { allowPartialPayments: true },
  });
  const allowPartial = Boolean(settings?.allowPartialPayments);

  const ipAddress = request
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      request.headers.get("x-real-ip") ||
      null
    : null;
  const userAgent = request ? request.headers.get("user-agent") || null : null;

  const result = await prisma.$transaction(
    async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, cafeId },
        include: {
          table: { select: { tableNumber: true } },
        },
      });

      if (!order) {
        throw new PaymentError("Order not found.", 404);
      }

      if (order.orderStatus === ORDER_STATUSES.CANCELLED && input.action === "COLLECT") {
        throw new PaymentError("Cannot collect payment for a cancelled order.", 400);
      }

      const totalAmount = Number(order.totalAmount);
      const currentPaid = Number(order.paidAmount);
      const amount = roundMoney(input.amount);

      let nextPaidAmount = currentPaid;
      let nextPaymentStatus = order.paymentStatus;
      let nextPaymentMethod = order.paymentMethod;
      let paymentRecordStatus = PAYMENT_STATUSES.PAID;
      let isRefund = false;
      let auditAction = "PAYMENT_RECORDED";

      if (input.action === "COLLECT") {
        const remaining = roundMoney(totalAmount - currentPaid);
        if (remaining <= 0 || order.paymentStatus === PAYMENT_STATUSES.PAID) {
          throw new PaymentError("This order is already fully paid.", 400);
        }
        if (amount > remaining) {
          throw new PaymentError(
            `Payment amount (${amount}) exceeds remaining balance (${remaining}).`,
            400
          );
        }
        if (!allowPartial && amount < remaining) {
          throw new PaymentError(
            `Partial payments are disabled. Full remaining balance (${remaining}) is required.`,
            400
          );
        }

        nextPaidAmount = roundMoney(currentPaid + amount);
        nextPaymentStatus =
          nextPaidAmount >= totalAmount
            ? PAYMENT_STATUSES.PAID
            : PAYMENT_STATUSES.PENDING;
        nextPaymentMethod = input.method;
        paymentRecordStatus = PAYMENT_STATUSES.PAID;
      } else if (input.action === "MARK_FAILED") {
        paymentRecordStatus = PAYMENT_STATUSES.FAILED;
        nextPaymentStatus =
          currentPaid >= totalAmount
            ? PAYMENT_STATUSES.PAID
            : PAYMENT_STATUSES.FAILED;
        auditAction = "PAYMENT_FAILED_LOGGED";
      } else if (input.action === "REFUND") {
        if (currentPaid <= 0) {
          throw new PaymentError("No collected payment to refund on this order.", 400);
        }
        if (amount > currentPaid) {
          throw new PaymentError(
            `Refund amount (${amount}) cannot exceed paid amount (${currentPaid}).`,
            400
          );
        }
        isRefund = true;
        paymentRecordStatus = PAYMENT_STATUSES.REFUNDED;
        nextPaidAmount = Math.max(0, roundMoney(currentPaid - amount));
        nextPaymentStatus =
          nextPaidAmount === 0
            ? PAYMENT_STATUSES.REFUNDED
            : nextPaidAmount >= totalAmount
            ? PAYMENT_STATUSES.PAID
            : PAYMENT_STATUSES.PENDING;
        auditAction = "PAYMENT_REFUNDED";
      }

      const createdPayment = await tx.payment.create({
        data: {
          cafeId,
          orderId: order.id,
          idempotencyKey: input.idempotencyKey || null,
          amount: amount.toFixed(2),
          method: input.method,
          status: paymentRecordStatus,
          isRefund,
          referenceNumber: input.referenceNumber || null,
          notes: input.notes || null,
          recordedById: actor.id,
          paidAt: new Date(),
        },
        include: {
          order: {
            select: {
              orderNumber: true,
              table: { select: { tableNumber: true } },
            },
          },
          recordedBy: { select: { name: true, role: true } },
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          paidAmount: nextPaidAmount.toFixed(2),
          paymentStatus: nextPaymentStatus,
          paymentMethod: nextPaymentMethod,
        },
        include: {
          table: { select: { tableNumber: true } },
          _count: { select: { items: true } },
          payments: {
            include: { recordedBy: { select: { name: true, role: true } } },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      await tx.outboxEvent.create({
        data: {
          cafeId,
          eventType: "payment.updated",
          aggregateType: "Order",
          aggregateId: order.id,
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            tableNumber: order.table?.tableNumber || "",
            paymentStatus: updatedOrder.paymentStatus,
            paymentMethod: updatedOrder.paymentMethod,
            paidAmount: Number(updatedOrder.paidAmount),
            totalAmount: Number(updatedOrder.totalAmount),
            lastPaymentId: createdPayment.id,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          cafeId,
          userId: actor.id,
          action: auditAction,
          entityType: "Payment",
          entityId: createdPayment.id,
          metadata: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount,
            method: input.method,
            isRefund,
            resultingPaymentStatus: updatedOrder.paymentStatus,
          },
          ipAddress,
          userAgent,
        },
      });

      return { createdPayment, updatedOrder };
    },
    { maxWait: 10000, timeout: 20000 }
  );

  await flushOutboxEvents(cafeId).catch(() => {});

  return {
    deduplicated: false,
    payment: serializePaymentRecord(result.createdPayment),
    order: serializeOrderForPayment(result.updatedOrder),
  };
}
