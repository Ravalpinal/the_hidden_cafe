import { connection, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCustomerMenuByToken } from "@/services/customer-menu.service";

export async function GET(request, context) {
  await connection();

  const ip = getClientIp(request);
  const rate = checkRateLimit(`menu:${ip}`, 80, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const { tableToken } = await context.params;
    const result = await getCustomerMenuByToken(tableToken);

    if (result.status === "INVALID") {
      return NextResponse.json(
        { error: "Invalid QR code. This table was not found." },
        { status: 404 }
      );
    }

    if (result.status === "INACTIVE") {
      return NextResponse.json(
        {
          error: `Table ${result.tableNumber} is currently deactivated. Please ask cafe staff for assistance.`,
        },
        { status: 410 }
      );
    }

    return NextResponse.json(
      {
        cafe: result.cafe,
        table: result.table,
        categories: result.categories,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Customer menu load error:", error);
    return NextResponse.json(
      { error: "Unable to load menu right now" },
      { status: 500 }
    );
  }
}
