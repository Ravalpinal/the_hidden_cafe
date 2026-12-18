import crypto from "node:crypto";
import QRCode from "qrcode";

/**
 * Generates a cryptographically secure random QR token for a cafe table.
 * @param {string} [tableNumber]
 * @returns {string}
 */
export function generateSecureTableToken(tableNumber = "") {
  const prefix = String(tableNumber)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 8);
  const randomHex = crypto.randomBytes(12).toString("hex");
  return prefix ? `hc-${prefix}-${randomHex}` : `hc-${randomHex}`;
}

/**
 * Builds the full customer QR scan entry URL for a table token.
 * Scanning redirects through /scan/[qrToken] -> /menu with a 5-minute httpOnly cookie
 * so the table token is never exposed or shareable from the browser address bar.
 * @param {string} qrToken
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function buildTableMenuUrl(qrToken, baseUrl) {
  const origin = (
    baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${origin}/scan/${qrToken}`;
}

/**
 * Generates a PNG Data URL for the table's QR code.
 * @param {string} menuUrl
 * @returns {Promise<string>}
 */
export async function generateQrDataUrl(menuUrl) {
  return QRCode.toDataURL(menuUrl, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#1b1612",
      light: "#ffffff",
    },
  });
}

/**
 * Generates an inline SVG string for crisp vector QR printing.
 * @param {string} menuUrl
 * @returns {Promise<string>}
 */
export async function generateQrSvg(menuUrl) {
  return QRCode.toString(menuUrl, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#1b1612",
      light: "#ffffff",
    },
  });
}
