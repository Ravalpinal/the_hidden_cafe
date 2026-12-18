import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { recordPaymentSchema } from "@/lib/validations";
import { PaymentError, processOrderPayment } from "@/services/payment.service";

export async function POST(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await processOrderPayment({
      cafeId: user.cafeId,
      orderId: id,
      actor: user,
      input: parsed.data,
      request,
    });

    return NextResponse.json(result, {
      status: result.deduplicated ? 200 : 201,
    });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Record order payment error:", error);
    return NextResponse.json(
      { error: "Failed to record payment" },
      { status: 500 }
    );
  }
}
