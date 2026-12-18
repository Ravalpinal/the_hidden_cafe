import prisma from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { PRINT_JOB_STATUSES } from "@/lib/constants";
import { REALTIME_EVENTS } from "@/lib/realtime";
import { flushOutboxEvents } from "@/services/outbox.service";

export class PrintJobValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "PrintJobValidationError";
    this.status = status;
  }
}

export function serializePrintJob(job) {
  return {
    id: job.id,
    cafeId: job.cafeId,
    orderId: job.orderId,
    orderNumber: job.order?.orderNumber || job.payload?.orderNumber || "",
    tableNumber:
      job.order?.table?.tableNumber || job.payload?.tableNumber || "",
    jobType: job.jobType,
    status: job.status,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    lastError: job.lastError || "",
    isReprint: job.isReprint,
    payload: job.payload,
    requestedByName: job.requestedBy?.name || null,
    claimedAt: job.claimedAt ? job.claimedAt.toISOString() : null,
    printedAt: job.printedAt ? job.printedAt.toISOString() : null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

/**
 * Builds an immutable kitchen ticket payload strictly excluding financial figures.
 */
export function buildKitchenTicketPayload(order) {
  return {
    orderNumber: order.orderNumber,
    tableNumber: order.table?.tableNumber || "",
    customerName: order.customerName || null,
    specialInstructions: order.specialInstructions || null,
    createdAt: order.createdAt.toISOString(),
    items: (order.items || []).map((item) => ({
      name: item.productNameSnapshot,
      variant: item.variantNameSnapshot || null,
      quantity: item.quantity,
      addOns: (item.addOns || []).map((addon) => ({
        name: addon.addOnNameSnapshot,
        quantity: addon.quantity,
      })),
      specialInstructions: item.specialInstructions || null,
    })),
  };
}

export async function listPrintJobs({
  cafeId,
  status = "",
  orderId = "",
  claimableOnly = false,
  limit = 50,
}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const staleClaimCutoff = new Date(Date.now() - 2 * 60 * 1000);

  let where = {
    cafeId,
    ...(orderId ? { orderId } : {}),
  };

  if (claimableOnly) {
    where = {
      ...where,
      OR: [
        { status: PRINT_JOB_STATUSES.PENDING },
        {
          status: PRINT_JOB_STATUSES.CLAIMED,
          claimedAt: { lt: staleClaimCutoff },
        },
        {
          status: PRINT_JOB_STATUSES.PRINTING,
          claimedAt: { lt: staleClaimCutoff },
        },
      ],
    };
  } else if (status && Object.values(PRINT_JOB_STATUSES).includes(status)) {
    where = {
      ...where,
      status,
    };
  }

  const [jobs, counts] = await Promise.all([
    prisma.printJob.findMany({
      where,
      include: {
        order: {
          select: {
            orderNumber: true,
            table: { select: { tableNumber: true } },
          },
        },
        requestedBy: { select: { name: true } },
      },
      orderBy: claimableOnly ? { createdAt: "asc" } : { createdAt: "desc" },
      take: safeLimit,
    }),
    prisma.printJob.groupBy({
      by: ["status"],
      where: { cafeId },
      _count: { _all: true },
    }),
  ]);

  const summary = {
    PENDING: 0,
    CLAIMED: 0,
    PRINTING: 0,
    PRINTED: 0,
    FAILED: 0,
  };
  for (const row of counts) {
    summary[row.status] = row._count._all;
  }

  return {
    jobs: jobs.map(serializePrintJob),
    summary,
  };
}

export async function getPrintJobById({ cafeId, printJobId }) {
  const job = await prisma.printJob.findFirst({
    where: { id: printJobId, cafeId },
    include: {
      order: {
        select: {
          orderNumber: true,
          table: { select: { tableNumber: true } },
        },
      },
      requestedBy: { select: { name: true } },
    },
  });

  if (!job) {
    throw new PrintJobValidationError("Print job not found", 404);
  }

  return serializePrintJob(job);
}

/**
 * Creates a manual reprint job for an existing order without risking duplicate
 * initial print jobs.
 */
export async function createReprintJob({
  cafeId,
  orderId,
  actor,
  request = null,
}) {
  const [order, settings] = await Promise.all([
    prisma.order.findFirst({
      where: { id: orderId, cafeId },
      include: {
        table: { select: { tableNumber: true } },
        items: { include: { addOns: true } },
      },
    }),
    prisma.cafeSettings.findUnique({
      where: { cafeId },
      select: { printRetryLimit: true },
    }),
  ]);

  if (!order) {
    throw new PrintJobValidationError("Order not found", 404);
  }

  const payload = buildKitchenTicketPayload(order);
  const maxAttempts = settings?.printRetryLimit ?? 3;

  const created = await prisma.$transaction(async (tx) => {
    const job = await tx.printJob.create({
      data: {
        cafeId,
        orderId: order.id,
        jobType: "KITCHEN_TICKET",
        status: PRINT_JOB_STATUSES.PENDING,
        payload,
        maxAttempts,
        isReprint: true,
        requestedById: actor.id,
      },
      include: {
        order: {
          select: {
            orderNumber: true,
            table: { select: { tableNumber: true } },
          },
        },
        requestedBy: { select: { name: true } },
      },
    });

    await tx.outboxEvent.create({
      data: {
        cafeId,
        eventType: REALTIME_EVENTS.PRINTJOB_UPDATED,
        aggregateType: "PrintJob",
        aggregateId: job.id,
        payload: {
          printJobId: job.id,
          orderId: order.id,
          orderNumber: order.orderNumber,
          status: job.status,
          isReprint: true,
        },
      },
    });

    return job;
  }, { maxWait: 10000, timeout: 20000 });

  await recordAuditLog({
    cafeId,
    userId: actor.id,
    action: "PRINT_JOB_REPRINT_REQUESTED",
    entityType: "PrintJob",
    entityId: created.id,
    metadata: {
      orderId: order.id,
      orderNumber: order.orderNumber,
      isReprint: true,
    },
    request,
  });

  await flushOutboxEvents(cafeId).catch(() => {});
  return serializePrintJob(created);
}

/**
 * Updates print job lifecycle status from the printer agent or authorized staff.
 * Uses conditional atomic transitions so two agents cannot claim/print the same job twice.
 */
export async function updatePrintJobStatus({
  cafeId,
  printJobId,
  status,
  lastError = null,
  actor = null,
  request = null,
}) {
  const existing = await prisma.printJob.findFirst({
    where: { id: printJobId, cafeId },
    include: {
      order: { select: { orderNumber: true } },
    },
  });

  if (!existing) {
    throw new PrintJobValidationError("Print job not found", 404);
  }

  if (existing.status === PRINT_JOB_STATUSES.PRINTED) {
    throw new PrintJobValidationError(
      "This print job is already printed. Use Reprint to issue a new kitchen copy.",
      409
    );
  }

  const now = new Date();
  const staleClaimCutoff = new Date(Date.now() - 2 * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    if (status === PRINT_JOB_STATUSES.CLAIMED) {
      const claimResult = await tx.printJob.updateMany({
        where: {
          id: printJobId,
          cafeId,
          OR: [
            { status: PRINT_JOB_STATUSES.PENDING },
            {
              status: PRINT_JOB_STATUSES.CLAIMED,
              claimedAt: { lt: staleClaimCutoff },
            },
            {
              status: PRINT_JOB_STATUSES.PRINTING,
              claimedAt: { lt: staleClaimCutoff },
            },
          ],
        },
        data: {
          status: PRINT_JOB_STATUSES.CLAIMED,
          claimedAt: now,
          lastError: null,
        },
      });

      if (claimResult.count === 0) {
        throw new PrintJobValidationError(
          "Print job was already claimed by another printer worker.",
          409
        );
      }
    } else if (status === PRINT_JOB_STATUSES.PRINTING) {
      const printingResult = await tx.printJob.updateMany({
        where: {
          id: printJobId,
          cafeId,
          status: {
            in: [PRINT_JOB_STATUSES.PENDING, PRINT_JOB_STATUSES.CLAIMED],
          },
        },
        data: {
          status: PRINT_JOB_STATUSES.PRINTING,
          claimedAt: existing.claimedAt || now,
        },
      });

      if (printingResult.count === 0) {
        throw new PrintJobValidationError(
          "Print job cannot move to PRINTING from its current status.",
          409
        );
      }
    } else if (status === PRINT_JOB_STATUSES.PRINTED) {
      const printedResult = await tx.printJob.updateMany({
        where: {
          id: printJobId,
          cafeId,
          status: {
            in: [
              PRINT_JOB_STATUSES.PENDING,
              PRINT_JOB_STATUSES.CLAIMED,
              PRINT_JOB_STATUSES.PRINTING,
            ],
          },
        },
        data: {
          status: PRINT_JOB_STATUSES.PRINTED,
          printedAt: now,
          lastError: null,
          attempts: { increment: 1 },
        },
      });

      if (printedResult.count === 0) {
        throw new PrintJobValidationError(
          "Print job could not be marked as PRINTED.",
          409
        );
      }
    } else if (status === PRINT_JOB_STATUSES.FAILED) {
      const nextAttemptCount = existing.attempts + 1;
      await tx.printJob.update({
        where: { id: printJobId },
        data: {
          status: PRINT_JOB_STATUSES.FAILED,
          attempts: nextAttemptCount,
          lastError: lastError
            ? String(lastError).slice(0, 500)
            : "Printer connection failed",
        },
      });
    } else {
      throw new PrintJobValidationError("Unsupported print job status", 400);
    }

    const freshJob = await tx.printJob.findUnique({
      where: { id: printJobId },
      include: {
        order: {
          select: {
            orderNumber: true,
            table: { select: { tableNumber: true } },
          },
        },
        requestedBy: { select: { name: true } },
      },
    });

    await tx.outboxEvent.create({
      data: {
        cafeId,
        eventType: REALTIME_EVENTS.PRINTJOB_UPDATED,
        aggregateType: "PrintJob",
        aggregateId: freshJob.id,
        payload: {
          printJobId: freshJob.id,
          orderId: freshJob.orderId,
          orderNumber: freshJob.order?.orderNumber || "",
          status: freshJob.status,
          lastError: freshJob.lastError || "",
        },
      },
    });

    return freshJob;
  }, { maxWait: 10000, timeout: 20000 });

  if (actor) {
    await recordAuditLog({
      cafeId,
      userId: actor.id,
      action: `PRINT_JOB_${status}`,
      entityType: "PrintJob",
      entityId: updated.id,
      metadata: {
        oldStatus: existing.status,
        newStatus: updated.status,
        lastError: updated.lastError,
      },
      request,
    });
  }

  await flushOutboxEvents(cafeId).catch(() => {});
  return serializePrintJob(updated);
}

/**
 * Resets a FAILED (or stuck CLAIMED/PRINTING) print job to PENDING so the
 * local printer agent can retry printing it. Rejects already-PRINTED jobs.
 */
export async function retryPrintJob({
  cafeId,
  printJobId,
  actor,
  request = null,
}) {
  const existing = await prisma.printJob.findFirst({
    where: { id: printJobId, cafeId },
    include: {
      order: { select: { orderNumber: true } },
    },
  });

  if (!existing) {
    throw new PrintJobValidationError("Print job not found", 404);
  }

  if (existing.status === PRINT_JOB_STATUSES.PRINTED) {
    throw new PrintJobValidationError(
      "Job was already printed. Use Reprint instead to avoid accidental duplicates.",
      409
    );
  }

  const retried = await prisma.$transaction(async (tx) => {
    const job = await tx.printJob.update({
      where: { id: printJobId },
      data: {
        status: PRINT_JOB_STATUSES.PENDING,
        claimedAt: null,
        lastError: null,
        attempts: 0,
      },
      include: {
        order: {
          select: {
            orderNumber: true,
            table: { select: { tableNumber: true } },
          },
        },
        requestedBy: { select: { name: true } },
      },
    });

    await tx.outboxEvent.create({
      data: {
        cafeId,
        eventType: REALTIME_EVENTS.PRINTJOB_UPDATED,
        aggregateType: "PrintJob",
        aggregateId: job.id,
        payload: {
          printJobId: job.id,
          orderId: job.orderId,
          orderNumber: job.order?.orderNumber || "",
          status: job.status,
        },
      },
    });

    return job;
  }, { maxWait: 10000, timeout: 20000 });

  await recordAuditLog({
    cafeId,
    userId: actor.id,
    action: "PRINT_JOB_RETRIED",
    entityType: "PrintJob",
    entityId: retried.id,
    metadata: {
      oldStatus: existing.status,
      lastError: existing.lastError,
      newStatus: retried.status,
    },
    request,
  });

  await flushOutboxEvents(cafeId).catch(() => {});
  return serializePrintJob(retried);
}
