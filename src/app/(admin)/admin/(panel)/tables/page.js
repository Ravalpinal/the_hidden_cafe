import { Suspense } from "react";
import prisma from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { listCafeTables } from "@/services/table.service";
import PageHeader from "@/components/ui/PageHeader";
import TablesManager from "@/components/admin/TablesManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Tables & QR | The Hidden Café & Restro",
};

export const instant = false;

async function TablesContent() {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);

  const [tables, settings] = await Promise.all([
    listCafeTables(user.cafeId),
    prisma.cafeSettings.findUnique({
      where: { cafeId: user.cafeId },
      select: { currencySymbol: true },
    }),
  ]);

  const canManageTables =
    user.role === USER_ROLES.OWNER || user.role === USER_ROLES.MANAGER;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tables & QR Codes"
        description="Generate, download, print, and regenerate table QR tokens, and manage dining sessions."
      />
      <TablesManager
        initialTables={tables}
        cafeName={user.cafe?.name || "The Hidden Café & Restro"}
        currencySymbol={settings?.currencySymbol || "₹"}
        canManageTables={canManageTables}
      />
    </div>
  );
}

export default function AdminTablesPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading tables & QR codes..." />}>
      <TablesContent />
    </Suspense>
  );
}
