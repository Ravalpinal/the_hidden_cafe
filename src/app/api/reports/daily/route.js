import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getDailyReport } from "@/services/report.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const date = (searchParams.get("date") || "").trim() || null;
    const report = await getDailyReport(user.cafeId, date);
    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    console.error("Daily report error:", error);
    return NextResponse.json(
      { error: "Failed to generate daily report" },
      { status: 500 }
    );
  }
}
