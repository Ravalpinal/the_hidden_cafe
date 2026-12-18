import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { addOnSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { listAdminAddOns } from "@/services/menu.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const includeArchived =
    request.nextUrl.searchParams.get("includeArchived") === "true";

  const addOns = await listAdminAddOns(user.cafeId, { includeArchived });
  return NextResponse.json({ addOns }, { status: 200 });
}

export async function POST(request) {
  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = addOnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const created = await prisma.addOn.create({
      data: {
        cafeId: user.cafeId,
        name: data.name,
        type: data.type,
        price: data.price.toFixed(2),
        foodType: data.foodType,
        isAvailable: data.isAvailable,
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "ADDON_CREATED",
      entityType: "AddOn",
      entityId: created.id,
      metadata: { name: created.name, type: created.type, price: Number(created.price) },
      request,
    });

    return NextResponse.json(
      {
        addOn: {
          id: created.id,
          cafeId: created.cafeId,
          name: created.name,
          type: created.type,
          price: Number(created.price),
          foodType: created.foodType,
          isAvailable: created.isAvailable,
          isArchived: created.isArchived,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create add-on error:", error);
    return NextResponse.json(
      { error: "Failed to create add-on" },
      { status: 500 }
    );
  }
}
