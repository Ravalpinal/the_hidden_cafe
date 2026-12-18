import { Suspense } from "react";
import Link from "next/link";
import { FolderTree } from "lucide-react";
import prisma from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import {
  listAdminAddOns,
  listAdminCategories,
  listAdminProducts,
} from "@/services/menu.service";
import PageHeader from "@/components/ui/PageHeader";
import AccessRestrictedCard from "@/components/ui/AccessRestrictedCard";
import MenuManager from "@/components/admin/MenuManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Menu Management | The Hidden Café & Restro",
};

export const instant = false;

async function MenuContent() {
  const { user, authorized } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (!authorized) {
    return (
      <AccessRestrictedCard message="Only OWNER and MANAGER accounts can manage products, variations, and add-ons." />
    );
  }

  const [products, categories, addOns, settings] = await Promise.all([
    listAdminProducts(user.cafeId, { includeArchived: true }),
    listAdminCategories(user.cafeId, { includeArchived: false }),
    listAdminAddOns(user.cafeId, { includeArchived: false }),
    prisma.cafeSettings.findUnique({
      where: { cafeId: user.cafeId },
      select: { currencySymbol: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Management"
        description="Create dishes, set prices & diet indicators, upload images, and configure sizes or toppings."
        actions={
          <Link
            href="/admin/categories"
            className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            <FolderTree className="h-4 w-4" />
            <span>Categories</span>
          </Link>
        }
      />
      <MenuManager
        initialProducts={products}
        initialCategories={categories}
        initialAddOns={addOns}
        currencySymbol={settings?.currencySymbol || "₹"}
      />
    </div>
  );
}

export default function AdminMenuPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading menu..." />}>
      <MenuContent />
    </Suspense>
  );
}
