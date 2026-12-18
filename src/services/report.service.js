import prisma from "@/lib/prisma";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/constants";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toISTDateParts(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(), // 0-indexed
    day: ist.getUTCDate(),
    hour: ist.getUTCHours(),
  };
}

function getISTDayRange(dateStr = null) {
  const nowParts = toISTDateParts(new Date());
  let year = nowParts.year;
  let month = nowParts.month;
  let day = nowParts.day;

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    year = y;
    month = m - 1;
    day = d;
  }

  const startUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000;
  const normalizedDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(
    day
  ).padStart(2, "0")}`;

  return {
    date: normalizedDate,
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
  };
}

function getISTDayKey(date) {
  const p = toISTDateParts(date);
  return `${p.year}-${String(p.month + 1).padStart(2, "0")}-${String(
    p.day
  ).padStart(2, "0")}`;
}

function getISTMonthKey(date) {
  const p = toISTDateParts(date);
  return `${p.year}-${String(p.month + 1).padStart(2, "0")}`;
}

async function getCafeCurrencySymbol(cafeId) {
  const settings = await prisma.cafeSettings.findUnique({
    where: { cafeId },
    select: { currencySymbol: true },
  });
  return settings?.currencySymbol || "₹";
}

/**
 * Aggregates summary KPIs, payment breakdown, and category-wise sales for any
 * inclusive-start / exclusive-end date window.
 */
async function buildWindowBreakdown(cafeId, startDate, endDate) {
  const dateFilter = {
    gte: startDate,
    ...(endDate ? { lt: endDate } : {}),
  };

  const [orders, payments, orderItems] = await Promise.all([
    prisma.order.findMany({
      where: {
        cafeId,
        createdAt: dateFilter,
      },
      select: {
        id: true,
        orderStatus: true,
        paymentStatus: true,
        subtotal: true,
        taxAmount: true,
        totalAmount: true,
        paidAmount: true,
        createdAt: true,
      },
    }),
    prisma.payment.findMany({
      where: {
        cafeId,
        paidAt: dateFilter,
        status: { in: [PAYMENT_STATUSES.PAID, PAYMENT_STATUSES.REFUNDED] },
      },
      select: {
        method: true,
        amount: true,
        isRefund: true,
        status: true,
      },
    }),
    prisma.orderItem.findMany({
      where: {
        order: {
          cafeId,
          createdAt: dateFilter,
          orderStatus: { not: ORDER_STATUSES.CANCELLED },
        },
      },
      select: {
        productId: true,
        productNameSnapshot: true,
        quantity: true,
        lineTotal: true,
        product: {
          select: {
            category: {
              select: { id: true, name: true },
            },
          },
        },
      },
    }),
  ]);

  let totalOrders = 0;
  let cancelledOrders = 0;
  let grossSales = 0;
  let subtotal = 0;
  let taxTotal = 0;
  let pendingAmount = 0;
  let pendingCount = 0;

  for (const order of orders) {
    if (order.orderStatus === ORDER_STATUSES.CANCELLED) {
      cancelledOrders += 1;
      continue;
    }
    totalOrders += 1;
    grossSales += Number(order.totalAmount);
    subtotal += Number(order.subtotal);
    taxTotal += Number(order.taxAmount);

    if (order.paymentStatus === PAYMENT_STATUSES.PENDING) {
      const remaining = Math.max(
        0,
        Number(order.totalAmount) - Number(order.paidAmount)
      );
      pendingAmount += remaining;
      pendingCount += 1;
    }
  }

  const paymentMethodMap = {
    CASH: { key: "CASH", label: "Cash", amount: 0, count: 0 },
    UPI: { key: "UPI", label: "UPI", amount: 0, count: 0 },
    CARD: { key: "CARD", label: "Card", amount: 0, count: 0 },
  };
  let collectedAmount = 0;
  let refundedAmount = 0;

  for (const p of payments) {
    const amt = Number(p.amount);
    if (p.isRefund || p.status === PAYMENT_STATUSES.REFUNDED) {
      refundedAmount += amt;
      if (paymentMethodMap[p.method]) {
        paymentMethodMap[p.method].amount = Math.max(
          0,
          Number((paymentMethodMap[p.method].amount - amt).toFixed(2))
        );
      }
    } else {
      collectedAmount += amt;
      if (paymentMethodMap[p.method]) {
        paymentMethodMap[p.method].amount = Number(
          (paymentMethodMap[p.method].amount + amt).toFixed(2)
        );
        paymentMethodMap[p.method].count += 1;
      }
    }
  }

  const categoryMap = new Map();
  for (const item of orderItems) {
    const catName = item.product?.category?.name || "Uncategorized";
    const entry = categoryMap.get(catName) || {
      categoryName: catName,
      quantity: 0,
      revenue: 0,
    };
    entry.quantity += item.quantity;
    entry.revenue = Number((entry.revenue + Number(item.lineTotal)).toFixed(2));
    categoryMap.set(catName, entry);
  }

  const categorySales = Array.from(categoryMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  return {
    orders,
    summary: {
      totalOrders,
      cancelledOrders,
      grossSales: Number(grossSales.toFixed(2)),
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      collectedAmount: Number((collectedAmount - refundedAmount).toFixed(2)),
      refundedAmount: Number(refundedAmount.toFixed(2)),
      pendingAmount: Number(pendingAmount.toFixed(2)),
      pendingCount,
      avgOrderValue:
        totalOrders > 0 ? Number((grossSales / totalOrders).toFixed(2)) : 0,
    },
    paymentBreakdown: [
      ...Object.values(paymentMethodMap),
      {
        key: "PENDING",
        label: "Pending Counter",
        amount: Number(pendingAmount.toFixed(2)),
        count: pendingCount,
      },
    ],
    categorySales,
  };
}

export async function getDailyReport(cafeId, dateStr = null) {
  const { date, start, end } = getISTDayRange(dateStr);
  const [currencySymbol, breakdown] = await Promise.all([
    getCafeCurrencySymbol(cafeId),
    buildWindowBreakdown(cafeId, start, end),
  ]);

  const hourlySeries = Array.from({ length: 24 }, (_, hour) => ({
    key: String(hour).padStart(2, "0"),
    label: `${String(hour).padStart(2, "0")}:00`,
    orders: 0,
    sales: 0,
  }));

  for (const order of breakdown.orders) {
    if (order.orderStatus === ORDER_STATUSES.CANCELLED) continue;
    const { hour } = toISTDateParts(order.createdAt);
    if (hourlySeries[hour]) {
      hourlySeries[hour].orders += 1;
      hourlySeries[hour].sales = Number(
        (hourlySeries[hour].sales + Number(order.totalAmount)).toFixed(2)
      );
    }
  }

  return {
    period: "daily",
    date,
    currencySymbol,
    summary: breakdown.summary,
    series: hourlySeries,
    paymentBreakdown: breakdown.paymentBreakdown,
    categorySales: breakdown.categorySales,
  };
}

export async function getWeeklyReport(cafeId, daysCount = 7) {
  const safeDays = Math.min(Math.max(Number(daysCount) || 7, 1), 30);
  const todayRange = getISTDayRange();
  const startMs =
    todayRange.start.getTime() - (safeDays - 1) * 24 * 60 * 60 * 1000;
  const startDate = new Date(startMs);
  const endDate = todayRange.end;

  const [currencySymbol, breakdown] = await Promise.all([
    getCafeCurrencySymbol(cafeId),
    buildWindowBreakdown(cafeId, startDate, endDate),
  ]);

  const bucketsMap = new Map();
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  for (let i = 0; i < safeDays; i++) {
    const dayDate = new Date(startMs + i * 24 * 60 * 60 * 1000);
    const key = getISTDayKey(dayDate);
    const parts = toISTDateParts(dayDate);
    bucketsMap.set(key, {
      key,
      label: `${String(parts.day).padStart(2, "0")} ${monthNames[parts.month]}`,
      orders: 0,
      sales: 0,
    });
  }

  for (const order of breakdown.orders) {
    if (order.orderStatus === ORDER_STATUSES.CANCELLED) continue;
    const key = getISTDayKey(order.createdAt);
    const bucket = bucketsMap.get(key);
    if (bucket) {
      bucket.orders += 1;
      bucket.sales = Number(
        (bucket.sales + Number(order.totalAmount)).toFixed(2)
      );
    }
  }

  return {
    period: "weekly",
    days: safeDays,
    currencySymbol,
    summary: breakdown.summary,
    series: Array.from(bucketsMap.values()),
    paymentBreakdown: breakdown.paymentBreakdown,
    categorySales: breakdown.categorySales,
  };
}

export async function getMonthlyReport(cafeId, monthsCount = 6) {
  const safeMonths = Math.min(Math.max(Number(monthsCount) || 6, 1), 12);
  const nowParts = toISTDateParts(new Date());
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const startDateObj = new Date(
    Date.UTC(nowParts.year, nowParts.month - (safeMonths - 1), 1, 0, 0, 0) -
      IST_OFFSET_MS
  );

  const [currencySymbol, breakdown] = await Promise.all([
    getCafeCurrencySymbol(cafeId),
    buildWindowBreakdown(cafeId, startDateObj, null),
  ]);

  const bucketsMap = new Map();
  for (let i = safeMonths - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(nowParts.year, nowParts.month - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}`;
    bucketsMap.set(key, {
      key,
      label: `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(
        -2
      )}`,
      orders: 0,
      sales: 0,
    });
  }

  for (const order of breakdown.orders) {
    if (order.orderStatus === ORDER_STATUSES.CANCELLED) continue;
    const key = getISTMonthKey(order.createdAt);
    const bucket = bucketsMap.get(key);
    if (bucket) {
      bucket.orders += 1;
      bucket.sales = Number(
        (bucket.sales + Number(order.totalAmount)).toFixed(2)
      );
    }
  }

  return {
    period: "monthly",
    months: safeMonths,
    currencySymbol,
    summary: breakdown.summary,
    series: Array.from(bucketsMap.values()),
    paymentBreakdown: breakdown.paymentBreakdown,
    categorySales: breakdown.categorySales,
  };
}

export async function getTopProductsReport(
  cafeId,
  { days = 30, limit = 10 } = {}
) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const parsedDays = days === "all" ? null : Math.min(Math.max(Number(days) || 30, 1), 365);

  let createdAfter = null;
  if (parsedDays) {
    const todayRange = getISTDayRange();
    createdAfter = new Date(
      todayRange.start.getTime() - (parsedDays - 1) * 24 * 60 * 60 * 1000
    );
  }

  const [currencySymbol, items] = await Promise.all([
    getCafeCurrencySymbol(cafeId),
    prisma.orderItem.findMany({
      where: {
        order: {
          cafeId,
          orderStatus: { not: ORDER_STATUSES.CANCELLED },
          ...(createdAfter ? { createdAt: { gte: createdAfter } } : {}),
        },
      },
      select: {
        productId: true,
        productNameSnapshot: true,
        quantity: true,
        lineTotal: true,
        product: {
          select: {
            foodType: true,
            category: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const productMap = new Map();
  let totalUnitsSold = 0;
  let totalProductRevenue = 0;

  for (const item of items) {
    const key = item.productId || item.productNameSnapshot;
    const existing = productMap.get(key) || {
      productId: item.productId,
      name: item.productNameSnapshot,
      categoryName: item.product?.category?.name || "Menu Item",
      foodType: item.product?.foodType || "VEG",
      quantitySold: 0,
      orderCount: 0,
      revenue: 0,
    };

    existing.quantitySold += item.quantity;
    existing.orderCount += 1;
    existing.revenue = Number(
      (existing.revenue + Number(item.lineTotal)).toFixed(2)
    );
    productMap.set(key, existing);

    totalUnitsSold += item.quantity;
    totalProductRevenue += Number(item.lineTotal);
  }

  const topProducts = Array.from(productMap.values())
    .sort((a, b) =>
      b.quantitySold !== a.quantitySold
        ? b.quantitySold - a.quantitySold
        : b.revenue - a.revenue
    )
    .slice(0, safeLimit);

  return {
    days: parsedDays ?? "all",
    currencySymbol,
    totalUnitsSold,
    totalProductRevenue: Number(totalProductRevenue.toFixed(2)),
    topProducts,
  };
}

export async function getInitialReportsBundle(cafeId) {
  const [daily, weekly, monthly, topProducts] = await Promise.all([
    getDailyReport(cafeId),
    getWeeklyReport(cafeId, 7),
    getMonthlyReport(cafeId, 6),
    getTopProductsReport(cafeId, { days: 30, limit: 10 }),
  ]);

  return {
    daily,
    weekly,
    monthly,
    topProducts,
  };
}
