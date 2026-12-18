import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import QrSessionErrorCard from "@/components/customer/QrSessionErrorCard";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Table Access | The Hidden Café & Restro",
};

async function StaffDirectMenuAccess({ params }) {
  const { tableToken } = await params;
  const staffUser = await getServerSession();

  if (!staffUser) {
    return <QrSessionErrorCard reason="expired" />;
  }

  redirect(`/scan/${encodeURIComponent(tableToken)}`);
}

export default function StaffTableMenuLinkPage({ params }) {
  return (
    <Suspense
      fallback={
        <PageLoader variant="fullscreen" label="Checking access..." />
      }
    >
      <StaffDirectMenuAccess params={params} />
    </Suspense>
  );
}
