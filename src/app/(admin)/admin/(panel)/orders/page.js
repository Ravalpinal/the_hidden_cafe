import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { listAdminOrders } from "@/services/order.service";
import PageHeader from "@/components/ui/PageHeader";
import OrdersManager from "@/components/admin/OrdersManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Order Management | The Hidden Café & Restro",
};

export const instant = false;

async function OrdersContent() {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);

  const initialData = await listAdminOrders(user.cafeId, { status: "ACTIVE" });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Order Management"
        description="Monitor incoming table orders, advance statuses, and manage cancellations."
      />
      <OrdersManager initialData={initialData} />
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading orders..." />}>
      <OrdersContent />
    </Suspense>
  );
}
