import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { listKitchenOrders } from "@/services/order.service";

export async function GET() {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
    USER_ROLES.KITCHEN,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const data = await listKitchenOrders(user.cafeId);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("Kitchen orders load error:", error);
    return NextResponse.json(
      { error: "Failed to load kitchen orders" },
      { status: 500 }
    );
  }
}
