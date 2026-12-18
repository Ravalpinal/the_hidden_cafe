/**
 * Formats an 80mm kitchen ticket (42-48 columns, strictly excluding financials)
 * from a PrintJob payload or Order detail object for UI preview.
 */
export function formatKitchenTicketLines(payload = {}, options = {}) {
  const cafeName = options.cafeName || "THE HIDDEN CAFE & RESTRO";
  const isReprint = Boolean(options.isReprint);
  const width = 42;
  const divider = "-".repeat(width);
  const doubleDivider = "=".repeat(width);

  const createdDate = payload.createdAt ? new Date(payload.createdAt) : new Date();
  const formattedTime = Number.isNaN(createdDate.getTime())
    ? ""
    : createdDate.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

  const lines = [
    cafeName.toUpperCase().slice(0, width),
    isReprint ? "*** KITCHEN TICKET (REPRINT) ***" : "*** KITCHEN ORDER TICKET ***",
    doubleDivider,
    `TABLE : ${payload.tableNumber || "-"}`,
    `ORDER : ${payload.orderNumber || "-"}`,
    `TIME  : ${formattedTime}`,
  ];

  if (payload.customerName) {
    lines.push(`GUEST : ${String(payload.customerName).slice(0, width - 8)}`);
  }

  lines.push(divider);
  lines.push("QTY  ITEM");
  lines.push(divider);

  const items = Array.isArray(payload.items) ? payload.items : [];
  for (const item of items) {
    const qtyText = `${item.quantity}x`.padEnd(5, " ");
    const variantSuffix = item.variant ? ` (${item.variant})` : "";
    lines.push(`${qtyText}${item.name}${variantSuffix}`);

    if (Array.isArray(item.addOns) && item.addOns.length > 0) {
      for (const addOn of item.addOns) {
        lines.push(`     + ${addOn.name} x${addOn.quantity}`);
      }
    }

    if (item.specialInstructions) {
      lines.push(`     [NOTE] ${item.specialInstructions}`);
    }
  }

  if (payload.specialInstructions) {
    lines.push(divider);
    lines.push(`KITCHEN NOTE: ${payload.specialInstructions}`);
  }

  lines.push(doubleDivider);
  lines.push("NO PRICES ON KITCHEN TICKET");

  return lines;
}
