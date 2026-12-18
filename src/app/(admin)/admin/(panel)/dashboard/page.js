import { Suspense } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  IndianRupee,
  Clock,
  Flame,
  CheckCircle2,
  Armchair,
  UtensilsCrossed,
  QrCode,
  ArrowRight,
  BarChart3,
} from "lucide-react";
import { requirePageAuth } from "@/lib/auth";
import { USER_ROLES } from "@/lib/constants";
import { getDashboardSummary } from "@/services/dashboard.service";
import {
  getTopProductsReport,
  getWeeklyReport,
} from "@/services/report.service";
import { formatCurrency } from "@/utils/format";
import PageHeader from "@/components/ui/PageHeader";
import StatCard from "@/components/ui/StatCard";
import EmptyState from "@/components/ui/EmptyState";
import SalesBarChart from "@/components/admin/SalesBarChart";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Dashboard Overview | The Hidden Café & Restro",
};

export const instant = false;

async function DashboardOverviewContent() {
  const { user } = await requirePageAuth([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
  ]);

  const canViewReports =
    user.role === USER_ROLES.OWNER || user.role === USER_ROLES.MANAGER;

  const [summary, weeklyAnalytics, topDishes] = await Promise.all([
    getDashboardSummary(user.cafeId),
    canViewReports ? getWeeklyReport(user.cafeId, 7) : Promise.resolve(null),
    canViewReports
      ? getTopProductsReport(user.cafeId, { days: 7, limit: 5 })
      : Promise.resolve(null),
  ]);
  const { kpis, recentOrders, currencySymbol } = summary;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome back, ${user.name}`}
        description="Live operational snapshot from PostgreSQL for The Hidden Café & Restro."
        actions={
          <Link
            href="/kitchen"
            className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 transition-colors"
          >
            <span>Open Kitchen Display</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Orders Today"
          value={kpis.totalOrdersToday}
          hint="Excluding cancelled orders"
          icon={ShoppingBag}
          tone="amber"
        />
        <StatCard
          label="Total Sales Today"
          value={formatCurrency(kpis.totalSalesToday, currencySymbol)}
          hint={`${summary.taxLabel} ${summary.taxRatePercent}% configured`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          label="Active Kitchen Queue"
          value={kpis.pendingOrders + kpis.preparingOrders}
          hint={`${kpis.pendingOrders} pending • ${kpis.preparingOrders} preparing • ${kpis.readyOrders} ready`}
          icon={Flame}
          tone="blue"
        />
        <StatCard
          label="Dining Tables"
          value={`${kpis.availableTables} / ${kpis.totalTables} Free`}
          hint={`${kpis.occupiedTables} occupied right now`}
          icon={Armchair}
          tone={kpis.occupiedTables > 0 ? "rose" : "default"}
        />
      </section>

      {/* Secondary Status Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Pending Counter Payments"
          value={formatCurrency(kpis.pendingPaymentsAmount, currencySymbol)}
          hint={`${kpis.pendingPaymentsCount} unpaid order(s)`}
          icon={Clock}
        />
        <StatCard
          label="Active Menu Catalog"
          value={`${kpis.availableProductsCount} / ${kpis.productsCount}`}
          hint={`${kpis.categoriesCount} active categories`}
          icon={UtensilsCrossed}
        />
        <StatCard
          label="Ready to Serve"
          value={kpis.readyOrders}
          hint="Orders marked READY by kitchen"
          icon={CheckCircle2}
        />
      </section>

      {/* Recent Orders + Quick Navigation */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900">
              Recent Orders
            </h2>
            <Link
              href="/admin/orders"
              className="text-xs font-semibold text-amber-800 hover:text-amber-950"
            >
              View all →
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ShoppingBag}
                title="No orders placed yet"
                description="Once customers scan a table QR code and place orders in Phase 6–8, live orders will appear here automatically."
                actionLabel="Preview Tables & QR"
                actionHref="/admin/tables"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-5 py-3">Order #</th>
                    <th className="px-5 py-3">Table</th>
                    <th className="px-5 py-3">Order Status</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-3.5 font-medium text-stone-900">
                        {order.orderNumber}
                      </td>
                      <td className="px-5 py-3.5 text-stone-600">
                        {order.tableNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-800">
                          {order.orderStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                          {order.paymentStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-stone-900">
                        {formatCurrency(order.totalAmount, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-stone-900">
            Quick Links
          </h2>
          <div className="space-y-2.5">
            <Link
              href="/admin/menu"
              className="flex items-center justify-between rounded-xl border border-stone-200 p-3.5 hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-stone-800">
                <UtensilsCrossed className="h-4 w-4 text-amber-700" />
                <span>Manage Menu ({kpis.productsCount} items)</span>
              </span>
              <ArrowRight className="h-4 w-4 text-stone-400" />
            </Link>
            <Link
              href="/admin/tables"
              className="flex items-center justify-between rounded-xl border border-stone-200 p-3.5 hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-stone-800">
                <QrCode className="h-4 w-4 text-amber-700" />
                <span>Tables &amp; QR Codes ({kpis.totalTables})</span>
              </span>
              <ArrowRight className="h-4 w-4 text-stone-400" />
            </Link>
            {user.role === USER_ROLES.OWNER && (
              <Link
                href="/admin/settings"
                className="flex items-center justify-between rounded-xl border border-stone-200 p-3.5 hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-stone-800">
                  <IndianRupee className="h-4 w-4 text-amber-700" />
                  <span>Tax &amp; Cafe Settings</span>
                </span>
                <ArrowRight className="h-4 w-4 text-stone-400" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {canViewReports && weeklyAnalytics && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-amber-700" />
                <span>7-Day Sales Trend</span>
              </h2>
              <Link
                href="/admin/reports"
                className="text-xs font-semibold text-amber-800 hover:text-amber-950"
              >
                Full Reports →
              </Link>
            </div>
            <SalesBarChart
              series={weeklyAnalytics.series}
              currencySymbol={currencySymbol}
              compact
            />
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900">
                Top Dishes (7 Days)
              </h2>
              <span className="text-xs font-medium text-stone-500">
                {weeklyAnalytics.summary.totalOrders} orders
              </span>
            </div>
            {!topDishes || topDishes.topProducts.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">
                No product orders recorded in the last 7 days yet.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {topDishes.topProducts.map((item, idx) => (
                  <li
                    key={`${item.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">
                        {idx + 1}. {item.name}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {item.quantitySold} sold
                      </p>
                    </div>
                    <span className="font-bold text-stone-900 shrink-0">
                      {formatCurrency(item.revenue, currencySymbol)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={<PageLoader label="Loading dashboard overview..." />}
    >
      <DashboardOverviewContent />
    </Suspense>
  );
}
