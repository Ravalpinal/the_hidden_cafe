import { Suspense } from "react";
import prisma from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import PageHeader from "@/components/ui/PageHeader";
import AccessRestrictedCard from "@/components/ui/AccessRestrictedCard";
import SettingsForm from "@/components/admin/SettingsForm";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Cafe Settings | The Hidden Café & Restro",
};

export const instant = false;

async function SettingsPageContent() {
  const { user, authorized } = await requirePageAuth([USER_ROLES.OWNER]);

  if (!authorized) {
    return (
      <AccessRestrictedCard message="Only the cafe OWNER can view or change cafe configuration, tax rules, and printing settings." />
    );
  }

  const cafe = await prisma.cafe.findUnique({
    where: { id: user.cafeId },
    include: { settings: true },
  });

  if (!cafe) {
    return (
      <AccessRestrictedCard
        title="Cafe Not Found"
        message="Unable to load cafe configuration."
      />
    );
  }

  const initialCafe = {
    id: cafe.id,
    name: cafe.name,
    tagline: cafe.tagline || "",
    address: cafe.address || "",
    city: cafe.city || "",
    phone: cafe.phone || "",
    email: cafe.email || "",
  };

  const initialSettings = {
    taxRatePercent: Number(cafe.settings?.taxRatePercent ?? 5),
    taxLabel: cafe.settings?.taxLabel || "GST",
    isTaxInclusive: Boolean(cafe.settings?.isTaxInclusive),
    allowPartialPayments: Boolean(cafe.settings?.allowPartialPayments),
    autoPrintKitchen: cafe.settings?.autoPrintKitchen ?? true,
    printRetryLimit: cafe.settings?.printRetryLimit ?? 3,
    currencySymbol: cafe.settings?.currencySymbol || "₹",
    receiptFooter: cafe.settings?.receiptFooter || "",
    kitchenSoundEnabled: cafe.settings?.kitchenSoundEnabled ?? true,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cafe & POS Settings"
        description="Manage cafe profile, tax rates, counter payment rules, and kitchen printer defaults."
      />
      <SettingsForm
        initialCafe={initialCafe}
        initialSettings={initialSettings}
      />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading cafe settings..." />}>
      <SettingsPageContent />
    </Suspense>
  );
}
