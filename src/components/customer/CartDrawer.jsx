"use client";

import Link from "next/link";
import {
  X,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  AlertTriangle,
  ShoppingBag,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";

export default function CartDrawer({
  open,
  onClose,
  cafe,
  table,
  cart,
  availableProductIds,
  checkoutHref = "/menu/checkout",
}) {
  if (!open) return null;

  const unavailableItems = cart.items.filter(
    (item) => !availableProductIds.has(item.productId)
  );
  const hasUnavailable = unavailableItems.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-800" />
            <div>
              <h3 className="font-bold text-stone-900">
                Your Cart — Table {table.tableNumber}
              </h3>
              <p className="text-xs text-stone-500">
                {cart.summary.itemCount} item(s) • Saved for this table
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {hasUnavailable && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Some items in your cart are currently unavailable. Please remove
                them before checking out.
              </span>
            </div>
          )}

          {cart.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500">
              Your cart is empty. Add items from the menu to get started.
            </div>
          ) : (
            cart.items.map((item) => {
              const isUnavailable = !availableProductIds.has(item.productId);
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                    isUnavailable
                      ? "border-red-200 bg-red-50/40"
                      : "border-stone-200"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm text-stone-900">
                        {item.productName}
                        {item.variantName ? ` (${item.variantName})` : ""}
                      </p>
                      {isUnavailable && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">
                          Sold Out
                        </span>
                      )}
                    </div>
                    {item.addOns?.length > 0 && (
                      <p className="text-xs text-stone-500 mt-0.5">
                        +{" "}
                        {item.addOns
                          .map((a) => `${a.name} ×${a.quantity}`)
                          .join(", ")}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="text-xs italic text-amber-800 mt-0.5">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                    <p className="text-xs font-bold text-stone-800 mt-1">
                      {formatCurrency(item.lineTotal, cafe.currencySymbol)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isUnavailable && (
                      <div className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-2 py-1">
                        <button
                          type="button"
                          onClick={() =>
                            cart.updateItemQuantity(item.key, item.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-xs font-bold min-w-[14px] text-center">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            cart.updateItemQuantity(item.key, item.quantity + 1)
                          }
                          aria-label="Increase quantity"
                          className="cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => cart.removeItem(item.key)}
                      aria-label="Remove item"
                      className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="p-5 border-t border-stone-200 bg-stone-50 space-y-3">
            <div className="text-xs space-y-1 text-stone-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>
                  {formatCurrency(cart.summary.subtotal, cafe.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>
                  {cafe.taxLabel} ({cafe.taxRatePercent}%)
                </span>
                <span>
                  {formatCurrency(cart.summary.taxAmount, cafe.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-stone-900 pt-1.5 border-t border-stone-200">
                <span>Estimated Total</span>
                <span>
                  {formatCurrency(cart.summary.totalAmount, cafe.currencySymbol)}
                </span>
              </div>
            </div>

            {hasUnavailable ? (
              <button
                type="button"
                disabled
                className="w-full rounded-xl bg-stone-300 py-3 text-sm font-semibold text-stone-600 cursor-not-allowed"
              >
                Remove Sold Out Items to Continue
              </button>
            ) : (
              <Link
                href={checkoutHref}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-5 py-3 text-sm font-semibold text-amber-200 hover:bg-stone-800 transition-colors"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
