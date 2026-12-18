import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { listKitchenOrders } from "@/services/order.service";
import KitchenBoardClient from "@/components/kitchen/KitchenBoardClient";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Kitchen Display | The Hidden Café & Restro",
};

async function KitchenLoader() {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
    USER_ROLES.KITCHEN,
  ]);

  const initialData = await listKitchenOrders(user.cafeId);

  return (
    <KitchenBoardClient
      user={user}
      initialData={initialData}
      initialNowMs={initialData.serverTimeMs}
    />
  );
}

export default function KitchenPage() {
  return (
    <Suspense
      fallback={
        <PageLoader
          variant="dark"
          label="Loading Kitchen Display System..."
        />
      }
    >
      <KitchenLoader />
    </Suspense>
  );
}
