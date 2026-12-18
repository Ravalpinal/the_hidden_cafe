import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { PAYMENT_STATUSES, USER_ROLES } from "@/lib/constants";
import { getPaymentsOverview } from "@/services/payment.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const search = request.nextUrl.searchParams.get("search") || "";

  try {
    const data = await getPaymentsOverview(user.cafeId, {
      status: PAYMENT_STATUSES.PENDING,
      search,
    });
    return NextResponse.json(
      {
        currencySymbol: data.currencySymbol,
        allowPartialPayments: data.allowPartialPayments,
        summary: data.summary,
        pendingOrders: data.orders,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Get pending payments error:", error);
    return NextResponse.json(
      { error: "Failed to load pending payments" },
      { status: 500 }
    );
  }
}
