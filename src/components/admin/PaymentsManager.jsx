"use client";

import { useState } from "react";
import {
  IndianRupee,
  Clock,
  CheckCircle2,
  Banknote,
  Smartphone,
  CreditCard,
  RotateCcw,
  Search,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  History,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

const PAYMENT_BADGE_STYLES = {
  PENDING: "bg-amber-100 text-amber-900 border-amber-300",
  PAID: "bg-emerald-100 text-emerald-900 border-emerald-300",
  FAILED: "bg-red-100 text-red-900 border-red-300",
  REFUNDED: "bg-purple-100 text-purple-900 border-purple-300",
};

function createKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function PaymentsManager({
  initialData,
  canCollect = false,
  canRefund = false,
}) {
  const [data, setData] = useState(initialData);
  const [activeTab, setActiveTab] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("ALL");

  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Collect / Refund Modal
  const [modalMode, setModalMode] = useState(null); // "COLLECT" | "REFUND"
  const [targetOrder, setTargetOrder] = useState(null);
  const [method, setMethod] = useState("CASH");
  const [amount, setAmount] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function refreshOverview() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/payments");
      if (res.ok) {
        const next = await res.json();
        setData(next);
      }
    } finally {
      setRefreshing(false);
    }
  }

  useRealtimeEvents({
    enabled: true,
    eventTypes: ["order.created", "order.updated", "payment.updated"],
    onEvent: () => {
      fetch("/api/payments")
        .then((res) => (res.ok ? res.json() : null))
        .then((next) => {
          if (next) setData(next);
        })
        .catch(() => {});
    },
  });

  function openCollectModal(order) {
    setError("");
    setSuccess("");
    setModalMode("COLLECT");
    setTargetOrder(order);
    setMethod("CASH");
    setAmount(String(order.remainingAmount));
    setReferenceNumber("");
    setNotes("");
    setIdempotencyKey(createKey());
  }

  function openRefundModal(order) {
    setError("");
    setSuccess("");
    setModalMode("REFUND");
    setTargetOrder(order);
    setMethod(order.paymentMethod || "CASH");
    setAmount(String(order.paidAmount));
    setReferenceNumber("");
    setNotes("");
    setIdempotencyKey(createKey());
  }

  async function handleSubmitPayment(event) {
    event.preventDefault();
    if (!targetOrder || submitting) return;
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/orders/${targetOrder.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: modalMode,
          method,
          amount: Number(amount),
          idempotencyKey,
          referenceNumber: referenceNumber.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const resData = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(resData.error || "Failed to record payment");
        setIdempotencyKey(createKey());
        return;
      }

      await refreshOverview();
      setSuccess(
        modalMode === "REFUND"
          ? `Recorded refund of ${formatCurrency(
              amount,
              data.currencySymbol
            )} for ${targetOrder.orderNumber}.`
          : `Collected ${formatCurrency(
              amount,
              data.currencySymbol
            )} (${method}) for ${targetOrder.orderNumber}.`
      );
      setModalMode(null);
      setTargetOrder(null);
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredOrders = data.orders.filter((order) => {
    if (activeTab === "PENDING" && order.paymentStatus !== "PENDING") {
      return false;
    }
    if (activeTab === "PAID" && order.paymentStatus !== "PAID") {
      return false;
    }
    if (methodFilter !== "ALL" && order.paymentMethod !== methodFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.tableNumber.toLowerCase().includes(q) ||
        (order.customerName || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredPayments = data.payments.filter((p) => {
    if (methodFilter !== "ALL" && p.method !== methodFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        p.orderNumber.toLowerCase().includes(q) ||
        p.tableNumber.toLowerCase().includes(q) ||
        (p.referenceNumber || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {(error || success) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            error
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {error ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{error || success}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-900">
            <span>Pending Counter Bills</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-950">
            {formatCurrency(
              data.summary.totalPendingAmount,
              data.currencySymbol
            )}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {data.summary.pendingOrdersCount} order(s) awaiting payment
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-900">
            <span>Collected Today</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-950">
            {formatCurrency(data.summary.collectedToday, data.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-emerald-800">
            Net of today&apos;s refunds
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-stone-500">
            <span>Total Collected</span>
            <CheckCircle2 className="h-4 w-4 text-stone-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {formatCurrency(data.summary.totalCollectedAll, data.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Partial payments: {data.allowPartialPayments ? "Enabled" : "Full only"}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            By Method
          </p>
          <div className="text-xs space-y-1 pt-1">
            <div className="flex justify-between">
              <span className="text-stone-600">Cash</span>
              <span className="font-semibold text-stone-900">
                {formatCurrency(
                  data.summary.methodTotals.CASH,
                  data.currencySymbol
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">UPI</span>
              <span className="font-semibold text-stone-900">
                {formatCurrency(
                  data.summary.methodTotals.UPI,
                  data.currencySymbol
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">Card</span>
              <span className="font-semibold text-stone-900">
                {formatCurrency(
                  data.summary.methodTotals.CARD,
                  data.currencySymbol
                )}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-stone-200 bg-white p-1 gap-1">
          {[
            { id: "PENDING", label: "Pending Bills" },
            { id: "PAID", label: "Paid Orders" },
            { id: "ALL", label: "All Orders" },
            { id: "HISTORY", label: "Payment Audit Log", icon: History },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#1b1612] text-amber-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {tab.icon && <tab.icon className="h-3.5 w-3.5" />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, table..."
              className="rounded-xl border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All Methods</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
          </select>
          <button
            type="button"
            onClick={refreshOverview}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ORDERS VIEW */}
      {activeTab !== "HISTORY" ? (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                <tr>
                  <th className="px-5 py-3">Order &amp; Table</th>
                  <th className="px-5 py-3">Order Status</th>
                  <th className="px-5 py-3">Payment Status</th>
                  <th className="px-5 py-3">Total / Paid</th>
                  <th className="px-5 py-3">Remaining</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-10 text-center text-stone-500"
                    >
                      No orders found in this view.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold font-mono text-stone-900">
                          {order.orderNumber}
                        </p>
                        <p className="text-xs text-stone-500">
                          Table {order.tableNumber}
                          {order.customerName ? ` • ${order.customerName}` : ""}
                          {" • "}
                          {order.itemCount} item(s)
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-800">
                          {order.orderStatus}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            PAYMENT_BADGE_STYLES[order.paymentStatus] || ""
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                        {order.paymentMethod && (
                          <span className="ml-2 text-xs text-stone-500">
                            ({order.paymentMethod})
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-stone-900">
                          {formatCurrency(order.totalAmount, data.currencySymbol)}
                        </p>
                        {order.paidAmount > 0 && (
                          <p className="text-xs text-emerald-700">
                            Paid:{" "}
                            {formatCurrency(order.paidAmount, data.currencySymbol)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-bold text-amber-900">
                        {formatCurrency(
                          order.remainingAmount,
                          data.currencySymbol
                        )}
                      </td>
                      <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                        {order.remainingAmount > 0 && canCollect && (
                          <button
                            type="button"
                            onClick={() => openCollectModal(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1612] px-3.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            <span>Mark Paid</span>
                          </button>
                        )}
                        {order.paidAmount > 0 && canRefund && (
                          <button
                            type="button"
                            onClick={() => openRefundModal(order)}
                            className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-100 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Refund</span>
                          </button>
                        )}
                        {!canCollect && order.remainingAmount > 0 && (
                          <span className="text-xs text-stone-400">
                            View only
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* PAYMENT AUDIT HISTORY */
        <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Order / Table</th>
                  <th className="px-5 py-3">Method &amp; Ref</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Recorded By</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-10 text-center text-stone-500"
                    >
                      No payment transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-5 py-3.5 text-xs text-stone-600">
                        {new Date(payment.paidAt).toLocaleString("en-IN")}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-semibold text-stone-900">
                          {payment.orderNumber}
                        </p>
                        <p className="text-xs text-stone-500">
                          Table {payment.tableNumber}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-medium text-stone-900">
                          {payment.method}
                        </span>
                        {payment.referenceNumber && (
                          <p className="text-xs text-stone-500">
                            Ref: {payment.referenceNumber}
                          </p>
                        )}
                        {payment.notes && (
                          <p className="text-xs text-stone-500">
                            {payment.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            PAYMENT_BADGE_STYLES[payment.status] || ""
                          }`}
                        >
                          {payment.isRefund ? "REFUND" : payment.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-stone-700">
                        {payment.recordedByName}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-bold ${
                          payment.isRefund ? "text-purple-700" : "text-emerald-700"
                        }`}
                      >
                        {payment.isRefund ? "-" : "+"}
                        {formatCurrency(payment.amount, data.currencySymbol)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COLLECT PAYMENT / REFUND MODAL */}
      {modalMode && targetOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPayment}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  {modalMode === "REFUND"
                    ? "Record Payment Refund"
                    : "Collect Counter Payment"}
                </h3>
                <p className="text-xs text-stone-500">
                  {targetOrder.orderNumber} • Table {targetOrder.tableNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-2">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: "CASH", label: "Cash", icon: Banknote },
                  { id: "UPI", label: "UPI", icon: Smartphone },
                  { id: "CARD", label: "Card", icon: CreditCard },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = method === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMethod(opt.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "border-amber-600 bg-amber-50 text-amber-950"
                          : "border-stone-200 text-stone-600 hover:bg-stone-50"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Amount ({data.currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={
                  modalMode === "REFUND"
                    ? targetOrder.paidAmount
                    : targetOrder.remainingAmount
                }
                readOnly={modalMode === "COLLECT" && !data.allowPartialPayments}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-semibold read-only:bg-stone-100"
              />
              {modalMode === "COLLECT" && !data.allowPartialPayments && (
                <p className="mt-1 text-[11px] text-stone-500">
                  Full settlement required (partial payments can be enabled in
                  Cafe Settings).
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Reference Number (Optional)
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g., UPI Ref / Card last 4 digits"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                {modalMode === "REFUND"
                  ? "Refund Reason / Audit Note"
                  : "Notes (Optional)"}
              </label>
              <input
                type="text"
                required={modalMode === "REFUND"}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  modalMode === "REFUND"
                    ? "Reason for refund or correction..."
                    : "Optional note"
                }
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold cursor-pointer ${
                  modalMode === "REFUND"
                    ? "bg-purple-700 text-white hover:bg-purple-800"
                    : "bg-[#1b1612] text-amber-200 hover:bg-stone-800"
                }`}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {modalMode === "REFUND" ? "Confirm Refund" : "Confirm Paid"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
