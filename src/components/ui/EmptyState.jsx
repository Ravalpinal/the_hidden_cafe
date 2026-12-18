import Link from "next/link";

export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel = null,
  actionHref = null,
  badge = null,
}) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
      {Icon && (
        <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-amber-100/80 text-amber-800 flex items-center justify-center">
          <Icon className="h-6 w-6" />
        </div>
      )}
      {badge && (
        <span className="inline-block mb-2 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-900">
          {badge}
        </span>
      )}
      <h2 className="text-lg font-semibold text-stone-900">{title}</h2>
      <p className="mt-1.5 text-sm text-stone-500 max-w-md mx-auto">
        {description}
      </p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 transition-colors"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
