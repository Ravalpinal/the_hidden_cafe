import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getTopProductsReport } from "@/services/report.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const daysParam = (searchParams.get("days") || "30").trim();
    const limit = Number(searchParams.get("limit") || 10);
    const report = await getTopProductsReport(user.cafeId, {
      days: daysParam === "all" ? "all" : Number(daysParam),
      limit,
    });
    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    console.error("Top products report error:", error);
    return NextResponse.json(
      { error: "Failed to load popular products report" },
      { status: 500 }
    );
  }
}
