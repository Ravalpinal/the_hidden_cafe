export default function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}) {
  const toneClasses = {
    default: "border-stone-200 bg-white text-stone-900",
    amber: "border-amber-200 bg-amber-50/60 text-amber-950",
    emerald: "border-emerald-200 bg-emerald-50/60 text-emerald-950",
    blue: "border-blue-200 bg-blue-50/60 text-blue-950",
    rose: "border-rose-200 bg-rose-50/60 text-rose-950",
  };

  const iconClasses = {
    default: "bg-stone-100 text-stone-700",
    amber: "bg-amber-100 text-amber-800",
    emerald: "bg-emerald-100 text-emerald-800",
    blue: "bg-blue-100 text-blue-800",
    rose: "bg-rose-100 text-rose-800",
  };

  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs ${
        toneClasses[tone] || toneClasses.default
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
        </div>
        {Icon && (
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
              iconClasses[tone] || iconClasses.default
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
