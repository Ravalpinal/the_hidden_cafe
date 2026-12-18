"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Coffee,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Receipt,
  IndianRupee,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useTableCart } from "@/hooks/useTableCart";
import QrSessionBadge from "./QrSessionBadge";

function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CheckoutClient({
  cafe,
  table,
  categories,
  menuHref = "/menu",
  requireScanCookie = false,
  sessionExpiresAt = null,
}) {
  const cart = useTableCart(table.qrToken, {
    taxRatePercent: cafe.taxRatePercent,
    isTaxInclusive: cafe.isTaxInclusive,
  });

  const [customerName, setCustomerName] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey()
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placedOrder, setPlacedOrder] = useState(null);

  const availableProductIds = useMemo(() => {
    const ids = new Set();
    for (const cat of categories) {
      for (const product of cat.products) {
        if (product.isAvailable) {
          ids.add(product.id);
        }
      }
    }
    return ids;
  }, [categories]);

  const hasUnavailable = cart.items.some(
    (item) => !availableProductIds.has(item.productId)
  );

  async function handleConfirmOrder(event) {
    event.preventDefault();
    if (cart.items.length === 0 || hasUnavailable || submitting) return;

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableToken: table.qrToken,
          requireScanCookie,
          idempotencyKey,
          customerName: customerName.trim() || null,
          specialInstructions: specialInstructions.trim() || null,
          items: cart.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId || null,
            quantity: item.quantity,
            specialInstructions: item.specialInstructions || null,
            addOns: (item.addOns || []).map((addon) => ({
              addOnId: addon.addOnId,
              quantity: addon.quantity || 1,
            })),
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Unable to place your order. Please try again.");
        setIdempotencyKey(createIdempotencyKey());
        return;
      }

      setPlacedOrder(data.order);
      cart.clearCart();
    } catch {
      setError("Network error while placing order. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  // ORDER CONFIRMATION VIEW
  if (placedOrder) {
    return (
      <div className="min-h-screen bg-[#faf7f2] py-8 px-4">
        <div className="max-w-lg mx-auto space-y-6">
          <div className="rounded-3xl bg-white border border-emerald-200 shadow-lg overflow-hidden">
            <div className="bg-[#1b1612] text-[#f5ecd7] px-6 py-7 text-center space-y-2">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-bold text-amber-100">
                Your order has been placed.
              </h1>
              <p className="text-sm font-medium text-amber-300">
                Please pay at the counter.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-stone-50 border border-stone-200 p-4 text-sm">
                <div>
                  <p className="text-xs text-stone-500">Order Number</p>
                  <p className="font-bold font-mono text-stone-900">
                    {placedOrder.orderNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Table</p>
                  <p className="font-bold text-stone-900">
                    Table {placedOrder.tableNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Order Status</p>
                  <span className="inline-block mt-0.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
                    {placedOrder.orderStatus}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Payment Status</p>
                  <span className="inline-block mt-0.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    {placedOrder.paymentStatus}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-amber-700" />
                  <span>Ordered Items</span>
                </h2>
                <div className="divide-y divide-stone-100 border rounded-xl border-stone-200 px-3.5">
                  {placedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-start justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-stone-900">
                          {item.quantity} × {item.productName}
                          {item.variantName ? ` (${item.variantName})` : ""}
                        </p>
                        {item.addOns?.length > 0 && (
                          <p className="text-xs text-stone-500">
                            +{" "}
                            {item.addOns
                              .map((a) => `${a.name} ×${a.quantity}`)
                              .join(", ")}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-xs italic text-amber-800">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold text-stone-900 shrink-0">
                        {formatCurrency(item.lineTotal, cafe.currencySymbol)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-sm space-y-1.5">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(placedOrder.subtotal, cafe.currencySymbol)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>
                    {cafe.taxLabel} ({placedOrder.taxRate}%)
                  </span>
                  <span>
                    {formatCurrency(placedOrder.taxAmount, cafe.currencySymbol)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-base text-stone-900 pt-2 border-t border-stone-200">
                  <span>Total Payable at Counter</span>
                  <span>
                    {formatCurrency(placedOrder.totalAmount, cafe.currencySymbol)}
                  </span>
                </div>
              </div>

              <Link
                href={menuHref}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-5 py-3 text-sm font-semibold text-amber-200 hover:bg-stone-800 transition-colors"
              >
                <Coffee className="h-4 w-4" />
                <span>Order More Items</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // CHECKOUT VIEW
  return (
    <div className="min-h-screen bg-[#faf7f2] pb-16">
      <header className="sticky top-0 z-30 bg-[#1b1612] text-[#f5ecd7] shadow">
        <div className="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <Link
            href={menuHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Menu</span>
          </Link>
          <span className="font-bold text-sm text-amber-100">Checkout</span>
          <div className="flex items-center gap-2">
            <QrSessionBadge expiresAtMs={sessionExpiresAt} />
            <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-stone-950">
              Table {table.tableNumber}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {cart.items.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center space-y-4">
            <h1 className="text-lg font-bold text-stone-900">
              Your cart is empty
            </h1>
            <p className="text-sm text-stone-500">
              Add food or beverages from {cafe.name} menu before checking out.
            </p>
            <Link
              href={menuHref}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-5 py-2.5 text-sm font-semibold text-amber-200"
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <form onSubmit={handleConfirmOrder} className="space-y-6">
            {/* Order Summary */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-base font-bold text-stone-900">
                  Order Summary ({cart.summary.itemCount} items)
                </h1>
                <span className="text-xs font-semibold text-amber-800">
                  Table {table.tableNumber}
                </span>
              </div>

              {hasUnavailable && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  Remove sold-out items below before confirming your order.
                </div>
              )}

              <div className="divide-y divide-stone-100">
                {cart.items.map((item) => {
                  const unavailable = !availableProductIds.has(item.productId);
                  return (
                    <div
                      key={item.key}
                      className="py-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-sm text-stone-900">
                            {item.productName}
                            {item.variantName ? ` (${item.variantName})` : ""}
                          </p>
                          {unavailable && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              Sold Out
                            </span>
                          )}
                        </div>
                        {item.addOns?.length > 0 && (
                          <p className="text-xs text-stone-500">
                            +{" "}
                            {item.addOns
                              .map((a) => `${a.name} ×${a.quantity}`)
                              .join(", ")}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-xs italic text-amber-800">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                        <p className="text-xs font-bold text-stone-800 mt-1">
                          {formatCurrency(item.lineTotal, cafe.currencySymbol)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!unavailable && (
                          <div className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-2 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                cart.updateItemQuantity(
                                  item.key,
                                  item.quantity - 1
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                cart.updateItemQuantity(
                                  item.key,
                                  item.quantity + 1
                                )
                              }
                              className="cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => cart.removeItem(item.key)}
                          className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-stone-200 space-y-1.5 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(cart.summary.subtotal, cafe.currencySymbol)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>
                    {cafe.taxLabel} ({cafe.taxRatePercent}%)
                  </span>
                  <span>
                    {formatCurrency(cart.summary.taxAmount, cafe.currencySymbol)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-stone-900 pt-2 border-t border-stone-200">
                  <span>Final Total</span>
                  <span>
                    {formatCurrency(
                      cart.summary.totalAmount,
                      cafe.currencySymbol
                    )}
                  </span>
                </div>
              </div>
            </section>

            {/* Optional Customer Details */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-stone-900">
                Optional Details
              </h2>
              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Your Name (Optional)
                </label>
                <input
                  id="customer-name"
                  type="text"
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Aarav"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="order-notes"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Special Instructions for Kitchen (Optional)
                </label>
                <textarea
                  id="order-notes"
                  rows={2}
                  maxLength={300}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="e.g., Serve beverages first, extra tissues..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
            </section>

            {/* Pay at Counter Notice */}
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-amber-950">
              <IndianRupee className="h-5 w-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <p className="font-semibold">Pay at Counter</p>
                <p className="text-amber-900/80 mt-0.5">
                  No online payment required. Place your order now and settle
                  with Cash, UPI, or Card at the counter.
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || hasUnavailable}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1b1612] px-6 py-4 text-base font-bold text-amber-200 hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-500 shadow-lg transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
              <span>
                {submitting
                  ? "Placing Your Order..."
                  : `Confirm Order • ${formatCurrency(
                      cart.summary.totalAmount,
                      cafe.currencySymbol
                    )}`}
              </span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
