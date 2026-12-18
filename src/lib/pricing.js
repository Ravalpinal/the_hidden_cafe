export function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Computes unit & line totals for a single cart/order item.
 */
export function computeItemTotals({
  unitPrice,
  addOns = [],
  quantity = 1,
}) {
  const safeQty = Math.max(1, Number(quantity || 1));
  const cleanUnitPrice = roundMoney(unitPrice);
  const addOnsPerUnit = roundMoney(
    addOns.reduce(
      (sum, addon) =>
        sum + Number(addon.price || 0) * Math.max(1, Number(addon.quantity || 1)),
      0
    )
  );
  const lineTotal = roundMoney((cleanUnitPrice + addOnsPerUnit) * safeQty);

  return {
    unitPrice: cleanUnitPrice,
    addOnsPerUnit,
    lineTotal,
  };
}

/**
 * Computes subtotal, tax amount, and grand total for a cart or order.
 * Note: Frontend calls are for display only; backend recalculates from DB prices.
 */
export function computeCartSummary({
  items = [],
  taxRatePercent = 5,
  isTaxInclusive = false,
}) {
  const rawSubtotal = roundMoney(
    items.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0)
  );
  const rate = Math.max(0, Number(taxRatePercent || 0));

  if (rate === 0 || rawSubtotal === 0) {
    return {
      subtotal: rawSubtotal,
      taxAmount: 0,
      totalAmount: rawSubtotal,
      itemCount: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    };
  }

  if (isTaxInclusive) {
    const baseSubtotal = roundMoney(rawSubtotal / (1 + rate / 100));
    const taxAmount = roundMoney(rawSubtotal - baseSubtotal);
    return {
      subtotal: baseSubtotal,
      taxAmount,
      totalAmount: rawSubtotal,
      itemCount: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    };
  }

  const taxAmount = roundMoney((rawSubtotal * rate) / 100);
  const totalAmount = roundMoney(rawSubtotal + taxAmount);

  return {
    subtotal: rawSubtotal,
    taxAmount,
    totalAmount,
    itemCount: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
  };
}
