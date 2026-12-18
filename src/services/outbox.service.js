import prisma from "@/lib/prisma";
import { broadcastRealtimeEvent } from "@/lib/realtime";

/**
 * Reads PENDING OutboxEvents for a cafe, broadcasts them to subscribers,
 * and marks them PUBLISHED (or records attempt errors for retry).
 * @param {string} cafeId
 * @param {number} [limit]
 */
export async function flushOutboxEvents(cafeId, limit = 25) {
  const pending = await prisma.outboxEvent.findMany({
    where: {
      cafeId,
      status: "PENDING",
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  if (pending.length === 0) return [];

  const delivered = [];

  for (const event of pending) {
    try {
      const envelope = await broadcastRealtimeEvent({
        id: event.id,
        cafeId: event.cafeId,
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload,
        createdAt: event.createdAt,
      });

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: "PUBLISHED",
          publishedAt: new Date(),
          attempts: { increment: 1 },
        },
      });

      delivered.push(envelope);
    } catch (error) {
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          attempts: { increment: 1 },
          lastError: error.message || "Broadcast failed",
          ...(event.attempts + 1 >= 5 ? { status: "FAILED" } : {}),
        },
      });
    }
  }

  return delivered;
}

/**
 * Lists recent outbox events since an ISO timestamp (catch-up / polling fallback).
 */
export async function listRecentOutboxEvents(cafeId, sinceIso = null) {
  const sinceDate = sinceIso ? new Date(sinceIso) : null;
  const validSince =
    sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;

  const events = await prisma.outboxEvent.findMany({
    where: {
      cafeId,
      ...(validSince ? { createdAt: { gt: validSince } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  return events.map((event) => ({
    id: event.id,
    cafeId: event.cafeId,
    eventType: event.eventType,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    payload: event.payload,
    status: event.status,
    createdAt: event.createdAt.toISOString(),
  }));
}
