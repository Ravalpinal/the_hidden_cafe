import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import {
  PrintJobValidationError,
  retryPrintJob,
} from "@/services/print.service";

export async function POST(request, { params }) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
    USER_ROLES.KITCHEN,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const job = await retryPrintJob({
      cafeId: user.cafeId,
      printJobId: id,
      actor: user,
      request,
    });

    return NextResponse.json({ job }, { status: 200 });
  } catch (error) {
    if (error instanceof PrintJobValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Print job retry error:", error);
    return NextResponse.json(
      { error: "Failed to retry print job" },
      { status: 500 }
    );
  }
}
