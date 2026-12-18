import { Suspense } from "react";
import { getActiveQrScanSession } from "@/lib/qr-session";
import { getCustomerMenuByToken } from "@/services/customer-menu.service";
import QrSessionErrorCard from "@/components/customer/QrSessionErrorCard";
import CheckoutClient from "@/components/customer/CheckoutClient";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Checkout | The Hidden Café & Restro",
};

async function ScannedCheckoutLoader() {
  const session = await getActiveQrScanSession();
  if (!session) {
    return <QrSessionErrorCard reason="expired" />;
  }

  const result = await getCustomerMenuByToken(session.tableToken);
  if (result.status !== "OK") {
    return (
      <QrSessionErrorCard
        reason={result.status === "INACTIVE" ? "inactive" : "invalid"}
        tableNumber={result.tableNumber || ""}
        cafeName={result.cafeName || "The Hidden Café & Restro"}
      />
    );
  }

  return (
    <CheckoutClient
      cafe={result.cafe}
      table={result.table}
      categories={result.categories}
      menuHref="/menu"
      requireScanCookie
      sessionExpiresAt={session.exp ? session.exp * 1000 : null}
    />
  );
}

export default function ScannedCustomerCheckoutPage() {
  return (
    <Suspense
      fallback={
        <PageLoader variant="fullscreen" label="Loading secure checkout..." />
      }
    >
      <ScannedCheckoutLoader />
    </Suspense>
  );
}
