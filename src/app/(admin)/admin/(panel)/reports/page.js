import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getInitialReportsBundle } from "@/services/report.service";
import AccessRestrictedCard from "@/components/ui/AccessRestrictedCard";
import ReportsClient from "@/components/admin/ReportsClient";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Sales Reports | The Hidden Café & Restro",
};

export const instant = false;

async function ReportsContent() {
  const { user, authorized } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
  ]);
  if (!authorized) {
    return (
      <AccessRestrictedCard message="Only OWNER and MANAGER roles can access financial and sales analytics reports." />
    );
  }

  const initialBundle = await getInitialReportsBundle(user.cafeId);
  return <ReportsClient initialBundle={initialBundle} />;
}

export default function AdminReportsPage() {
  return (
    <Suspense
      fallback={<PageLoader label="Loading sales reports & analytics..." />}
    >
      <ReportsContent />
    </Suspense>
  );
}
