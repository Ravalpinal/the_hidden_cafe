"use client";

import { formatCurrency } from "@/utils/format";

/**
 * Lightweight responsive bar chart for hourly, daily, or monthly sales series.
 */
export default function SalesBarChart({
  series = [],
  currencySymbol = "₹",
  compact = false,
}) {
  const maxSales = Math.max(
    1,
    ...series.map((item) => Number(item.sales) || 0)
  );
  const totalSales = series.reduce(
    (sum, item) => sum + (Number(item.sales) || 0),
    0
  );

  if (series.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-stone-500">
        No sales data available for this period.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={`flex items-end gap-1.5 sm:gap-2 overflow-x-auto pb-2 ${
          compact ? "h-40" : "h-56"
        }`}
      >
        {series.map((point) => {
          const val = Number(point.sales) || 0;
          const heightPct = totalSales > 0 ? Math.max(val > 0 ? 8 : 2, Math.round((val / maxSales) * 100)) : 2;
          return (
            <div
              key={point.key}
              className="group relative flex-1 min-w-[26px] h-full flex flex-col items-center justify-end gap-1.5"
            >
              <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-1 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-lg bg-[#1b1612] px-2 py-1 text-[11px] font-semibold text-amber-200 shadow-md">
                {point.label}: {formatCurrency(val, currencySymbol)} ({point.orders}{" "}
                {point.orders === 1 ? "order" : "orders"})
              </div>

              <div className="w-full flex-1 flex items-end justify-center">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full max-w-[38px] rounded-t-lg transition-all ${
                    val > 0
                      ? "bg-amber-600 group-hover:bg-amber-500"
                      : "bg-stone-200/80"
                  }`}
                />
              </div>

              <span className="text-[10px] font-medium text-stone-500 truncate max-w-full">
                {series.length > 14 && Number(point.key) % 3 !== 0
                  ? ""
                  : point.label}
              </span>
            </div>
          );
        })}
      </div>

      {totalSales === 0 && (
        <p className="text-center text-xs text-stone-500">
          No non-cancelled revenue recorded in this time window yet.
        </p>
      )}
    </div>
  );
}
