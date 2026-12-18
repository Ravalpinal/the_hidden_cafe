"use client";

import { useState } from "react";
import {
  BarChart3,
  Calendar,
  Download,
  IndianRupee,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Award,
  Layers,
  Wallet,
  AlertCircle,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import PageHeader from "@/components/ui/PageHeader";
import StatCard from "@/components/ui/StatCard";
import SalesBarChart from "@/components/admin/SalesBarChart";

const PERIOD_TABS = [
  { id: "daily", label: "Daily (Hourly)" },
  { id: "weekly", label: "Weekly (7 Days)" },
  { id: "monthly", label: "Monthly (6 Months)" },
];

export default function ReportsClient({ initialBundle }) {
  const [activeTab, setActiveTab] = useState("weekly");
  const [dailyDate, setDailyDate] = useState(initialBundle.daily.date);
  const [topDays, setTopDays] = useState("30");

  const [reports, setReports] = useState({
    daily: initialBundle.daily,
    weekly: initialBundle.weekly,
    monthly: initialBundle.monthly,
  });
  const [topProductsData, setTopProductsData] = useState(
    initialBundle.topProducts
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeReport = reports[activeTab];
  const { summary, series, paymentBreakdown, categorySales, currencySymbol } =
    activeReport;

  async function refreshActiveReport(nextTab = activeTab, nextDate = dailyDate) {
    setError("");
    setLoading(true);
    try {
      const url =
        nextTab === "daily"
          ? `/api/reports/daily?date=${encodeURIComponent(nextDate)}`
          : nextTab === "weekly"
          ? "/api/reports/weekly?days=7"
          : "/api/reports/monthly?months=6";

      const res = await fetch(url);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || "Failed to refresh report");
        return;
      }
      setReports((prev) => ({ ...prev, [nextTab]: data }));
    } finally {
      setLoading(false);
    }
  }

  async function handleTopProductsFilter(daysValue) {
    setTopDays(daysValue);
    setError("");
    const res = await fetch(
      `/api/reports/top-products?days=${encodeURIComponent(daysValue)}&limit=10`
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      setError(data?.error || "Failed to load top products");
      return;
    }
    setTopProductsData(data);
  }

  function handleExportCsv() {
    const rows = [
      ["Bucket", "Orders", "Gross Sales"],
      ...series.map((s) => [s.label, s.orders, s.sales]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `thehiddencafe-${activeTab}-sales-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maxPaymentAmount = Math.max(
    1,
    ...paymentBreakdown.map((p) => Number(p.amount) || 0)
  );
  const totalCategoryRevenue = Math.max(
    1,
    categorySales.reduce((acc, c) => acc + c.revenue, 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Reports & Analytics"
        description="Real-time PostgreSQL revenue trends, payment breakdowns, category shares, and popular dishes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => refreshActiveReport(activeTab, dailyDate)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1612] px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                refreshActiveReport(tab.id, dailyDate);
              }}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#1b1612] text-amber-200"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "daily" && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-600">
            <Calendar className="h-4 w-4 text-amber-700" />
            <span>Date:</span>
            <input
              type="date"
              value={dailyDate}
              onChange={(e) => {
                const val = e.target.value;
                setDailyDate(val);
                if (val) refreshActiveReport("daily", val);
              }}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900"
            />
          </label>
        )}
      </div>

      {/* KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Gross Sales"
          value={formatCurrency(summary.grossSales, currencySymbol)}
          hint={`Subtotal ${formatCurrency(summary.subtotal, currencySymbol)} + Tax ${formatCurrency(
            summary.taxTotal,
            currencySymbol
          )}`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          label="Total Orders"
          value={summary.totalOrders}
          hint={`${summary.cancelledOrders} cancelled excluded`}
          icon={ShoppingBag}
          tone="amber"
        />
        <StatCard
          label="Average Order Value"
          value={formatCurrency(summary.avgOrderValue, currencySymbol)}
          hint="Across non-cancelled orders"
          icon={TrendingUp}
          tone="blue"
        />
        <StatCard
          label="Collected vs Pending"
          value={formatCurrency(summary.collectedAmount, currencySymbol)}
          hint={`Pending: ${formatCurrency(summary.pendingAmount, currencySymbol)} (${
            summary.pendingCount
          } unpaid)`}
          icon={Wallet}
          tone={summary.pendingAmount > 0 ? "rose" : "default"}
        />
      </section>

      {/* Sales Bar Chart + Payment Method Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-amber-700" />
              <span>
                {activeTab === "daily"
                  ? `Hourly Sales (${activeReport.date})`
                  : activeTab === "weekly"
                  ? "Last 7 Days Revenue"
                  : "Last 6 Months Revenue"}
              </span>
            </h2>
            <span className="text-xs text-stone-500">
              Hover a bar for exact values
            </span>
          </div>

          <SalesBarChart series={series} currencySymbol={currencySymbol} />
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Wallet className="h-4 w-4 text-amber-700" />
            <span>Payment Breakdown</span>
          </h2>

          <div className="space-y-3.5">
            {paymentBreakdown.map((item) => {
              const widthPct = Math.round(
                ((Number(item.amount) || 0) / maxPaymentAmount) * 100
              );
              const barColor =
                item.key === "CASH"
                  ? "bg-emerald-600"
                  : item.key === "UPI"
                  ? "bg-blue-600"
                  : item.key === "CARD"
                  ? "bg-purple-600"
                  : "bg-amber-500";

              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-800">
                      {item.label}{" "}
                      <span className="text-stone-400 font-normal">
                        ({item.count})
                      </span>
                    </span>
                    <span className="font-bold text-stone-900">
                      {formatCurrency(item.amount, currencySymbol)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                    <div
                      style={{ width: `${item.amount > 0 ? Math.max(4, widthPct) : 0}%` }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Category Sales + Top Products */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-700" />
            <span>Category-Wise Sales</span>
          </h2>

          {categorySales.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500">
              No category sales in this period yet.
            </p>
          ) : (
            <div className="space-y-3">
              {categorySales.map((cat) => {
                const share = Math.round(
                  (cat.revenue / totalCategoryRevenue) * 100
                );
                return (
                  <div
                    key={cat.categoryName}
                    className="rounded-xl border border-stone-100 bg-stone-50/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-stone-900">
                        {cat.categoryName}
                      </span>
                      <span className="font-bold text-stone-900">
                        {formatCurrency(cat.revenue, currencySymbol)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-stone-500">
                      <span>{cat.quantity} items sold</span>
                      <span>{share}% of item revenue</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, share)}%` }}
                        className="h-full rounded-full bg-amber-600"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-700" />
              <span>Most Popular Products</span>
            </h2>
            <select
              value={topDays}
              onChange={(e) => handleTopProductsFilter(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>

          {topProductsData.topProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500">
              No product orders recorded in this window yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                  <tr>
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3 text-right">Qty</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {topProductsData.topProducts.map((prod, idx) => (
                    <tr key={`${prod.name}-${idx}`}>
                      <td className="py-2.5 pr-3 text-xs font-bold text-stone-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-stone-900">
                          {prod.name}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {prod.categoryName} • {prod.foodType}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold text-amber-800">
                        {prod.quantitySold}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-stone-900">
                        {formatCurrency(prod.revenue, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
