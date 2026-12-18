import { connection, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCustomerProductById } from "@/services/customer-menu.service";

export async function GET(request, context) {
  await connection();

  const ip = getClientIp(request);
  const rate = checkRateLimit(`product-detail:${ip}`, 100, 60_000);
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
    const { id } = await context.params;
    const product = await getCustomerProductById(id);

    if (!product) {
      return NextResponse.json(
        { error: "Menu item not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ product }, { status: 200 });
  } catch (error) {
    console.error("Customer product detail error:", error);
    return NextResponse.json(
      { error: "Unable to load product details" },
      { status: 500 }
    );
  }
}
