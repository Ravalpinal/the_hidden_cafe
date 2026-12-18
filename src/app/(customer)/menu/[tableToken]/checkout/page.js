import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { getActiveQrScanSession } from "@/lib/qr-session";
import QrSessionErrorCard from "@/components/customer/QrSessionErrorCard";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Checkout Access | The Hidden Café & Restro",
};

async function StaffOrActiveCheckout({ params }) {
  const { tableToken } = await params;
  const [staffUser, qrSession] = await Promise.all([
    getServerSession(),
    getActiveQrScanSession(),
  ]);

  if (qrSession && qrSession.tableToken === tableToken) {
    redirect("/menu/checkout");
  }

  if (!staffUser) {
    return <QrSessionErrorCard reason="expired" />;
  }

  redirect(`/scan/${encodeURIComponent(tableToken)}`);
}

export default function StaffTableCheckoutLinkPage({ params }) {
  return (
    <Suspense
      fallback={
        <PageLoader variant="fullscreen" label="Checking checkout access..." />
      }
    >
      <StaffOrActiveCheckout params={params} />
    </Suspense>
  );
}
