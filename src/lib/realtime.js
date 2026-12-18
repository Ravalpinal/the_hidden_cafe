import crypto from "node:crypto";
import { EventEmitter } from "node:events";

const globalForRealtime = globalThis;

function getEmitter() {
  if (!globalForRealtime.__hcRealtimeEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForRealtime.__hcRealtimeEmitter = emitter;
  }
  return globalForRealtime.__hcRealtimeEmitter;
}

export const REALTIME_EVENTS = {
  ORDER_CREATED: "order.created",
  ORDER_UPDATED: "order.updated",
  ORDER_ACCEPTED: "order.accepted",
  ORDER_PREPARING: "order.preparing",
  ORDER_READY: "order.ready",
  ORDER_COMPLETED: "order.completed",
  PAYMENT_UPDATED: "payment.updated",
  TABLE_UPDATED: "table.updated",
  PRINTJOB_UPDATED: "printjob.updated",
};

/**
 * Publishes an event to local SSE subscribers for a cafe, and optionally
 * triggers Pusher Channels REST API if Pusher env credentials are configured.
 */
export async function broadcastRealtimeEvent({
  id,
  cafeId,
  eventType,
  aggregateType,
  aggregateId,
  payload,
  createdAt,
}) {
  const envelope = {
    id,
    cafeId,
    eventType,
    aggregateType,
    aggregateId,
    payload,
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : createdAt || new Date().toISOString(),
  };

  // 1. In-process broadcast to SSE listeners
  const emitter = getEmitter();
  emitter.emit(`cafe:${cafeId}`, envelope);

  // 2. Optional Pusher HTTP REST broadcast when configured
  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2";

  if (appId && key && secret) {
    try {
      const bodyStr = JSON.stringify({
        name: eventType,
        channels: [`private-cafe-${cafeId}`],
        data: JSON.stringify(envelope),
      });
      const bodyMd5 = crypto.createHash("md5").update(bodyStr).digest("hex");
      const timestamp = Math.floor(Date.now() / 1000);
      const path = `/apps/${appId}/events`;
      const query = `auth_key=${key}&auth_timestamp=${timestamp}&auth_version=1.0&body_md5=${bodyMd5}`;
      const stringToSign = `POST\n${path}\n${query}`;
      const signature = crypto
        .createHmac("sha256", secret)
        .update(stringToSign)
        .digest("hex");

      const url = `https://api-${cluster}.pusher.com${path}?${query}&auth_signature=${signature}`;
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });
    } catch (error) {
      console.error("Optional Pusher broadcast error:", error);
    }
  }

  return envelope;
}

/**
 * Subscribe to real-time events for a specific cafeId. Returns unsubscribe fn.
 */
export function subscribeToCafeEvents(cafeId, listener) {
  const emitter = getEmitter();
  const channel = `cafe:${cafeId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
