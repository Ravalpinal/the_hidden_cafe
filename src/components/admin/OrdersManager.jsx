"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Bell,
  Eye,
  XCircle,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  X,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

const ORDER_STATUS_BADGES = {
  NEW: "bg-blue-100 text-blue-900 border-blue-300",
  ACCEPTED: "bg-indigo-100 text-indigo-900 border-indigo-300",
  PREPARING: "bg-amber-100 text-amber-900 border-amber-300",
  READY: "bg-emerald-100 text-emerald-900 border-emerald-300",
  SERVED: "bg-teal-100 text-teal-900 border-teal-300",
  COMPLETED: "bg-stone-200 text-stone-800 border-stone-300",
  CANCELLED: "bg-red-100 text-red-900 border-red-300",
};

const PAYMENT_STATUS_BADGES = {
  PENDING: "bg-amber-50 text-amber-900 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  FAILED: "bg-red-50 text-red-800 border-red-200",
  REFUNDED: "bg-purple-50 text-purple-800 border-purple-200",
};

const NEXT_STATUS_ACTION = {
  NEW: { status: "ACCEPTED", label: "Accept Order" },
  ACCEPTED: { status: "PREPARING", label: "Start Preparing" },
  PREPARING: { status: "READY", label: "Mark Ready" },
  READY: { status: "SERVED", label: "Mark Served" },
  SERVED: { status: "COMPLETED", label: "Complete Order" },
};

export default function OrdersManager({ initialData }) {
  const [data, setData] = useState(initialData);
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [loading, setLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");

  const prevNewCountRef = useRef(initialData.countsByStatus?.NEW || 0);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    params.set("status", statusFilter);
    if (paymentFilter !== "ALL") params.set("paymentStatus", paymentFilter);
    if (search.trim()) params.set("search", search.trim());
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return params.toString();
  }, [statusFilter, paymentFilter, search, dateFrom, dateTo]);

  const applyOrdersResponse = useCallback((next) => {
    const nextNewCount = next.countsByStatus?.NEW || 0;
    if (nextNewCount > prevNewCountRef.current) {
      setToastMessage(
        `New order received! ${nextNewCount} NEW order(s) waiting.`
      );
    }
    prevNewCountRef.current = nextNewCount;
    setData(next);
  }, []);

  const fetchOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/orders?${buildQueryString()}`);
        if (!res.ok) return;
        const next = await res.json();
        applyOrdersResponse(next);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [buildQueryString, applyOrdersResponse]
  );

  useEffect(() => {
    let active = true;
    fetch(`/api/orders?${buildQueryString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((next) => {
        if (active && next) applyOrdersResponse(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [buildQueryString, applyOrdersResponse]);

  const { status: realtimeStatus } = useRealtimeEvents({
    enabled: autoRefresh,
    eventTypes: [
      "order.created",
      "order.updated",
      "order.accepted",
      "order.preparing",
      "order.ready",
      "order.completed",
      "payment.updated",
    ],
    onEvent: (evt) => {
      if (evt?.eventType === "order.created" && evt.payload?.orderNumber) {
        setToastMessage(
          `New order ${evt.payload.orderNumber} from Table ${evt.payload.tableNumber}!`
        );
      }
      fetchOrders({ silent: true });
    },
  });

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      fetch(`/api/orders?${buildQueryString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((next) => {
          if (next) applyOrdersResponse(next);
        })
        .catch(() => {});
    }, 20000);
    return () => clearInterval(timer);
  }, [autoRefresh, buildQueryString, applyOrdersResponse]);

  async function handleAdvanceStatus(order, nextStatus) {
    setError("");
    setBusyOrderId(order.id);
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
      await fetchOrders({ silent: true });
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleConfirmCancel(event) {
    event.preventDefault();
    if (!cancelTarget) return;
    setError("");
    setBusyOrderId(cancelTarget.id);

    try {
      const res = await fetch(`/api/orders/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to cancel order");
        return;
      }
      setCancelTarget(null);
      setCancelReason("");
      await fetchOrders({ silent: true });
    } finally {
      setBusyOrderId(null);
    }
  }

  const c = data.countsByStatus || {};
  const activeTotal =
    (c.NEW || 0) +
    (c.ACCEPTED || 0) +
    (c.PREPARING || 0) +
    (c.READY || 0) +
    (c.SERVED || 0);

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <Bell className="h-4 w-4 text-amber-700" />
            <span>{toastMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMessage("")}
            className="text-amber-800 hover:text-amber-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ACTIVE", label: `Active (${activeTotal})` },
            { id: "ALL", label: "All" },
            { id: "NEW", label: `New (${c.NEW || 0})` },
            { id: "ACCEPTED", label: `Accepted (${c.ACCEPTED || 0})` },
            { id: "PREPARING", label: `Preparing (${c.PREPARING || 0})` },
            { id: "READY", label: `Ready (${c.READY || 0})` },
            { id: "SERVED", label: `Served (${c.SERVED || 0})` },
            { id: "COMPLETED", label: `Completed (${c.COMPLETED || 0})` },
            { id: "CANCELLED", label: `Cancelled (${c.CANCELLED || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? "bg-[#1b1612] text-amber-200 border-[#1b1612]"
                  : "bg-white text-stone-700 border-stone-200 hover:border-amber-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              realtimeStatus === "connected"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-stone-200 bg-stone-100 text-stone-600"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                realtimeStatus === "connected"
                  ? "bg-emerald-500 animate-pulse"
                  : "bg-stone-400"
              }`}
            />
            {realtimeStatus === "connected" ? "Live" : "Paused"}
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span>Real-Time</span>
          </label>
          <button
            type="button"
            onClick={() => fetchOrders()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Search & Date Filters */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, table, customer..."
            className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
          />
        </div>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Payment Statuses</option>
          <option value="PENDING">Payment Pending</option>
          <option value="PAID">Paid</option>
          <option value="REFUNDED">Refunded</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="From date"
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="To date"
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
      </div>

      {/* Orders List */}
      {data.orders.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          No orders match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.orders.map((order) => {
            const nextAction = NEXT_STATUS_ACTION[order.orderStatus];
            const canCancel =
              order.orderStatus !== "COMPLETED" &&
              order.orderStatus !== "CANCELLED";

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-base text-stone-900">
                          {order.orderNumber}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                          Table {order.tableNumber}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5 flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        <span>
                          {new Date(order.createdAt).toLocaleString("en-IN")}
                        </span>
                        {order.customerName && (
                          <span>• {order.customerName}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          ORDER_STATUS_BADGES[order.orderStatus] || ""
                        }`}
                      >
                        {order.orderStatus}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          PAYMENT_STATUS_BADGES[order.paymentStatus] || ""
                        }`}
                      >
                        {order.paymentStatus}
                      </span>
                    </div>
                  </div>

                  {/* Items Breakdown */}
                  <div className="rounded-xl bg-stone-50 border border-stone-200/80 p-3 space-y-1.5 text-xs">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2"
                      >
                        <div className="text-stone-800">
                          <span className="font-semibold">
                            {item.quantity} × {item.productName}
                          </span>
                          {item.variantName && (
                            <span className="text-stone-500">
                              {" "}
                              ({item.variantName})
                            </span>
                          )}
                          {item.addOns?.length > 0 && (
                            <span className="text-stone-500">
                              {" "}
                              +{" "}
                              {item.addOns
                                .map((a) => `${a.name} ×${a.quantity}`)
                                .join(", ")}
                            </span>
                          )}
                          {item.specialInstructions && (
                            <p className="italic text-amber-800">
                              Note: {item.specialInstructions}
                            </p>
                          )}
                        </div>
                        <span className="font-semibold text-stone-900 shrink-0">
                          {formatCurrency(item.lineTotal, data.currencySymbol)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.specialInstructions && (
                    <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900">
                      <strong>Kitchen Note:</strong> {order.specialInstructions}
                    </p>
                  )}

                  {order.cancellationReason && (
                    <p className="text-xs rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-800">
                      <strong>Cancelled:</strong> {order.cancellationReason}
                    </p>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-stone-500">Order Total</p>
                    <p className="text-base font-bold text-stone-900">
                      {formatCurrency(order.totalAmount, data.currencySymbol)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Details</span>
                    </Link>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => {
                          setCancelTarget(order);
                          setCancelReason("");
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {nextAction && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() =>
                          handleAdvanceStatus(order, nextAction.status)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1612] px-3.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{nextAction.label}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel Order Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Cancel Order {cancelTarget.orderNumber}?
            </h3>
            <p className="text-sm text-stone-600">
              Table {cancelTarget.tableNumber} • Please provide a cancellation
              reason for audit logs.
            </p>
            <textarea
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Customer changed mind before preparation..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={busyOrderId === cancelTarget.id}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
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
