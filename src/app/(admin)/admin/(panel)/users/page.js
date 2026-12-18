import { Suspense } from "react";
import prisma from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import PageHeader from "@/components/ui/PageHeader";
import AccessRestrictedCard from "@/components/ui/AccessRestrictedCard";
import UsersManager from "@/components/admin/UsersManager";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Staff & Role Management | The Hidden Café & Restro",
};

export const instant = false;

async function UsersPageContent() {
  const { user, authorized } = await requirePageAuth([USER_ROLES.OWNER]);

  if (!authorized) {
    return (
      <AccessRestrictedCard message="Only the cafe OWNER can manage user accounts and role permissions." />
    );
  }

  const users = await prisma.user.findMany({
    where: {
      cafeId: user.cafeId,
      deletedAt: null,
    },
    select: {
      id: true,
      cafeId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      canCollectPayment: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });

  const serializedUsers = users.map((item) => ({
    ...item,
    lastLoginAt: item.lastLoginAt ? item.lastLoginAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Role Management"
        description="Create, update, or deactivate OWNER, MANAGER, STAFF, and KITCHEN accounts."
      />
      <UsersManager initialUsers={serializedUsers} currentUserId={user.id} />
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading user management..." />}>
      <UsersPageContent />
    </Suspense>
  );
}
