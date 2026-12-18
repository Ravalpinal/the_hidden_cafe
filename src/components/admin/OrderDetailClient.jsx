"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Receipt,
  IndianRupee,
  History,
  Printer,
  RotateCcw,
  Eye,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";
import KitchenTicketModal from "@/components/shared/KitchenTicketModal";

const ORDER_STATUSES_LIST = [
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
  "COMPLETED",
];

export default function OrderDetailClient({ initialDetail }) {
  const router = useRouter();
  const [detail, setDetail] = useState(initialDetail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [printBusy, setPrintBusy] = useState(false);
  const [previewJob, setPreviewJob] = useState(null);

  const { order, currencySymbol, cafeName } = detail;

  const refreshDetail = useCallback(async () => {
    const res = await fetch(`/api/orders/${order.id}`);
    if (res.ok) {
      const next = await res.json();
      setDetail(next);
      router.refresh();
    }
  }, [order.id, router]);

  useRealtimeEvents({
    enabled: true,
    eventTypes: [
      "order.updated",
      "order.accepted",
      "order.preparing",
      "order.ready",
      "order.completed",
      "payment.updated",
      "printjob.updated",
    ],
    onEvent: (evt) => {
      if (!evt?.payload?.orderId || evt.payload.orderId === order.id) {
        refreshDetail();
      }
    },
  });

  async function handleReprint() {
    setError("");
    setPrintBusy(true);
    try {
      const res = await fetch("/api/print-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to queue kitchen reprint");
        return;
      }
      await refreshDetail();
    } finally {
      setPrintBusy(false);
    }
  }

  async function handleRetryPrintJob(printJobId) {
    setError("");
    setPrintBusy(true);
    try {
      const res = await fetch(`/api/print-jobs/${printJobId}/retry`, {
        method: "POST",
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to retry print job");
        return;
      }
      await refreshDetail();
    } finally {
      setPrintBusy(false);
    }
  }

  async function handleStatusChange(nextStatus) {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to update order status");
        return;
      }
      await refreshDetail();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to cancel order");
        return;
      }
      setCancelOpen(false);
      await refreshDetail();
    } finally {
      setBusy(false);
    }
  }

  const canCancel =
    order.orderStatus !== "COMPLETED" && order.orderStatus !== "CANCELLED";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Orders</span>
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold font-mono text-stone-900">
              {order.orderNumber}
            </h1>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
              Table {order.tableNumber}
            </span>
            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-900">
              {order.orderStatus}
            </span>
            <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
              Payment: {order.paymentStatus}
              {order.paymentMethod ? ` (${order.paymentMethod})` : ""}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1 flex items-center gap-2">
            <Clock className="h-3.5 w-3.5" />
            <span>{new Date(order.createdAt).toLocaleString("en-IN")}</span>
            {order.customerName && <span>• Customer: {order.customerName}</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {order.orderStatus !== "CANCELLED" && (
            <select
              disabled={busy}
              value={order.orderStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-900"
            >
              {ORDER_STATUSES_LIST.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          )}

          {order.paymentStatus === "PENDING" &&
            order.orderStatus !== "CANCELLED" && (
              <Link
                href="/admin/payments"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800"
              >
                <IndianRupee className="h-4 w-4" />
                <span>Collect Payment</span>
              </Link>
            )}

          {canCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setCancelOpen(true);
                setCancelReason("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              <span>Cancel Order</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {order.cancellationReason && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <strong>Cancellation Reason:</strong> {order.cancellationReason}
          {order.cancelledByName ? ` (by ${order.cancelledByName})` : ""}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Items */}
        <section className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-amber-700" />
            <span>Ordered Items</span>
          </h2>

          <div className="divide-y divide-stone-100">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex items-start justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-semibold text-stone-900">
                    {item.quantity} × {item.productName}
                    {item.variantName ? ` (${item.variantName})` : ""}
                  </p>
                  <p className="text-xs text-stone-500">
                    Unit: {formatCurrency(item.unitPrice, currencySymbol)}
                  </p>
                  {item.addOns?.length > 0 && (
                    <p className="text-xs text-stone-600 mt-0.5">
                      Add-ons:{" "}
                      {item.addOns
                        .map(
                          (a) =>
                            `${a.name} ×${a.quantity} (${formatCurrency(
                              a.total,
                              currencySymbol
                            )})`
                        )
                        .join(", ")}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p className="text-xs italic text-amber-800 mt-0.5">
                      Note: {item.specialInstructions}
                    </p>
                  )}
                </div>
                <span className="font-bold text-stone-900">
                  {formatCurrency(item.lineTotal, currencySymbol)}
                </span>
              </div>
            ))}
          </div>

          {order.specialInstructions && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              <strong>Order Instructions:</strong> {order.specialInstructions}
            </div>
          )}

          <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-sm space-y-1.5">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal, currencySymbol)}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Tax ({order.taxRate}%)</span>
              <span>{formatCurrency(order.taxAmount, currencySymbol)}</span>
            </div>
            <div className="flex justify-between font-bold text-base text-stone-900 pt-2 border-t border-stone-200">
              <span>Total</span>
              <span>{formatCurrency(order.totalAmount, currencySymbol)}</span>
            </div>
            <div className="flex justify-between text-xs text-emerald-700">
              <span>Paid Amount</span>
              <span>{formatCurrency(order.paidAmount, currencySymbol)}</span>
            </div>
          </div>
        </section>

        {/* Status History, Payments, Print Jobs */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <History className="h-4 w-4 text-amber-700" />
              <span>Status History</span>
            </h2>
            <ul className="space-y-3 text-xs">
              {order.statusHistory.map((h) => (
                <li
                  key={h.id}
                  className="border-l-2 border-amber-500 pl-3 py-0.5"
                >
                  <p className="font-semibold text-stone-900">
                    {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                  </p>
                  <p className="text-stone-500">
                    {new Date(h.createdAt).toLocaleString("en-IN")} •{" "}
                    {h.changedByName}
                  </p>
                  {h.note && <p className="text-stone-600 mt-0.5">{h.note}</p>}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-amber-700" />
              <span>Payment History ({order.payments.length})</span>
            </h2>
            {order.payments.length === 0 ? (
              <p className="text-xs text-stone-500">No payments recorded yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {order.payments.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-lg border border-stone-200 p-2.5 flex justify-between items-start"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">
                        {p.method} • {p.isRefund ? "REFUND" : p.status}
                      </p>
                      <p className="text-stone-500">
                        {new Date(p.paidAt).toLocaleString("en-IN")} •{" "}
                        {p.recordedByName}
                      </p>
                      {p.notes && (
                        <p className="text-stone-600 mt-0.5">{p.notes}</p>
                      )}
                    </div>
                    <span
                      className={`font-bold ${
                        p.isRefund ? "text-purple-700" : "text-emerald-700"
                      }`}
                    >
                      {p.isRefund ? "-" : "+"}
                      {formatCurrency(p.amount, currencySymbol)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <Printer className="h-4 w-4 text-amber-700" />
                <span>Kitchen Print Jobs ({order.printJobs.length})</span>
              </h2>
              <button
                type="button"
                disabled={printBusy}
                onClick={handleReprint}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1b1612] px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{printBusy ? "Queuing..." : "Reprint"}</span>
              </button>
            </div>

            {order.printJobs.length === 0 ? (
              <p className="text-xs text-stone-500">
                No print jobs queued yet. Click Reprint to queue a kitchen ticket.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {order.printJobs.map((pj) => (
                  <li
                    key={pj.id}
                    className={`rounded-xl border p-3 space-y-2 ${
                      pj.status === "FAILED"
                        ? "border-red-200 bg-red-50/70"
                        : pj.status === "PRINTED"
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-stone-200 bg-stone-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-stone-900">
                          {pj.jobType} {pj.isReprint ? "(Reprint)" : ""}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Attempts: {pj.attempts}/{pj.maxAttempts} •{" "}
                          {pj.printedAt
                            ? `Printed ${new Date(pj.printedAt).toLocaleTimeString("en-IN")}`
                            : `Queued ${new Date(pj.createdAt).toLocaleTimeString("en-IN")}`}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          pj.status === "PRINTED"
                            ? "bg-emerald-100 text-emerald-800"
                            : pj.status === "FAILED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {pj.status}
                      </span>
                    </div>

                    {pj.lastError && (
                      <p className="text-[11px] text-red-700 font-medium">
                        Error: {pj.lastError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {pj.payload && (
                        <button
                          type="button"
                          onClick={() => setPreviewJob(pj)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Preview Ticket</span>
                        </button>
                      )}
                      {pj.status !== "PRINTED" && (
                        <button
                          type="button"
                          disabled={printBusy}
                          onClick={() => handleRetryPrintJob(pj.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Retry Print</span>
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <KitchenTicketModal
        open={Boolean(previewJob)}
        onClose={() => setPreviewJob(null)}
        payload={previewJob?.payload}
        cafeName={cafeName}
        isReprint={Boolean(previewJob?.isReprint)}
      />

      {cancelOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleCancelSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Cancel Order {order.orderNumber}?
            </h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Cancellation reason..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
