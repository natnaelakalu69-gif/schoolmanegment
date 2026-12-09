import Link from "next/link";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { sales } from "@/db/schema";
import { Badge, Card, EmptyState, LinkButton, PageHeader, tdClass, thClass } from "@/components/ui";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/pos-calc";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const rows = await db.query.sales.findMany({
    with: { customer: true, items: { columns: { id: true, quantity: true } } },
    orderBy: [desc(sales.id)],
    limit: 200,
  });

  const completed = rows.filter((sale) => sale.status === "completed");
  const revenue = completed.reduce((sum, sale) => sum + sale.totalCents, 0);

  return (
    <>
      <PageHeader
        title="Sales & receipts"
        description={`Most recent ${rows.length} transactions · ${completed.length} completed · ${formatMoney(revenue)} revenue`}
        actions={<LinkButton href="/pos/terminal" tone="emerald">New sale</LinkButton>}
      />

      <Card>
        <TableSearch placeholder="Search sales by receipt, customer, payment, or status…" />
        {rows.length === 0 ? (
          <EmptyState>No sales yet. Make your first sale from the register.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Receipt</th>
                  <th className={thClass}>FS No</th>
                  <th className={thClass}>Date & time</th>
                  <th className={thClass}>Customer</th>
                  <th className={thClass}>Items</th>
                  <th className={thClass}>Payment</th>
                  <th className={thClass}>Total</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((sale) => {
                  const itemCount = sale.items.reduce((sum, item) => sum + item.quantity, 0);
                  const methodLabel = PAYMENT_METHODS.find((m) => m.value === sale.paymentMethod)?.label ?? sale.paymentMethod;
                  return (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className={`${tdClass} font-mono text-xs`}>{sale.receiptNumber}</td>
                      <td className={`${tdClass} font-mono text-xs`}>{sale.fsNumber ?? "—"}</td>
                      <td className={tdClass}>{formatDateTime(sale.createdAt)}</td>
                      <td className={tdClass}>{sale.customer?.name ?? <span className="text-slate-400">Walk-in</span>}</td>
                      <td className={tdClass}>{itemCount}</td>
                      <td className={tdClass}>{methodLabel}</td>
                      <td className={`${tdClass} font-semibold text-slate-900`}>{formatMoney(sale.totalCents)}</td>
                      <td className={tdClass}>
                        <Badge tone={sale.status === "completed" ? "green" : "red"}>{sale.status}</Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <Link href={`/pos/sales/${sale.id}`} className="font-medium text-emerald-700 hover:underline">
                          View receipt →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
