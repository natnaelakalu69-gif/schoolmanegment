import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { saleItems, sales } from "@/db/schema";
import { Card, EmptyState, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { formatDate, formatMoney, isISODate, toISODate } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/pos-calc";

export const dynamic = "force-dynamic";

function parseRange(searchParams: { from?: string; to?: string }) {
  const today = new Date();
  const defaultFrom = new Date(today);
  defaultFrom.setDate(defaultFrom.getDate() - 29);

  const from = isISODate(searchParams.from) ? searchParams.from : toISODate(defaultFrom);
  const to = isISODate(searchParams.to) ? searchParams.to : toISODate(today);
  return from <= to ? { from, to } : { from: to, to: from };
}

function startOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 Sun
  const diff = (day === 0 ? -6 : 1) - day; // Monday start
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default async function PosReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const { from, to } = parseRange(params);

  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T23:59:59.999`);

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const fiveYearsAgo = new Date(now.getFullYear() - 4, 0, 1);

  const [rows, topProducts, paymentRows, allCompleted] = await Promise.all([
    db.query.sales.findMany({
      where: and(gte(sales.createdAt, fromDate), lte(sales.createdAt, toDate)),
      with: { customer: true, items: { columns: { quantity: true } } },
      orderBy: [desc(sales.createdAt)],
    }),
    db
      .select({
        name: saleItems.productName,
        qty: sql<number>`coalesce(sum(${saleItems.quantity}), 0)::int`,
        revenue: sql<number>`coalesce(sum(${saleItems.lineTotalCents}), 0)::int`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(
        and(
          eq(sales.status, "completed"),
          gte(sales.createdAt, fromDate),
          lte(sales.createdAt, toDate),
        ),
      )
      .groupBy(saleItems.productName)
      .orderBy(sql`sum(${saleItems.lineTotalCents}) desc`)
      .limit(8),
    db
      .select({
        method: sales.paymentMethod,
        count: sql<number>`count(*)::int`,
        total: sql<number>`coalesce(sum(${sales.totalCents}), 0)::int`,
      })
      .from(sales)
      .where(
        and(
          eq(sales.status, "completed"),
          gte(sales.createdAt, fromDate),
          lte(sales.createdAt, toDate),
        ),
      )
      .groupBy(sales.paymentMethod)
      .orderBy(sql`sum(${sales.totalCents}) desc`),
    db
      .select({ createdAt: sales.createdAt, total: sales.totalCents })
      .from(sales)
      .where(and(eq(sales.status, "completed"), gte(sales.createdAt, fiveYearsAgo))),
  ]);

  const completed = rows.filter((s) => s.status === "completed");
  const refunded = rows.filter((s) => s.status === "refunded");
  const grossRevenue = completed.reduce((sum, s) => sum + s.totalCents, 0);
  const refundedAmount = refunded.reduce((sum, s) => sum + s.totalCents, 0);
  const itemsSold = completed.reduce(
    (sum, s) => sum + s.items.reduce((n, i) => n + i.quantity, 0),
    0,
  );
  const averageBasket = completed.length > 0 ? Math.round(grossRevenue / completed.length) : 0;

  // Period summaries (daily/weekly/monthly/yearly) from completed sales
  const todayKey = toISODate(todayStart);
  const thisWeekStart = startOfWeek(todayStart);
  const thisMonthKey = monthKey(todayStart);
  const thisYear = todayStart.getFullYear();

  let todayTotal = 0;
  let todayCount = 0;
  let weekTotal = 0;
  let weekCount = 0;
  let monthTotal = 0;
  let monthCount = 0;
  let yearTotal = 0;
  let yearCount = 0;

  const dailyMap = new Map<string, { date: string; count: number; total: number }>();
  const weeklyMap = new Map<string, { weekStart: string; count: number; total: number }>();
  const monthlyMap = new Map<string, { month: string; count: number; total: number }>();
  const yearlyMap = new Map<string, { year: string; count: number; total: number }>();

  for (const row of allCompleted) {
    const d = new Date(row.createdAt);
    const dayKey = toISODate(d);
    const wkStart = startOfWeek(d);
    const wkKey = toISODate(wkStart);
    const mKey = monthKey(d);
    const yKey = String(d.getFullYear());

    const day = dailyMap.get(dayKey) ?? { date: dayKey, count: 0, total: 0 };
    day.count += 1;
    day.total += row.total;
    dailyMap.set(dayKey, day);

    const wk = weeklyMap.get(wkKey) ?? { weekStart: wkKey, count: 0, total: 0 };
    wk.count += 1;
    wk.total += row.total;
    weeklyMap.set(wkKey, wk);

    const mo = monthlyMap.get(mKey) ?? { month: mKey, count: 0, total: 0 };
    mo.count += 1;
    mo.total += row.total;
    monthlyMap.set(mKey, mo);

    const yr = yearlyMap.get(yKey) ?? { year: yKey, count: 0, total: 0 };
    yr.count += 1;
    yr.total += row.total;
    yearlyMap.set(yKey, yr);

    if (dayKey === todayKey) { todayTotal += row.total; todayCount += 1; }
    if (d >= thisWeekStart) { weekTotal += row.total; weekCount += 1; }
    if (mKey === thisMonthKey) { monthTotal += row.total; monthCount += 1; }
    if (d.getFullYear() === thisYear) { yearTotal += row.total; yearCount += 1; }
  }

  const dailySummary = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const weeklySummary = Array.from(weeklyMap.values()).sort((a, b) => b.weekStart.localeCompare(a.weekStart)).slice(0, 8);
  const monthlySummary = Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12);
  const yearlySummary = Array.from(yearlyMap.values()).sort((a, b) => b.year.localeCompare(a.year));

  // Daily breakdown for selected range (completed only)
  const dayMap = new Map<string, { date: string; count: number; total: number }>();
  for (const sale of completed) {
    const key = toISODate(new Date(sale.createdAt));
    const entry = dayMap.get(key) ?? { date: key, count: 0, total: 0 };
    entry.count += 1;
    entry.total += sale.totalCents;
    dayMap.set(key, entry);
  }
  const daily = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  const methodLabel = (value: string) => PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;

  return (
    <>
      <PageHeader title="Sales report" description={`Performance summary from ${formatDate(from)} to ${formatDate(to)}`} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Today" value={formatMoney(todayTotal)} hint={`${todayCount} completed sale(s)`} accent="emerald" />
        <StatCard label="This week" value={formatMoney(weekTotal)} hint={`${weekCount} completed sale(s)`} accent="sky" />
        <StatCard label="This month" value={formatMoney(monthTotal)} hint={`${monthCount} completed sale(s)`} accent="amber" />
        <StatCard label="This year" value={formatMoney(yearTotal)} hint={`${yearCount} completed sale(s)`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Daily sales summary" description="Last 7 days (completed sales)">
          {dailySummary.length === 0 ? <EmptyState>No completed sales yet.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Day</th><th className={thClass}>Sales</th><th className={thClass}>Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {dailySummary.map((row) => (
                    <tr key={row.date} className={row.date === todayKey ? "bg-emerald-50/50" : undefined}>
                      <td className={tdClass}>{formatDate(row.date)}{row.date === todayKey ? <span className="ml-2 text-xs font-medium text-emerald-700">(Today)</span> : null}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Weekly sales summary" description="Last 8 weeks (Mon–Sun, completed sales)">
          {weeklySummary.length === 0 ? <EmptyState>No completed sales yet.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Week starting</th><th className={thClass}>Sales</th><th className={thClass}>Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {weeklySummary.map((row) => (
                    <tr key={row.weekStart} className={row.weekStart === toISODate(thisWeekStart) ? "bg-emerald-50/50" : undefined}>
                      <td className={tdClass}>{formatDate(row.weekStart)}{row.weekStart === toISODate(thisWeekStart) ? <span className="ml-2 text-xs font-medium text-emerald-700">(This week)</span> : null}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Monthly sales summary" description="Last 12 months (completed sales)">
          {monthlySummary.length === 0 ? <EmptyState>No completed sales yet.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Month</th><th className={thClass}>Sales</th><th className={thClass}>Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlySummary.map((row) => (
                    <tr key={row.month} className={row.month === thisMonthKey ? "bg-emerald-50/50" : undefined}>
                      <td className={tdClass}>{monthLabel(row.month)}{row.month === thisMonthKey ? <span className="ml-2 text-xs font-medium text-emerald-700">(This month)</span> : null}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Yearly sales summary" description="Completed sales by year">
          {yearlySummary.length === 0 ? <EmptyState>No completed sales yet.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Year</th><th className={thClass}>Sales</th><th className={thClass}>Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {yearlySummary.map((row) => (
                    <tr key={row.year} className={row.year === String(thisYear) ? "bg-emerald-50/50" : undefined}>
                      <td className={tdClass}>{row.year}{row.year === String(thisYear) ? <span className="ml-2 text-xs font-medium text-emerald-700">(This year)</span> : null}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-8 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold text-slate-900">Custom date range report</h2>
        <p className="mt-1 text-sm text-slate-600">Filter detailed sales performance by a specific period.</p>
      </div>

      <Card className="mt-4 mb-6">
        <form className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">From</span>
            <input type="date" name="from" defaultValue={from} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">To</span>
            <input type="date" name="to" defaultValue={to} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200" />
          </label>
          <button type="submit" className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">Apply</button>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Gross revenue" value={formatMoney(grossRevenue)} hint="Completed sales" accent="emerald" />
        <StatCard label="Completed sales" value={completed.length} hint={`${itemsSold} item(s) sold`} />
        <StatCard label="Average basket" value={formatMoney(averageBasket)} hint="Per completed sale" accent="sky" />
        <StatCard label="Refunds" value={refunded.length} hint={formatMoney(refundedAmount)} accent="rose" />
        <StatCard label="Net revenue" value={formatMoney(grossRevenue - refundedAmount)} hint="Gross minus refunds" accent="amber" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Payment breakdown" description="Completed sales in the selected period">
          {paymentRows.length === 0 ? <EmptyState>No completed sales in this period.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Method</th><th className={thClass}>Sales</th><th className={thClass}>Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentRows.map((row) => (
                    <tr key={row.method}>
                      <td className={tdClass}>{methodLabel(row.method)}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Top products" description="By revenue (completed sales)">
          {topProducts.length === 0 ? <EmptyState>No completed sales in this period.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Product</th><th className={thClass}>Qty</th><th className={thClass}>Revenue</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {topProducts.map((row) => (
                    <tr key={row.name}>
                      <td className={`${tdClass} font-medium text-slate-900`}>{row.name}</td>
                      <td className={tdClass}>{row.qty}</td>
                      <td className={tdClass}>{formatMoney(row.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Daily breakdown (selected range)" description="Completed sales by day">
          {daily.length === 0 ? <EmptyState>No completed sales in this period.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead><tr><th className={thClass}>Date</th><th className={thClass}>Sales</th><th className={thClass}>Revenue</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {daily.map((row) => (
                    <tr key={row.date}>
                      <td className={tdClass}>{formatDate(row.date)}</td>
                      <td className={tdClass}>{row.count}</td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <p className="mt-4 text-xs text-slate-500">Showing {rows.length} transaction(s) in selected range ({completed.length} completed, {refunded.length} refunded).</p>
    </>
  );
}
