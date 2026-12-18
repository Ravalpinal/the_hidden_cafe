import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getAdminOrderDetail } from "@/services/order.service";
import OrderDetailClient from "@/components/admin/OrderDetailClient";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Order Details | The Hidden Café & Restro",
};

export const instant = false;

async function OrderDetailLoader({ params }) {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);
  const { id } = await params;
  const detail = await getAdminOrderDetail(user.cafeId, id);

  if (!detail) {
    notFound();
  }

  return <OrderDetailClient initialDetail={detail} />;
}

export default function AdminOrderDetailPage({ params }) {
  return (
    <Suspense fallback={<PageLoader label="Loading order details..." />}>
      <OrderDetailLoader params={params} />
    </Suspense>
  );
}
