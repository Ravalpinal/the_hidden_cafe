"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChefHat,
  ArrowLeft,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RefreshCw,
  Flame,
  CheckCircle2,
  BellRing,
  Clock,
  AlertCircle,
  Printer,
  RotateCcw,
} from "lucide-react";
import LogoutButton from "@/components/shared/LogoutButton";
import KitchenTicketModal from "@/components/shared/KitchenTicketModal";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch {
    // Ignore autoplay restriction before first user interaction
  }
}

function formatElapsedMinutes(createdAtIso, nowMs) {
  const diffMin = Math.max(
    0,
    Math.floor((nowMs - new Date(createdAtIso).getTime()) / 60000)
  );
  if (diffMin < 1) return "Just now";
  return `${diffMin}m`;
}

function KitchenOrderCard({
  order,
  nowMs,
  busyId,
  printBusyId,
  onMoveStatus,
  onPreviewTicket,
  onReprint,
  onRetryPrint,
  primaryAction,
  secondaryAction = null,
  accentBorder,
}) {
  const diffMin = Math.floor(
    (nowMs - new Date(order.createdAt).getTime()) / 60000
  );
  const isOverdue = diffMin >= 15 && order.orderStatus !== "READY";
  const printJob = order.latestPrintJob;

  return (
    <article
      className={`rounded-2xl border-2 bg-stone-900 p-5 shadow-lg space-y-4 ${accentBorder}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-block rounded-lg bg-amber-400 px-3 py-1 text-base font-extrabold text-stone-950 tracking-wide">
            TABLE {order.tableNumber}
          </span>
          <p className="mt-1.5 font-mono text-sm font-semibold text-stone-300">
            #{order.orderNumber}
            {order.customerName ? ` • ${order.customerName}` : ""}
          </p>
        </div>

        <div className="text-right">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
              isOverdue
                ? "bg-red-500/20 text-red-300 border border-red-400/40 animate-pulse"
                : "bg-stone-800 text-stone-200 border border-stone-700"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{formatElapsedMinutes(order.createdAt, nowMs)}</span>
          </span>
          <p className="mt-1 text-[11px] text-stone-400">
            {new Date(order.createdAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
      </div>

      {/* Item List */}
      <ul className="space-y-2.5 border-y border-stone-800 py-3.5">
        {order.items.map((item) => (
          <li key={item.id} className="space-y-1">
            <div className="flex items-baseline gap-2.5">
              <span className="inline-flex h-7 min-w-7 px-1.5 items-center justify-center rounded-md bg-stone-800 text-amber-300 font-extrabold text-base">
                {item.quantity}×
              </span>
              <span className="text-lg font-bold text-white leading-snug">
                {item.productName}
                {item.variantName ? (
                  <span className="text-amber-300 font-semibold">
                    {" "}
                    ({item.variantName})
                  </span>
                ) : null}
              </span>
            </div>

            {item.addOns?.length > 0 && (
              <p className="pl-9 text-sm font-medium text-sky-300">
                +{" "}
                {item.addOns
                  .map((a) => `${a.name} ×${a.quantity}`)
                  .join(" • ")}
              </p>
            )}

            {item.specialInstructions && (
              <p className="ml-9 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 text-xs font-semibold text-amber-200">
                Note: {item.specialInstructions}
              </p>
            )}
          </li>
        ))}
      </ul>

      {order.specialInstructions && (
        <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3.5 py-2.5 text-sm font-semibold text-red-200">
          Kitchen Note: {order.specialInstructions}
        </div>
      )}

      {/* Print Status & Ticket Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-950/70 border border-stone-800 px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <Printer
            className={`h-3.5 w-3.5 shrink-0 ${
              printJob?.status === "FAILED"
                ? "text-red-400"
                : printJob?.status === "PRINTED"
                ? "text-emerald-400"
                : "text-amber-300"
            }`}
          />
          <span
            className={`font-semibold truncate ${
              printJob?.status === "FAILED"
                ? "text-red-300"
                : printJob?.status === "PRINTED"
                ? "text-emerald-300"
                : "text-stone-300"
            }`}
          >
            {printJob ? `Print: ${printJob.status}` : "Print: Not queued"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPreviewTicket(order)}
            className="rounded-lg border border-stone-700 bg-stone-800 px-2 py-1 text-[11px] font-semibold text-stone-200 hover:bg-stone-700 cursor-pointer"
          >
            Ticket
          </button>
          {printJob?.status === "FAILED" ? (
            <button
              type="button"
              disabled={printBusyId === order.id}
              onClick={() => onRetryPrint(order.id, printJob.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 border border-red-400/40 px-2 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/30 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={printBusyId === order.id}
              onClick={() => onReprint(order.id)}
              className="rounded-lg border border-stone-700 bg-stone-800 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-stone-700 disabled:opacity-50 cursor-pointer"
            >
              Reprint
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        {secondaryAction && (
          <button
            type="button"
            disabled={busyId === order.id}
            onClick={() => onMoveStatus(order.id, secondaryAction.status)}
            className="rounded-xl border border-stone-700 bg-stone-800 px-3.5 py-3 text-sm font-semibold text-stone-300 hover:bg-stone-700 disabled:opacity-50 cursor-pointer"
          >
            {secondaryAction.label}
          </button>
        )}
        {primaryAction && (
          <button
            type="button"
            disabled={busyId === order.id}
            onClick={() => onMoveStatus(order.id, primaryAction.status)}
            className={`flex-1 rounded-xl px-4 py-3 text-base font-extrabold transition-colors disabled:opacity-50 cursor-pointer ${primaryAction.className}`}
          >
            {busyId === order.id ? "Updating..." : primaryAction.label}
          </button>
        )}
      </div>
    </article>
  );
}

export default function KitchenBoardClient({
  user,
  initialData,
  initialNowMs,
}) {
  const [orders, setOrders] = useState(initialData.orders || []);
  const [soundEnabled, setSoundEnabled] = useState(
    initialData.kitchenSoundEnabled ?? true
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState(initialNowMs);
  const [busyId, setBusyId] = useState(null);
  const [printBusyId, setPrintBusyId] = useState(null);
  const [previewOrder, setPreviewOrder] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const knownOrderIdsRef = useRef(
    new Set((initialData.orders || []).map((o) => o.id))
  );

  const applyKitchenPayload = useCallback(
    (payload) => {
      const nextOrders = payload.orders || [];
      const hasBrandNew = nextOrders.some(
        (o) =>
          (o.orderStatus === "NEW" || o.orderStatus === "ACCEPTED") &&
          !knownOrderIdsRef.current.has(o.id)
      );

      knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
      if (hasBrandNew && soundEnabled) {
        playChime();
      }
      setOrders(nextOrders);
    },
    [soundEnabled]
  );

  const fetchKitchenOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch("/api/kitchen/orders");
        if (!res.ok) return;
        const payload = await res.json();
        applyKitchenPayload(payload);
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [applyKitchenPayload]
  );

  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(clockTimer);
  }, []);

  const { status: realtimeStatus } = useRealtimeEvents({
    enabled: true,
    eventTypes: [
      "order.created",
      "order.updated",
      "order.accepted",
      "order.preparing",
      "order.ready",
      "order.completed",
      "printjob.updated",
    ],
    onEvent: () => {
      fetchKitchenOrders({ silent: true });
    },
  });

  // Slow backup sync only in case SSE connection is temporarily reconnecting
  useEffect(() => {
    const pollTimer = setInterval(() => {
      fetchKitchenOrders({ silent: true });
    }, 20000);
    return () => clearInterval(pollTimer);
  }, [fetchKitchenOrders]);

  async function handleMoveStatus(orderId, nextStatus) {
    setError("");
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/kitchen/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to update order status");
        return;
      }
      await fetchKitchenOrders({ silent: true });
    } finally {
      setBusyId(null);
    }
  }

  async function handleReprint(orderId) {
    setError("");
    setPrintBusyId(orderId);
    try {
      const res = await fetch("/api/print-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to queue reprint job");
        return;
      }
      await fetchKitchenOrders({ silent: true });
    } finally {
      setPrintBusyId(null);
    }
  }

  async function handleRetryPrint(orderId, printJobId) {
    setError("");
    setPrintBusyId(orderId);
    try {
      const res = await fetch(`/api/print-jobs/${printJobId}/retry`, {
        method: "POST",
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to retry print job");
        return;
      }
      await fetchKitchenOrders({ silent: true });
    } finally {
      setPrintBusyId(null);
    }
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  const newOrders = orders.filter(
    (o) => o.orderStatus === "NEW" || o.orderStatus === "ACCEPTED"
  );
  const preparingOrders = orders.filter((o) => o.orderStatus === "PREPARING");
  const readyOrders = orders.filter((o) => o.orderStatus === "READY");
  const failedPrintOrders = orders.filter(
    (o) => o.latestPrintJob?.status === "FAILED"
  );

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-950/95 backdrop-blur px-4 sm:px-6 py-3.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center">
              <ChefHat className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-amber-100">
                Kitchen Display System
              </h1>
              <p className="text-xs text-stone-400">
                {user.cafe?.name || "The Hidden Café & Restro"} • {user.name} (
                {user.role})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                realtimeStatus === "connected"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeStatus === "connected"
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              {realtimeStatus === "connected"
                ? "Real-Time Live"
                : "Syncing..."}
            </span>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title="Toggle new order chime"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                soundEnabled
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-stone-700 bg-stone-900 text-stone-400"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? "Sound On" : "Muted"}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Fullscreen</span>
            </button>

            <button
              type="button"
              onClick={() => fetchKitchenOrders()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {user.role !== "KITCHEN" && (
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Admin</span>
              </Link>
            )}

            <LogoutButton className="!bg-stone-900 !border-stone-700 !text-stone-200 hover:!bg-stone-800" />
          </div>
        </div>
      </header>

      {error && (
        <div className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-sm text-red-200 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {failedPrintOrders.length > 0 && (
        <div className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                <strong>{failedPrintOrders.length}</strong> kitchen ticket
                {failedPrintOrders.length > 1 ? "s" : ""} failed to print:{" "}
                {failedPrintOrders
                  .map(
                    (o) =>
                      `#${o.orderNumber} (${
                        o.latestPrintJob?.lastError || "Printer offline"
                      })`
                  )
                  .join(", ")}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3-Column Kitchen Board */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Column 1: NEW ORDERS */}
        <section className="rounded-3xl border border-sky-500/30 bg-stone-900/40 p-4 space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-sky-500/20 border border-sky-400/30 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sky-200">
              <BellRing className="h-5 w-5" />
              <h2 className="text-lg font-extrabold tracking-wide uppercase">
                New Orders
              </h2>
            </div>
            <span className="rounded-full bg-sky-400 px-3 py-0.5 text-sm font-extrabold text-stone-950">
              {newOrders.length}
            </span>
          </div>

          {newOrders.length === 0 ? (
            <p className="py-12 text-center text-sm text-stone-500">
              No new orders waiting.
            </p>
          ) : (
            <div className="space-y-4">
              {newOrders.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busyId={busyId}
                  printBusyId={printBusyId}
                  onMoveStatus={handleMoveStatus}
                  onPreviewTicket={setPreviewOrder}
                  onReprint={handleReprint}
                  onRetryPrint={handleRetryPrint}
                  accentBorder="border-sky-500/50"
                  primaryAction={{
                    status: "PREPARING",
                    label: "Start Preparing",
                    className: "bg-amber-500 text-stone-950 hover:bg-amber-400",
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Column 2: PREPARING ORDERS */}
        <section className="rounded-3xl border border-amber-500/30 bg-stone-900/40 p-4 space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-amber-500/20 border border-amber-400/30 px-4 py-3">
            <div className="flex items-center gap-2.5 text-amber-200">
              <Flame className="h-5 w-5" />
              <h2 className="text-lg font-extrabold tracking-wide uppercase">
                Preparing
              </h2>
            </div>
            <span className="rounded-full bg-amber-400 px-3 py-0.5 text-sm font-extrabold text-stone-950">
              {preparingOrders.length}
            </span>
          </div>

          {preparingOrders.length === 0 ? (
            <p className="py-12 text-center text-sm text-stone-500">
              Nothing cooking right now.
            </p>
          ) : (
            <div className="space-y-4">
              {preparingOrders.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busyId={busyId}
                  printBusyId={printBusyId}
                  onMoveStatus={handleMoveStatus}
                  onPreviewTicket={setPreviewOrder}
                  onReprint={handleReprint}
                  onRetryPrint={handleRetryPrint}
                  accentBorder="border-amber-500/50"
                  secondaryAction={{ status: "NEW", label: "Back" }}
                  primaryAction={{
                    status: "READY",
                    label: "Mark Ready",
                    className:
                      "bg-emerald-500 text-stone-950 hover:bg-emerald-400",
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Column 3: READY ORDERS */}
        <section className="rounded-3xl border border-emerald-500/30 bg-stone-900/40 p-4 space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-emerald-500/20 border border-emerald-400/30 px-4 py-3">
            <div className="flex items-center gap-2.5 text-emerald-200">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-lg font-extrabold tracking-wide uppercase">
                Ready to Serve
              </h2>
            </div>
            <span className="rounded-full bg-emerald-400 px-3 py-0.5 text-sm font-extrabold text-stone-950">
              {readyOrders.length}
            </span>
          </div>

          {readyOrders.length === 0 ? (
            <p className="py-12 text-center text-sm text-stone-500">
              No orders waiting for pickup.
            </p>
          ) : (
            <div className="space-y-4">
              {readyOrders.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busyId={busyId}
                  printBusyId={printBusyId}
                  onMoveStatus={handleMoveStatus}
                  onPreviewTicket={setPreviewOrder}
                  onReprint={handleReprint}
                  onRetryPrint={handleRetryPrint}
                  accentBorder="border-emerald-500/50"
                  secondaryAction={{
                    status: "PREPARING",
                    label: "Back to Prep",
                  }}
                  primaryAction={null}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <KitchenTicketModal
        open={Boolean(previewOrder)}
        onClose={() => setPreviewOrder(null)}
        cafeName={user.cafe?.name || "The Hidden Café & Restro"}
        isReprint={Boolean(previewOrder?.latestPrintJob?.isReprint)}
        payload={
          previewOrder
            ? {
                orderNumber: previewOrder.orderNumber,
                tableNumber: previewOrder.tableNumber,
                customerName: previewOrder.customerName,
                specialInstructions: previewOrder.specialInstructions,
                createdAt: previewOrder.createdAt,
                items: (previewOrder.items || []).map((item) => ({
                  name: item.productName,
                  variant: item.variantName,
                  quantity: item.quantity,
                  addOns: item.addOns || [],
                  specialInstructions: item.specialInstructions,
                })),
              }
            : null
        }
      />
    </div>
  );
}
