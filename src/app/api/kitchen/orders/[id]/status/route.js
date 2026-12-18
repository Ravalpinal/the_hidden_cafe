import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { ORDER_STATUSES, USER_ROLES } from "@/lib/constants";
import { kitchenOrderStatusSchema } from "@/lib/validations";
import {
  OrderValidationError,
  serializeKitchenOrder,
  updateOrderStatus,
} from "@/services/order.service";
import prisma from "@/lib/prisma";

const KITCHEN_ALLOWED_STATUSES = [
  ORDER_STATUSES.NEW,
  ORDER_STATUSES.PREPARING,
  ORDER_STATUSES.READY,
];

export async function PATCH(request, context) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
    USER_ROLES.KITCHEN,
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

    const parsed = kitchenOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Kitchen can only set orders to NEW, PREPARING, or READY.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = await updateOrderStatus({
      cafeId: user.cafeId,
      orderId: id,
      actor: user,
      nextStatus: parsed.data.status,
      note: parsed.data.note || "Updated from Kitchen Display",
      allowedTargetStatuses: KITCHEN_ALLOWED_STATUSES,
      request,
    });

    const dbOrder = await prisma.order.findUnique({
      where: { id: updated.id },
      include: {
        table: { select: { tableNumber: true } },
        items: { include: { addOns: true } },
      },
    });

    return NextResponse.json(
      { order: serializeKitchenOrder(dbOrder) },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Kitchen status update error:", error);
    return NextResponse.json(
      { error: "Failed to update kitchen order status" },
      { status: 500 }
    );
  }
}
