import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getPaymentsOverview } from "@/services/payment.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const status = request.nextUrl.searchParams.get("status") || null;
  const method = request.nextUrl.searchParams.get("method") || null;
  const search = request.nextUrl.searchParams.get("search") || "";

  try {
    const data = await getPaymentsOverview(user.cafeId, {
      status,
      method,
      search,
    });
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("Get payments error:", error);
    return NextResponse.json(
      { error: "Failed to load payments overview" },
      { status: 500 }
    );
  }
}
