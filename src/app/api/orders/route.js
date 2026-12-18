import { connection, NextResponse } from "next/server";
import { getServerSession, requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getActiveQrScanSession } from "@/lib/qr-session";
import { createOrderSchema } from "@/lib/validations";
import {
  createCustomerOrder,
  listAdminOrders,
  OrderValidationError,
} from "@/services/order.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const sp = request.nextUrl.searchParams;
  const result = await listAdminOrders(user.cafeId, {
    status: sp.get("status") || "ALL",
    paymentStatus: sp.get("paymentStatus") || "ALL",
    search: sp.get("search") || "",
    dateFrom: sp.get("dateFrom") || "",
    dateTo: sp.get("dateTo") || "",
  });

  return NextResponse.json(result, { status: 200 });
}

export async function POST(request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`order-create:${ip}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many order requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const [scanSession, staffSession] = await Promise.all([
      getActiveQrScanSession(),
      getServerSession(),
    ]);

    const hasValidScanCookie =
      Boolean(scanSession) && scanSession.tableToken === parsed.data.tableToken;
    const hasStaffSession = Boolean(staffSession);

    if (!hasValidScanCookie && !hasStaffSession) {
      return NextResponse.json(
        {
          error:
            "Your 5-minute QR ordering session has expired or is missing. Please scan the physical table QR sticker again.",
        },
        { status: 401 }
      );
    }

    const result = await createCustomerOrder(parsed.data);

    return NextResponse.json(
      {
        order: result.order,
        deduplicated: result.deduplicated,
        message: "Your order has been placed. Please pay at the counter.",
      },
      { status: result.deduplicated ? 200 : 201 }
    );
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Create customer order error:", error);
    return NextResponse.json(
      { error: "Unable to place order right now. Please try again." },
      { status: 500 }
    );
  }
}
