/**
 * Format a numeric or Decimal string amount into Indian Rupees (INR).
 * @param {number|string} amount
 * @param {string} symbol
 * @returns {string}
 */
export function formatCurrency(amount, symbol = "₹") {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return `${symbol}0.00`;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${symbol}${formatted}`;
}

/**
 * Create a URL-safe slug from a name.
 * @param {string} input
 * @returns {string}
 */
export function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}
