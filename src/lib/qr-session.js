import { cookies } from "next/headers";
import { getServerEnv } from "@/lib/env";
import { signSessionToken, verifySignedPayload } from "@/lib/session-token";

export const QR_SESSION_COOKIE_NAME = "hc_qr_session";
export const QR_SESSION_TTL_SECONDS = 5 * 60; // 5 minutes

export function getQrSessionCookieOptions(
  request = null,
  maxAge = QR_SESSION_TTL_SECONDS
) {
  const isHttps =
    Boolean(
      request &&
        (request.headers.get("x-forwarded-proto") === "https" ||
          request.url?.startsWith("https://"))
    ) || Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://"));

  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge,
  };
}

/**
 * Signs a short-lived (5 minute) QR ordering session cookie tied to a specific table.
 */
export async function createQrScanToken({
  tableToken,
  tableId,
  tableNumber,
  cafeId,
}) {
  const { AUTH_SECRET } = getServerEnv();
  return signSessionToken(
    {
      type: "qr_scan",
      tableToken,
      tableId,
      tableNumber,
      cafeId,
    },
    AUTH_SECRET,
    QR_SESSION_TTL_SECONDS
  );
}

/**
 * Verifies a QR scan session token string and returns its payload or null if expired/invalid.
 */
export async function verifyQrScanToken(token) {
  if (!token) return null;
  try {
    const { AUTH_SECRET } = getServerEnv();
    const payload = await verifySignedPayload(token, AUTH_SECRET);
    if (!payload || payload.type !== "qr_scan" || !payload.tableToken) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Reads and validates the current browser's QR scan session cookie on the server.
 */
export async function getActiveQrScanSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(QR_SESSION_COOKIE_NAME)?.value;
  return verifyQrScanToken(rawToken);
}
