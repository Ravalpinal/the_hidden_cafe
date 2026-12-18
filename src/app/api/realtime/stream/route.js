import { connection, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { authenticatePrinterAgent } from "@/lib/printer-auth";
import { subscribeToCafeEvents } from "@/lib/realtime";
import { flushOutboxEvents } from "@/services/outbox.service";

export async function GET(request) {
  await connection();

  let cafeId = null;
  let subscriberType = "STAFF";

  const user = await getServerSession();
  if (user) {
    cafeId = user.cafeId;
    subscriberType = user.role;
  } else {
    const printerCafe = await authenticatePrinterAgent(request);
    if (printerCafe) {
      cafeId = printerCafe.id;
      subscriberType = "PRINTER_AGENT";
    }
  }

  if (!cafeId) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const encoder = new TextEncoder();
  let cleanup = null;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const sendEvent = (eventName, data) => {
        safeEnqueue(
          `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
        );
      };

      sendEvent("connected", {
        cafeId,
        subscriberType,
        timestamp: new Date().toISOString(),
      });

      const unsubscribe = subscribeToCafeEvents(cafeId, (envelope) => {
        sendEvent(envelope.eventType, envelope);
      });

      // Flush any pending outbox events immediately and periodically as a durable relay
      void flushOutboxEvents(cafeId).catch(() => {});

      const relayTimer = setInterval(() => {
        if (closed) return;
        void flushOutboxEvents(cafeId).catch(() => {});
      }, 3000);

      const heartbeatTimer = setInterval(() => {
        safeEnqueue(": heartbeat\n\n");
      }, 15000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(relayTimer);
        clearInterval(heartbeatTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore already closed stream
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
