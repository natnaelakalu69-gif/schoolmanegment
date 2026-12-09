import { asc } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { createCustomer, deleteCustomer } from "@/app/pos/actions";
import { TableSearch } from "@/components/table-search";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const rows = await db.query.customers.findMany({
    with: { sales: { columns: { totalCents: true, status: true } } },
    orderBy: [asc(customers.name)],
  });

  return (
    <>
      <PageHeader title="Customers" description="Loyalty members and regular buyers" />

      <details className="group mb-6 rounded-2xl border border-emerald-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-emerald-700">
          <span>➕ Add a customer</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createCustomer} submitLabel="Add customer" pendingLabel="Adding…" tone="emerald">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Full name *">
                <input name="name" required className={inputClass} />
              </Field>
              <Field label="Phone">
                <input name="phone" className={inputClass} />
              </Field>
              <Field label="Email">
                <input type="email" name="email" className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </div>
      </details>

      <Card>
        <TableSearch placeholder="Search customers by name, phone, or email…" />
        {rows.length === 0 ? (
          <EmptyState>No customers yet. Add one above or create them at checkout.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Customer</th>
                  <th className={thClass}>Contact</th>
                  <th className={thClass}>Completed sales</th>
                  <th className={thClass}>Lifetime spend</th>
                  <th className={thClass}>Loyalty points</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((customer) => {
                  const completed = customer.sales.filter((s) => s.status === "completed");
                  const spend = completed.reduce((sum, s) => sum + s.totalCents, 0);
                  return (
                    <tr key={customer.id} className="hover:bg-slate-50">
                      <td className={`${tdClass} font-medium text-slate-900`}>{customer.name}</td>
                      <td className={tdClass}>
                        {customer.phone ?? "—"}
                        {customer.email && <div className="text-xs text-slate-500">{customer.email}</div>}
                      </td>
                      <td className={tdClass}>{completed.length}</td>
                      <td className={tdClass}>{formatMoney(spend)}</td>
                      <td className={tdClass}>
                        <Badge tone="violet">{customer.loyaltyPoints} pts</Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <ActionForm
                          action={deleteCustomer}
                          submitLabel="Delete"
                          pendingLabel="Deleting…"
                          tone="danger"
                          confirmMessage={`Delete ${customer.name}? Their past receipts will be kept as walk-in sales.`}
                          buttonClassName={buttonStyles("danger", "sm")}
                          className="flex justify-end"
                          resetOnSuccess={false}
                        >
                          <input type="hidden" name="id" value={customer.id} />
                        </ActionForm>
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
