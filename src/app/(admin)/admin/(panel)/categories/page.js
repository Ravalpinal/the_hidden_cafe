import { Suspense } from "react";
import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { listAdminCategories } from "@/services/menu.service";
import PageHeader from "@/components/ui/PageHeader";
import AccessRestrictedCard from "@/components/ui/AccessRestrictedCard";
import CategoriesManager from "@/components/admin/CategoriesManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Categories | The Hidden Café & Restro",
};

export const instant = false;

async function CategoriesContent() {
  const { user, authorized } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (!authorized) {
    return (
      <AccessRestrictedCard message="Only OWNER and MANAGER accounts can manage menu categories." />
    );
  }

  const categories = await listAdminCategories(user.cafeId, {
    includeArchived: true,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Food Categories"
        description="Organize your menu sections dynamically for QR ordering."
        actions={
          <Link
            href="/admin/menu"
            className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Manage Products</span>
          </Link>
        }
      />
      <CategoriesManager initialCategories={categories} />
    </div>
  );
}

export default function AdminCategoriesPage() {
  return (
    <Suspense
      fallback={<PageLoader label="Loading categories..." />}
    >
      <CategoriesContent />
    </Suspense>
  );
}
