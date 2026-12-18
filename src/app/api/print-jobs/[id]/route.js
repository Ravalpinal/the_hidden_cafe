import { connection, NextResponse } from "next/server";
import { requirePrintApiAccess } from "@/lib/printer-auth";
import { USER_ROLES } from "@/lib/constants";
import { updatePrintJobSchema } from "@/lib/validations";
import {
  getPrintJobById,
  PrintJobValidationError,
  updatePrintJobStatus,
} from "@/services/print.service";

const STAFF_ROLES = [
  USER_ROLES.OWNER,
  USER_ROLES.MANAGER,
  USER_ROLES.STAFF,
  USER_ROLES.KITCHEN,
];

export async function GET(request, { params }) {
  await connection();

  const { cafeId, errorResponse } = await requirePrintApiAccess(
    request,
    STAFF_ROLES
  );
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const job = await getPrintJobById({ cafeId, printJobId: id });
    return NextResponse.json({ job }, { status: 200 });
  } catch (error) {
    if (error instanceof PrintJobValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Print job detail error:", error);
    return NextResponse.json(
      { error: "Failed to fetch print job" },
      { status: 500 }
    );
  }
}

export async function PATCH(request, { params }) {
  const { user, cafeId, errorResponse } = await requirePrintApiAccess(
    request,
    STAFF_ROLES
  );
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = updatePrintJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Invalid print job update payload",
        },
        { status: 400 }
      );
    }

    const job = await updatePrintJobStatus({
      cafeId,
      printJobId: id,
      status: parsed.data.status,
      lastError: parsed.data.lastError ?? null,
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
    console.error("Print job update error:", error);
    return NextResponse.json(
      { error: "Failed to update print job" },
      { status: 500 }
    );
  }
}
