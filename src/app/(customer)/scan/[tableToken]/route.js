import { NextResponse } from "next/server";
import { getCustomerMenuByToken } from "@/services/customer-menu.service";
import {
  createQrScanToken,
  getQrSessionCookieOptions,
  QR_SESSION_COOKIE_NAME,
} from "@/lib/qr-session";

/**
 * QR scan entry point: validates the table QR token, mints an expiring
 * 5-minute httpOnly session cookie, and redirects to the clean /menu URL
 * so the table token cannot be copied/shared from the browser address bar.
 */
export async function GET(request, { params }) {
  const { tableToken } = await params;
  const result = await getCustomerMenuByToken(tableToken);

  if (result.status === "INVALID") {
    return NextResponse.redirect(
      new URL("/menu?reason=invalid", request.url)
    );
  }

  if (result.status === "INACTIVE") {
    const inactiveUrl = new URL("/menu", request.url);
    inactiveUrl.searchParams.set("reason", "inactive");
    inactiveUrl.searchParams.set("table", result.tableNumber || "");
    return NextResponse.redirect(inactiveUrl);
  }

  const scanToken = await createQrScanToken({
    tableToken: result.table.qrToken,
    tableId: result.table.id,
    tableNumber: result.table.tableNumber,
    cafeId: result.cafe.id,
  });

  const response = NextResponse.redirect(new URL("/menu", request.url));
  response.cookies.set(
    QR_SESSION_COOKIE_NAME,
    scanToken,
    getQrSessionCookieOptions(request)
  );
  return response;
}
