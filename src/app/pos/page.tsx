import Link from "next/link";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { products, saleItems, sales } from "@/db/schema";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { formatDateTime, formatMoney, toISODate } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/pos-calc";

export const dynamic = "force-dynamic";

export default async function PosDashboardPage() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);
  const thirtyDaysAgo = new Date(startOfToday);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [weekSales, lowStock, topProducts, recentSales, productCount] = await Promise.all([
    db
      .select({ createdAt: sales.createdAt, total: sales.totalCents, status: sales.status })
      .from(sales)
      .where(gte(sales.createdAt, startOfWeek)),
    db
      .select()
      .from(products)
      .where(and(eq(products.active, true), sql`${products.stock} <= ${products.lowStockThreshold}`))
      .orderBy(asc(products.stock))
      .limit(8),
    db
      .select({
        name: saleItems.productName,
        qty: sql<number>`coalesce(sum(${saleItems.quantity}), 0)::int`,
        revenue: sql<number>`coalesce(sum(${saleItems.lineTotalCents}), 0)::int`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(and(eq(sales.status, "completed"), gte(sales.createdAt, thirtyDaysAgo)))
      .groupBy(saleItems.productName)
      .orderBy(sql`sum(${saleItems.lineTotalCents}) desc`)
      .limit(5),
    db.query.sales.findMany({
      with: { customer: true },
      orderBy: [desc(sales.id)],
      limit: 6,
    }),
    db.select({ id: products.id }).from(products).where(eq(products.active, true)),
  ]);

  const completed = weekSales.filter((row) => row.status === "completed");
  const todays = completed.filter((row) => new Date(row.createdAt) >= startOfToday);
  const todayRevenue = todays.reduce((sum, row) => sum + row.total, 0);
  const averageBasket = todays.length > 0 ? Math.round(todayRevenue / todays.length) : 0;

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(startOfWeek);
    date.setDate(startOfWeek.getDate() + index);
    return {
      key: toISODate(date),
      label: date.toLocaleDateString("en-US", { weekday: "short" }),
      total: 0,
    };
  });
  for (const row of completed) {
    const key = toISODate(new Date(row.createdAt));
    const day = days.find((d) => d.key === key);
    if (day) day.total += row.total;
  }
  const maxDay = Math.max(1, ...days.map((d) => d.total));
  const weekTotal = days.reduce((sum, d) => sum + d.total, 0);

  return (
    <>
      <PageHeader
        title="Store dashboard"
        description="Live view of today's trading, stock health and recent sales"
        actions={<LinkButton href="/pos/terminal" tone="emerald">Open register →</LinkButton>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Today's revenue" value={formatMoney(todayRevenue)} hint={`${todays.length} sale(s) today`} accent="emerald" />
        <StatCard label="Average basket" value={formatMoney(averageBasket)} hint="Per completed sale today" />
        <StatCard label="7-day revenue" value={formatMoney(weekTotal)} hint={`${completed.length} completed sales`} accent="sky" />
        <StatCard
          label="Low-stock items"
          value={lowStock.length}
          hint={`${productCount.length} active products`}
          accent="rose"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Revenue — last 7 days" description="Completed sales per day" className="xl:col-span-2">
          <div className="flex h-56 items-end gap-3">
            {days.map((day) => (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="text-xs font-medium text-slate-600">{day.total > 0 ? formatMoney(day.total) : ""}</span>
                <div
                  className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400 transition-all"
                  style={{ height: `${Math.max(3, (day.total / maxDay) * 100)}%` }}
                  title={`${day.label}: ${formatMoney(day.total)}`}
                />
                <span className="text-xs text-slate-500">{day.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Top sellers" description="Last 30 days, by revenue">
          {topProducts.length === 0 ? (
            <EmptyState>No sales in the last 30 days.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {topProducts.map((item, index) => (
                <li key={item.name} className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.qty} sold</p>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-slate-800">{formatMoney(item.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card
          title="Low stock"
          description="Active products at or below their alert level"
          actions={<LinkButton href="/pos/products" tone="neutral" size="sm">Manage stock</LinkButton>}
        >
          {lowStock.length === 0 ? (
            <EmptyState>All products are well stocked. 🎉</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lowStock.map((product) => (
                <li key={product.id} className="flex items-center justify-between py-2.5">
                  <Link href={`/pos/products/${product.id}`} className="flex items-center gap-3 hover:underline">
                    <span className="text-xl" aria-hidden>
                      {product.emoji}
                    </span>
                    <span className="text-sm font-medium text-slate-900">{product.name}</span>
                  </Link>
                  <Badge tone={product.stock === 0 ? "red" : "amber"}>
                    {product.stock === 0 ? "Out of stock" : `${product.stock} left`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Recent sales"
          description="Latest transactions"
          actions={<LinkButton href="/pos/sales" tone="neutral" size="sm">All sales</LinkButton>}
        >
          {recentSales.length === 0 ? (
            <EmptyState>No sales yet. Open the register to make your first sale.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Receipt</th>
                    <th className={thClass}>When</th>
                    <th className={thClass}>Total</th>
                    <th className={thClass}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSales.map((sale) => (
                    <tr key={sale.id}>
                      <td className={tdClass}>
                        <Link href={`/pos/sales/${sale.id}`} className="font-mono text-xs text-emerald-700 hover:underline">
                          {sale.receiptNumber}
                        </Link>
                      </td>
                      <td className={tdClass}>{formatDateTime(sale.createdAt)}</td>
                      <td className={tdClass}>{formatMoney(sale.totalCents)}</td>
                      <td className={tdClass}>
                        <Badge tone={sale.status === "completed" ? "green" : "red"}>{sale.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <p className="mt-6 text-xs text-slate-400">
        Payment methods accepted: {PAYMENT_METHODS.map((m) => m.label).join(", ")}.
      </p>
    </>
  );
}
