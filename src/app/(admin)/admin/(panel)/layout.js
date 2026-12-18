import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import AdminShell from "@/components/admin/AdminShell";

async function AdminLayoutGate({ children }) {
  const { user, authorized } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);

  if (!authorized) {
    redirect("/kitchen");
  }

  return <AdminShell user={user}>{children}</AdminShell>;
}

export const instant = false;

export default function AdminPanelLayout({ children }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-stone-50 flex">
          <div className="hidden lg:block w-64 bg-[#1b1612]" />
          <div className="flex-1 p-8 text-sm text-stone-500">
            Loading workspace...
          </div>
        </div>
      }
    >
      <AdminLayoutGate>{children}</AdminLayoutGate>
    </Suspense>
  );
}
