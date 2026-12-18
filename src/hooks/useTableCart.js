"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { computeCartSummary, computeItemTotals } from "@/lib/pricing";

const EMPTY_ITEMS = [];
const snapshotCache = new Map();

function buildCartItemKey({
  productId,
  variantId = null,
  addOns = [],
  specialInstructions = "",
}) {
  const addOnSignature = [...addOns]
    .sort((a, b) => a.addOnId.localeCompare(b.addOnId))
    .map((a) => `${a.addOnId}:${a.quantity || 1}`)
    .join(",");
  return `${productId}::${variantId || "base"}::${addOnSignature}::${(
    specialInstructions || ""
  ).trim()}`;
}

function readStoredItems(storageKey) {
  if (typeof window === "undefined") return EMPTY_ITEMS;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return EMPTY_ITEMS;

    const cached = snapshotCache.get(storageKey);
    if (cached && cached.raw === raw) {
      return cached.parsed;
    }

    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : EMPTY_ITEMS;
    snapshotCache.set(storageKey, { raw, parsed: list });
    return list;
  } catch {
    return EMPTY_ITEMS;
  }
}

function writeStoredItems(storageKey, items) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(items);
    snapshotCache.set(storageKey, { raw, parsed: items });
    window.localStorage.setItem(storageKey, raw);
    window.dispatchEvent(new CustomEvent(`hc-cart:${storageKey}`));
  } catch {
    // Ignore storage quota errors
  }
}

export function useTableCart(
  tableToken,
  { taxRatePercent = 5, isTaxInclusive = false } = {}
) {
  const storageKey = `hc_cart_${tableToken}`;

  const subscribe = useCallback(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const customEventName = `hc-cart:${storageKey}`;
      const handleStorage = (event) => {
        if (event.key === storageKey || event.key === null) {
          onStoreChange();
        }
      };
      window.addEventListener(customEventName, onStoreChange);
      window.addEventListener("storage", handleStorage);
      return () => {
        window.removeEventListener(customEventName, onStoreChange);
        window.removeEventListener("storage", handleStorage);
      };
    },
    [storageKey]
  );

  const items = useSyncExternalStore(
    subscribe,
    () => readStoredItems(storageKey),
    () => EMPTY_ITEMS
  );

  const addItem = useCallback(
    (entry) => {
      const prev = readStoredItems(storageKey);
      const key = buildCartItemKey(entry);
      const existingIndex = prev.findIndex((i) => i.key === key);

      let next;
      if (existingIndex >= 0) {
        next = prev.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const nextQty = item.quantity + (entry.quantity || 1);
          const totals = computeItemTotals({
            unitPrice: item.unitPrice,
            addOns: item.addOns,
            quantity: nextQty,
          });
          return {
            ...item,
            quantity: nextQty,
            lineTotal: totals.lineTotal,
          };
        });
      } else {
        const qty = Math.max(1, Number(entry.quantity || 1));
        const totals = computeItemTotals({
          unitPrice: entry.unitPrice,
          addOns: entry.addOns || [],
          quantity: qty,
        });

        next = [
          ...prev,
          {
            key,
            productId: entry.productId,
            productName: entry.productName,
            foodType: entry.foodType || "VEG",
            imageUrl: entry.imageUrl || "",
            variantId: entry.variantId || null,
            variantName: entry.variantName || null,
            unitPrice: totals.unitPrice,
            addOns: entry.addOns || [],
            addOnsPerUnit: totals.addOnsPerUnit,
            quantity: qty,
            lineTotal: totals.lineTotal,
            specialInstructions: (entry.specialInstructions || "").trim(),
          },
        ];
      }

      writeStoredItems(storageKey, next);
    },
    [storageKey]
  );

  const updateItemQuantity = useCallback(
    (key, nextQuantity) => {
      const prev = readStoredItems(storageKey);
      const next =
        nextQuantity <= 0
          ? prev.filter((item) => item.key !== key)
          : prev.map((item) => {
              if (item.key !== key) return item;
              const totals = computeItemTotals({
                unitPrice: item.unitPrice,
                addOns: item.addOns,
                quantity: nextQuantity,
              });
              return {
                ...item,
                quantity: nextQuantity,
                lineTotal: totals.lineTotal,
              };
            });
      writeStoredItems(storageKey, next);
    },
    [storageKey]
  );

  const removeItem = useCallback(
    (key) => {
      const prev = readStoredItems(storageKey);
      writeStoredItems(
        storageKey,
        prev.filter((item) => item.key !== key)
      );
    },
    [storageKey]
  );

  const clearCart = useCallback(() => {
    writeStoredItems(storageKey, EMPTY_ITEMS);
  }, [storageKey]);

  const summary = useMemo(
    () =>
      computeCartSummary({
        items,
        taxRatePercent,
        isTaxInclusive,
      }),
    [items, taxRatePercent, isTaxInclusive]
  );

  return {
    items,
    summary,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart,
  };
}
