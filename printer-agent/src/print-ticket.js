const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const CMD = {
  INIT: Buffer.from([ESC, 0x40]),
  ALIGN_LEFT: Buffer.from([ESC, 0x61, 0x00]),
  ALIGN_CENTER: Buffer.from([ESC, 0x61, 0x01]),
  BOLD_ON: Buffer.from([ESC, 0x45, 0x01]),
  BOLD_OFF: Buffer.from([ESC, 0x45, 0x00]),
  SIZE_NORMAL: Buffer.from([GS, 0x21, 0x00]),
  SIZE_DOUBLE: Buffer.from([GS, 0x21, 0x11]),
  SIZE_TALL: Buffer.from([GS, 0x21, 0x01]),
  CUT_PARTIAL: Buffer.from([GS, 0x56, 0x42, 0x00]),
};

function sanitizeAscii(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, " ")
    .trim();
}

function lineBuffer(text = "") {
  return Buffer.concat([Buffer.from(sanitizeAscii(text), "ascii"), Buffer.from([LF])]);
}

export function formatTicketText(job, cafeName = "THE HIDDEN CAFE & RESTRO") {
  const payload = job.payload || {};
  const width = 42;
  const sep = "-".repeat(width);
  const doubleSep = "=".repeat(width);

  const created = payload.createdAt ? new Date(payload.createdAt) : new Date();
  const timeText = Number.isNaN(created.getTime())
    ? ""
    : created.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

  const lines = [
    sanitizeAscii(cafeName).toUpperCase().slice(0, width),
    job.isReprint ? "*** KITCHEN TICKET (REPRINT) ***" : "*** KITCHEN ORDER TICKET ***",
    doubleSep,
    `TABLE : ${sanitizeAscii(payload.tableNumber || job.tableNumber || "-")}`,
    `ORDER : ${sanitizeAscii(payload.orderNumber || job.orderNumber || "-")}`,
    `TIME  : ${timeText}`,
  ];

  if (payload.customerName) {
    lines.push(`GUEST : ${sanitizeAscii(payload.customerName)}`);
  }

  lines.push(sep);
  lines.push("QTY  ITEM");
  lines.push(sep);

  const items = Array.isArray(payload.items) ? payload.items : [];
  for (const item of items) {
    const qty = `${item.quantity}x`.padEnd(5, " ");
    const variant = item.variant ? ` (${sanitizeAscii(item.variant)})` : "";
    lines.push(`${qty}${sanitizeAscii(item.name)}${variant}`);

    if (Array.isArray(item.addOns)) {
      for (const addon of item.addOns) {
        lines.push(`     + ${sanitizeAscii(addon.name)} x${addon.quantity}`);
      }
    }

    if (item.specialInstructions) {
      lines.push(`     [NOTE] ${sanitizeAscii(item.specialInstructions)}`);
    }
  }

  if (payload.specialInstructions) {
    lines.push(sep);
    lines.push(`KITCHEN NOTE: ${sanitizeAscii(payload.specialInstructions)}`);
  }

  lines.push(doubleSep);
  lines.push("");

  return lines.join("\n");
}

/**
 * Generates an 80mm ESC/POS binary command buffer for thermal printers.
 * Excludes all prices/totals intentionally.
 */
export function buildEscPosBuffer(job, cafeName = "THE HIDDEN CAFE & RESTRO") {
  const payload = job.payload || {};
  const width = 42;
  const sep = "-".repeat(width);
  const doubleSep = "=".repeat(width);
  const created = payload.createdAt ? new Date(payload.createdAt) : new Date();
  const timeText = Number.isNaN(created.getTime())
    ? ""
    : created.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

  const chunks = [
    CMD.INIT,
    CMD.ALIGN_CENTER,
    CMD.BOLD_ON,
    CMD.SIZE_TALL,
    lineBuffer(cafeName.toUpperCase().slice(0, 32)),
    CMD.SIZE_NORMAL,
    lineBuffer(
      job.isReprint
        ? "*** KITCHEN TICKET (REPRINT) ***"
        : "*** KITCHEN ORDER TICKET ***"
    ),
    CMD.BOLD_OFF,
    CMD.ALIGN_LEFT,
    lineBuffer(doubleSep),
    CMD.BOLD_ON,
    CMD.SIZE_DOUBLE,
    lineBuffer(`TABLE: ${payload.tableNumber || job.tableNumber || "-"}`),
    CMD.SIZE_NORMAL,
    lineBuffer(`ORDER: ${payload.orderNumber || job.orderNumber || "-"}`),
    CMD.BOLD_OFF,
    lineBuffer(`TIME : ${timeText}`),
  ];

  if (payload.customerName) {
    chunks.push(lineBuffer(`GUEST: ${payload.customerName}`));
  }

  chunks.push(lineBuffer(sep));
  chunks.push(CMD.BOLD_ON, lineBuffer("QTY  ITEM"), CMD.BOLD_OFF);
  chunks.push(lineBuffer(sep));

  const items = Array.isArray(payload.items) ? payload.items : [];
  for (const item of items) {
    const qty = `${item.quantity}x`.padEnd(5, " ");
    const variant = item.variant ? ` (${item.variant})` : "";
    chunks.push(CMD.BOLD_ON, lineBuffer(`${qty}${item.name}${variant}`), CMD.BOLD_OFF);

    if (Array.isArray(item.addOns)) {
      for (const addon of item.addOns) {
        chunks.push(lineBuffer(`     + ${addon.name} x${addon.quantity}`));
      }
    }

    if (item.specialInstructions) {
      chunks.push(lineBuffer(`     [NOTE] ${item.specialInstructions}`));
    }
  }

  if (payload.specialInstructions) {
    chunks.push(lineBuffer(sep));
    chunks.push(CMD.BOLD_ON, lineBuffer(`KITCHEN NOTE: ${payload.specialInstructions}`), CMD.BOLD_OFF);
  }

  chunks.push(lineBuffer(doubleSep));
  chunks.push(Buffer.from([LF, LF, LF]));
  chunks.push(CMD.CUT_PARTIAL);

  return Buffer.concat(chunks);
}
