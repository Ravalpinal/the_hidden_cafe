import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function AccessRestrictedCard({
  title = "Access Restricted",
  message = "Your current role does not have permission to view this section.",
  backHref = "/admin/dashboard",
  backLabel = "Return to Dashboard",
}) {
  return (
    <div className="max-w-xl mx-auto mt-10 rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
      <ShieldAlert className="h-10 w-10 text-red-600 mx-auto mb-3" />
      <h1 className="text-xl font-bold text-stone-900">{title}</h1>
      <p className="text-sm text-stone-600 mt-2 mb-6">{message}</p>
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 transition-colors"
      >
        {backLabel}
      </Link>
    </div>
  );
}
