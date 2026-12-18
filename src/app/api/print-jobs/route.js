import { connection, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { requirePrintApiAccess } from "@/lib/printer-auth";
import { USER_ROLES } from "@/lib/constants";
import { createPrintJobSchema } from "@/lib/validations";
import {
  createReprintJob,
  listPrintJobs,
  PrintJobValidationError,
} from "@/services/print.service";

const STAFF_ROLES = [
  USER_ROLES.OWNER,
  USER_ROLES.MANAGER,
  USER_ROLES.STAFF,
  USER_ROLES.KITCHEN,
];

export async function GET(request) {
  await connection();

  const { cafeId, errorResponse } = await requirePrintApiAccess(
    request,
    STAFF_ROLES
  );
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get("status") || "").trim();
    const orderId = (searchParams.get("orderId") || "").trim();
    const claimableOnly = searchParams.get("claimable") === "true";
    const limit = Number(searchParams.get("limit") || 50);

    const data = await listPrintJobs({
      cafeId,
      status,
      orderId,
      claimableOnly,
      limit,
    });
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("Print jobs list error:", error);
    return NextResponse.json(
      { error: "Failed to load print jobs" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const { user, errorResponse } = await requireApiAuth(STAFF_ROLES);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => null);
    const parsed = createPrintJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid print job request",
        },
        { status: 400 }
      );
    }

    const job = await createReprintJob({
      cafeId: user.cafeId,
      orderId: parsed.data.orderId,
      actor: user,
      request,
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    if (error instanceof PrintJobValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Print job create error:", error);
    return NextResponse.json(
      { error: "Failed to queue reprint job" },
      { status: 500 }
    );
  }
}
