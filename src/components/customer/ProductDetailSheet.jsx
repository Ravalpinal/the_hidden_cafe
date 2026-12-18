"use client";

import { useEffect, useState } from "react";
import { X, Minus, Plus, Coffee, Sparkles } from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { computeItemTotals } from "@/lib/pricing";
import FoodTypeBadge from "./FoodTypeBadge";

export default function ProductDetailSheet({
  product,
  currencySymbol = "₹",
  onClose,
  onAddToCart,
}) {
  const [liveProduct, setLiveProduct] = useState(product);
  const [selectedVariantId, setSelectedVariantId] = useState(() => {
    const def = product.variants?.find((v) => v.isDefault) || product.variants?.[0];
    return def?.id || null;
  });
  const [addOnQuantities, setAddOnQuantities] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/menu/products/${product.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.product) return;
        setLiveProduct(data.product);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [product.id]);

  const variants = liveProduct.variants || [];
  const addOns = liveProduct.addOns || [];

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ||
    variants.find((v) => v.isDefault) ||
    variants[0] ||
    null;

  const unitPrice = activeVariant ? activeVariant.price : liveProduct.basePrice;

  const selectedAddOns = addOns
    .filter((a) => (addOnQuantities[a.addOnId] || 0) > 0)
    .map((a) => ({
      addOnId: a.addOnId,
      name: a.name,
      price: a.price,
      quantity: addOnQuantities[a.addOnId],
    }));

  const totals = computeItemTotals({
    unitPrice,
    addOns: selectedAddOns,
    quantity,
  });

  function updateAddOnQty(addOn, delta) {
    setAddOnQuantities((prev) => {
      const current = prev[addOn.addOnId] || 0;
      const maxQty = addOn.maxQuantity || 2;
      const next = Math.max(0, Math.min(maxQty, current + delta));
      return { ...prev, [addOn.addOnId]: next };
    });
  }

  function handleConfirmAdd() {
    if (!liveProduct.isAvailable) return;
    onAddToCart({
      productId: liveProduct.id,
      productName: liveProduct.name,
      foodType: liveProduct.foodType,
      imageUrl: liveProduct.imageUrl,
      variantId: activeVariant?.id || null,
      variantName: activeVariant?.name || null,
      unitPrice,
      addOns: selectedAddOns,
      quantity,
      specialInstructions,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top Visual Header */}
        <div className="relative shrink-0">
          {liveProduct.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={liveProduct.imageUrl}
              alt={liveProduct.name}
              className="w-full h-52 object-cover"
            />
          ) : (
            <div className="w-full h-36 bg-gradient-to-br from-[#1b1612] via-[#2c221a] to-[#3f2e21] flex items-center justify-center text-amber-300/70">
              <Coffee className="h-12 w-12" />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="absolute right-4 top-4 h-9 w-9 rounded-full bg-white/95 text-stone-800 shadow flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <div>
            <div className="flex items-center justify-between gap-2">
              <FoodTypeBadge type={liveProduct.foodType} showLabel />
              {!liveProduct.isAvailable && (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  Currently Sold Out
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-stone-900">
              {liveProduct.name}
            </h2>
            <p className="mt-1 text-base font-semibold text-amber-800">
              {liveProduct.priceLabel
                ? `${liveProduct.priceLabel} (${formatCurrency(
                    liveProduct.basePrice,
                    currencySymbol
                  )})`
                : formatCurrency(unitPrice, currencySymbol)}
            </p>
            {liveProduct.description && (
              <p className="mt-2 text-sm text-stone-600 leading-relaxed">
                {liveProduct.description}
              </p>
            )}
          </div>

          {/* Variations / Sizes */}
          {variants.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-stone-100">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900">
                  Choose Size / Variation
                </h3>
                <span className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">
                  Required
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {variants.map((variant) => {
                  const selected = activeVariant?.id === variant.id;
                  return (
                    <label
                      key={variant.id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                        selected
                          ? "border-amber-600 bg-amber-50/70 font-semibold text-stone-900"
                          : "border-stone-200 hover:bg-stone-50 text-stone-700"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="variant"
                          checked={selected}
                          onChange={() => setSelectedVariantId(variant.id)}
                          className="accent-amber-700"
                        />
                        <span>{variant.name}</span>
                      </span>
                      <span>
                        {formatCurrency(variant.price, currencySymbol)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Extra Toppings & Add-ons */}
          {addOns.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-stone-100">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-700" />
                  <span>Add-Ons &amp; Extra Toppings</span>
                </h3>
                <span className="text-[11px] text-stone-500">Optional</span>
              </div>

              <div className="space-y-2">
                {addOns.map((addOn) => {
                  const qty = addOnQuantities[addOn.addOnId] || 0;
                  return (
                    <div
                      key={addOn.addOnId}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                        qty > 0
                          ? "border-amber-500 bg-amber-50/40"
                          : "border-stone-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FoodTypeBadge type={addOn.foodType} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-stone-900 truncate">
                            {addOn.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            +{formatCurrency(addOn.price, currencySymbol)}
                            {addOn.maxQuantity > 1
                              ? ` (max ${addOn.maxQuantity})`
                              : ""}
                          </p>
                        </div>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => updateAddOnQty(addOn, 1)}
                          className="rounded-lg border border-amber-600/40 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          + Add
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-amber-600 bg-white px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateAddOnQty(addOn, -1)}
                            className="text-amber-900 hover:text-amber-700 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-bold text-stone-900 min-w-[14px] text-center">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={qty >= (addOn.maxQuantity || 2)}
                            onClick={() => updateAddOnQty(addOn, 1)}
                            className="text-amber-900 hover:text-amber-700 disabled:opacity-30 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Special Cooking Instructions */}
          <div className="space-y-1.5 pt-2 border-t border-stone-100">
            <label
              htmlFor="cooking-notes"
              className="block text-sm font-semibold text-stone-900"
            >
              Special Cooking Instructions (Optional)
            </label>
            <textarea
              id="cooking-notes"
              rows={2}
              maxLength={200}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g., Less sugar, extra hot, no onions..."
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 sm:p-5 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-4 shrink-0">
          <div className="inline-flex items-center gap-3 rounded-xl border border-stone-300 bg-white px-3 py-2">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="text-stone-700 hover:text-stone-950 cursor-pointer"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="font-bold text-sm text-stone-900 min-w-[20px] text-center">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              aria-label="Increase quantity"
              className="text-stone-700 hover:text-stone-950 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!liveProduct.isAvailable}
            onClick={handleConfirmAdd}
            className="flex-1 rounded-xl bg-[#1b1612] px-5 py-3 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-500 transition-colors cursor-pointer"
          >
            {liveProduct.isAvailable
              ? `Add Item • ${formatCurrency(totals.lineTotal, currencySymbol)}`
              : "Currently Sold Out"}
          </button>
        </div>
      </div>
    </div>
  );
}
