"use client";

import { useEffect, useRef, useState } from "react";

const REALTIME_EVENT_NAMES = [
  "order.created",
  "order.updated",
  "order.accepted",
  "order.preparing",
  "order.ready",
  "order.completed",
  "payment.updated",
  "table.updated",
  "printjob.updated",
];

/**
 * Subscribes to /api/realtime/stream over Server-Sent Events (SSE)
 * and delivers parsed OutboxEvent envelopes to `onEvent`.
 */
export function useRealtimeEvents({
  enabled = true,
  eventTypes = REALTIME_EVENT_NAMES,
  onEvent,
} = {}) {
  const [status, setStatus] = useState(
    enabled ? "connecting" : "disconnected"
  );
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const eventKey = eventTypes.join(",");

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !window.EventSource) {
      return;
    }

    const types = eventKey ? eventKey.split(",") : REALTIME_EVENT_NAMES;
    const source = new EventSource("/api/realtime/stream");

    const handleConnected = () => {
      setStatus("connected");
    };

    const handleMessageEvent = (msgEvent) => {
      try {
        const parsed = JSON.parse(msgEvent.data);
        if (onEventRef.current) {
          onEventRef.current(parsed);
        }
      } catch {
        // Ignore malformed event payload
      }
    };

    const handleError = () => {
      setStatus("reconnecting");
    };

    source.addEventListener("connected", handleConnected);
    source.addEventListener("error", handleError);
    for (const typeName of types) {
      source.addEventListener(typeName, handleMessageEvent);
    }

    return () => {
      source.removeEventListener("connected", handleConnected);
      source.removeEventListener("error", handleError);
      for (const typeName of types) {
        source.removeEventListener(typeName, handleMessageEvent);
      }
      source.close();
    };
  }, [enabled, eventKey]);

  return { status };
}
