import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { tableSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  createUniqueTableToken,
  listCafeTables,
  serializeTable,
} from "@/services/table.service";

export async function GET(request) {
  await connection();

  const { user, errorResponse } = await requireApiAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const origin = request.nextUrl.origin;
  const tables = await listCafeTables(user.cafeId, origin);
  return NextResponse.json({ tables }, { status: 200 });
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

    const parsed = tableSchema.safeParse(body);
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
    const duplicate = await prisma.cafeTable.findUnique({
      where: {
        cafeId_tableNumber: {
          cafeId: user.cafeId,
          tableNumber: data.tableNumber,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        { error: `Table "${data.tableNumber}" already exists` },
        { status: 409 }
      );
    }

    const qrToken = await createUniqueTableToken(data.tableNumber);
    const created = await prisma.cafeTable.create({
      data: {
        cafeId: user.cafeId,
        tableNumber: data.tableNumber,
        displayName: data.displayName || null,
        capacity: data.capacity,
        qrToken,
        isActive: data.isActive,
        isOccupied: false,
      },
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "TABLE_CREATED",
      entityType: "CafeTable",
      entityId: created.id,
      metadata: {
        tableNumber: created.tableNumber,
        capacity: created.capacity,
      },
      request,
    });

    const table = await serializeTable(
      { ...created, sessions: [], orders: [] },
      request.nextUrl.origin
    );
    return NextResponse.json({ table }, { status: 201 });
  } catch (error) {
    console.error("Create table error:", error);
    return NextResponse.json(
      { error: "Failed to create table" },
      { status: 500 }
    );
  }
}
