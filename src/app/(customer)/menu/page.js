import { Suspense } from "react";
import { getActiveQrScanSession } from "@/lib/qr-session";
import { getCustomerMenuByToken } from "@/services/customer-menu.service";
import QrSessionErrorCard from "@/components/customer/QrSessionErrorCard";
import CustomerMenuClient from "@/components/customer/CustomerMenuClient";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Digital Menu | The Hidden Café & Restro",
};

async function ActiveSessionMenuLoader({ searchParams }) {
  const sp = await searchParams;
  const reason = typeof sp?.reason === "string" ? sp.reason : "";
  const inactiveTable = typeof sp?.table === "string" ? sp.table : "";

  if (reason === "invalid" || reason === "inactive") {
    return <QrSessionErrorCard reason={reason} tableNumber={inactiveTable} />;
  }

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
    <CustomerMenuClient
      cafe={result.cafe}
      table={result.table}
      categories={result.categories}
      checkoutHref="/menu/checkout"
      sessionExpiresAt={session.exp ? session.exp * 1000 : null}
    />
  );
}

export default function ScannedCustomerMenuPage({ searchParams }) {
  return (
    <Suspense
      fallback={
        <PageLoader
          variant="fullscreen"
          label="Verifying your table QR session..."
        />
      }
    >
      <ActiveSessionMenuLoader searchParams={searchParams} />
    </Suspense>
  );
}
