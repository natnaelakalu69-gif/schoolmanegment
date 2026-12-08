import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { saleItems, sales } from "@/db/schema";
import { Badge, Card, EmptyState, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { formatDate, formatMoney, isISODate, toISODate } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/pos-calc";

export const dynamic = "force-dynamic";

function parseRange(searchParams: { from?: string; to?: string }) {
  const today = new Date();
  const defaultFrom = new Date(today);
  defaultFrom.setDate(defaultFrom.getDate() - 29);

  const from = isISODate(searchParams.from) ? searchParams.from : toISODate(defaultFrom);
  const to = isISODate(searchParams.to) ? searchParams.to : toISODate(today);
  // Ensure from <= to
  return from <= to ? { from, to } : { from: to, to: from };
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

  const [rows, topProducts, paymentRows] = await Promise.all([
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

  // Daily breakdown (completed only)
  const dayMap = new Map<string, { date: string; count: number; total: number }>();
  for (const sale of completed) {
    const key = toISODate(new Date(sale.createdAt));
    const entry = dayMap.get(key) ?? { date: key, count: 0, total: 0 };
    entry.count += 1;
    entry.total += sale.totalCents;
    dayMap.set(key, entry);
  }
  const daily = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  const methodLabel = (value: string) =>
    PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;

  return (
    <>
      <PageHeader
        title="Sales report"
        description={`Performance summary from ${formatDate(from)} to ${formatDate(to)}`}
      />

      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">From</span>
            <input
              type="date"
              name="from"
              defaultValue={from}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">To</span>
            <input
              type="date"
              name="to"
              defaultValue={to}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </label>
          <button
            type="submit"
            className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Apply
          </button>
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
          {paymentRows.length === 0 ? (
            <EmptyState>No completed sales in this period.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Method</th>
                    <th className={thClass}>Sales</th>
                    <th className={thClass}>Total</th>
                  </tr>
                </thead>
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
          {topProducts.length === 0 ? (
            <EmptyState>No completed sales in this period.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Product</th>
                    <th className={thClass}>Qty</th>
                    <th className={thClass}>Revenue</th>
                  </tr>
                </thead>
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
        <Card title="Daily breakdown" description="Completed sales by day">
          {daily.length === 0 ? (
            <EmptyState>No completed sales in this period.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Date</th>
                    <th className={thClass}>Sales</th>
                    <th className={thClass}>Revenue</th>
                  </tr>
                </thead>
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

      <p className="mt-4 text-xs text-slate-500">
        Showing {rows.length} transaction(s) in range ({completed.length} completed, {refunded.length} refunded).
      </p>
    </>
  );
}
