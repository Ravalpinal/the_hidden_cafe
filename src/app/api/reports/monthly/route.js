import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getMonthlyReport } from "@/services/report.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const months = Number(searchParams.get("months") || 6);
    const report = await getMonthlyReport(user.cafeId, months);
    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    console.error("Monthly report error:", error);
    return NextResponse.json(
      { error: "Failed to generate monthly report" },
      { status: 500 }
    );
  }
}
