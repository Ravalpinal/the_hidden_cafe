import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { canUserCollectPayment } from "@/lib/rbac";
import { getPaymentsOverview } from "@/services/payment.service";
import PageHeader from "@/components/ui/PageHeader";
import PaymentsManager from "@/components/admin/PaymentsManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Counter Payments | The Hidden Café & Restro",
};

export const instant = false;

async function PaymentsContent() {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);

  const initialData = await getPaymentsOverview(user.cafeId);
  const canCollect = canUserCollectPayment(user);
  const canRefund =
    user.role === USER_ROLES.OWNER || user.role === USER_ROLES.MANAGER;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Counter Payments"
        description="Settle pending counter bills via Cash, UPI, or Card, and track audited payment history."
      />
      <PaymentsManager
        initialData={initialData}
        canCollect={canCollect}
        canRefund={canRefund}
      />
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading counter payments..." />}>
      <PaymentsContent />
    </Suspense>
  );
}
