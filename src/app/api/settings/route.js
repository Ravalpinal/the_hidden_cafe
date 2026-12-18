import { connection, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { updateSettingsSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  await connection();

  const { user, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  const cafe = await prisma.cafe.findUnique({
    where: { id: user.cafeId },
    include: { settings: true },
  });

  if (!cafe) {
    return NextResponse.json({ error: "Cafe not found" }, { status: 404 });
  }

  return NextResponse.json(
    {
      cafe: {
        id: cafe.id,
        name: cafe.name,
        tagline: cafe.tagline || "",
        address: cafe.address || "",
        city: cafe.city || "",
        phone: cafe.phone || "",
        email: cafe.email || "",
        currency: cafe.currency,
      },
      settings: {
        taxRatePercent: Number(cafe.settings?.taxRatePercent ?? 5),
        taxLabel: cafe.settings?.taxLabel || "GST",
        isTaxInclusive: Boolean(cafe.settings?.isTaxInclusive),
        allowPartialPayments: Boolean(cafe.settings?.allowPartialPayments),
        autoPrintKitchen: cafe.settings?.autoPrintKitchen ?? true,
        printRetryLimit: cafe.settings?.printRetryLimit ?? 3,
        currencySymbol: cafe.settings?.currencySymbol || "₹",
        receiptFooter: cafe.settings?.receiptFooter || "",
        kitchenSoundEnabled: cafe.settings?.kitchenSoundEnabled ?? true,
      },
    },
    { status: 200 }
  );
}

export async function PATCH(request) {
  const { user, errorResponse } = await requireApiAuth([USER_ROLES.OWNER]);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = updateSettingsSchema.safeParse(body);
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

    const updated = await prisma.$transaction(async (tx) => {
      const cafe = await tx.cafe.update({
        where: { id: user.cafeId },
        data: {
          name: data.cafeName,
          tagline: data.tagline || null,
          address: data.address || null,
          city: data.city || null,
          phone: data.phone || null,
          email: data.email || null,
        },
      });

      const settings = await tx.cafeSettings.upsert({
        where: { cafeId: user.cafeId },
        update: {
          taxRatePercent: data.taxRatePercent.toFixed(2),
          taxLabel: data.taxLabel,
          isTaxInclusive: data.isTaxInclusive,
          allowPartialPayments: data.allowPartialPayments,
          autoPrintKitchen: data.autoPrintKitchen,
          printRetryLimit: data.printRetryLimit,
          currencySymbol: data.currencySymbol,
          receiptFooter: data.receiptFooter || null,
          kitchenSoundEnabled: data.kitchenSoundEnabled,
        },
        create: {
          cafeId: user.cafeId,
          taxRatePercent: data.taxRatePercent.toFixed(2),
          taxLabel: data.taxLabel,
          isTaxInclusive: data.isTaxInclusive,
          allowPartialPayments: data.allowPartialPayments,
          autoPrintKitchen: data.autoPrintKitchen,
          printRetryLimit: data.printRetryLimit,
          currencySymbol: data.currencySymbol,
          receiptFooter: data.receiptFooter || null,
          kitchenSoundEnabled: data.kitchenSoundEnabled,
        },
      });

      return { cafe, settings };
    });

    await recordAuditLog({
      cafeId: user.cafeId,
      userId: user.id,
      action: "SETTINGS_UPDATED",
      entityType: "CafeSettings",
      entityId: updated.settings.id,
      metadata: {
        cafeName: updated.cafe.name,
        taxRatePercent: Number(updated.settings.taxRatePercent),
        allowPartialPayments: updated.settings.allowPartialPayments,
        autoPrintKitchen: updated.settings.autoPrintKitchen,
      },
      request,
    });

    return NextResponse.json(
      {
        cafe: {
          id: updated.cafe.id,
          name: updated.cafe.name,
          tagline: updated.cafe.tagline || "",
          address: updated.cafe.address || "",
          city: updated.cafe.city || "",
          phone: updated.cafe.phone || "",
          email: updated.cafe.email || "",
          currency: updated.cafe.currency,
        },
        settings: {
          taxRatePercent: Number(updated.settings.taxRatePercent),
          taxLabel: updated.settings.taxLabel,
          isTaxInclusive: updated.settings.isTaxInclusive,
          allowPartialPayments: updated.settings.allowPartialPayments,
          autoPrintKitchen: updated.settings.autoPrintKitchen,
          printRetryLimit: updated.settings.printRetryLimit,
          currencySymbol: updated.settings.currencySymbol,
          receiptFooter: updated.settings.receiptFooter || "",
          kitchenSoundEnabled: updated.settings.kitchenSoundEnabled,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update settings error:", error);
    return NextResponse.json(
      { error: "Failed to save cafe settings" },
      { status: 500 }
    );
  }
}
