import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, feeInvoices, students } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, StatCard, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { createFeeInvoices, deleteInvoice } from "@/app/school/actions";
import { formatDate, formatMoney, fullName, percentage, todayISO } from "@/lib/format";
import { INVOICE_STATE_META, invoiceState } from "@/lib/school-config";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

export default async function FeesPage() {
  const today = todayISO();

  const [invoices, classOptions, studentOptions] = await Promise.all([
    db.query.feeInvoices.findMany({
      with: { student: { with: { class: true } } },
      orderBy: [desc(feeInvoices.id)],
      limit: 300,
    }),
    db.select({ id: classes.id, name: classes.name }).from(classes).orderBy(asc(classes.name)),
    db
      .select({ id: students.id, firstName: students.firstName, lastName: students.lastName, code: students.studentCode })
      .from(students)
      .where(eq(students.status, "active"))
      .orderBy(asc(students.lastName), asc(students.firstName)),
  ]);

  const billed = invoices.reduce((sum, inv) => sum + inv.amountCents, 0);
  const collected = invoices.reduce((sum, inv) => sum + inv.amountPaidCents, 0);
  const outstanding = billed - collected;
  const overdueCount = invoices.filter(
    (inv) => invoiceState(inv.amountCents, inv.amountPaidCents, inv.dueDate, today) === "overdue",
  ).length;

  return (
    <>
      <PageHeader title="Fees & payments" description="Invoice students or whole classes, then record payments" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Billed" value={formatMoney(billed)} hint={`${invoices.length} invoice(s)`} />
        <StatCard label="Collected" value={formatMoney(collected)} hint={`${percentage(collected, billed)}% of billed`} accent="emerald" />
        <StatCard label="Outstanding" value={formatMoney(outstanding)} hint="Still to collect" accent="amber" />
        <StatCard label="Overdue invoices" value={overdueCount} hint="Past due date with a balance" accent="rose" />
      </div>

      <details className="group mt-6 mb-6 rounded-2xl border border-indigo-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-indigo-700">
          <span>🧾 Create fee invoice</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createFeeInvoices} submitLabel="Create invoice(s)" pendingLabel="Creating…">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Title *">
                <input name="title" required defaultValue="Tuition — Term 2" className={inputClass} />
              </Field>
              <Field label="Amount *">
                <input name="amount" type="number" step="0.01" min="0.01" required placeholder="450.00" className={inputClass} />
              </Field>
              <Field label="Due date *">
                <input type="date" name="dueDate" required defaultValue={today} className={inputClass} />
              </Field>
              <Field label="Apply to whole class" hint="Used when no single student is chosen">
                <select name="classId" defaultValue="" className={inputClass}>
                  <option value="">— Choose a class —</option>
                  {classOptions.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Or a single student" hint="Overrides the class selection">
                <select name="studentId" defaultValue="" className={inputClass}>
                  <option value="">— Whole class —</option>
                  {studentOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {fullName(s.firstName, s.lastName)} ({s.code})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </ActionForm>
        </div>
      </details>

      <Card title="Invoices" description="Most recent 300 invoices">
        <TableSearch placeholder="Search invoices by title, student, class, or status…" />
        {invoices.length === 0 ? (
          <EmptyState>No invoices yet. Create one above.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Invoice</th>
                  <th className={thClass}>Student</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Due</th>
                  <th className={thClass}>Amount</th>
                  <th className={thClass}>Balance</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const state = invoiceState(inv.amountCents, inv.amountPaidCents, inv.dueDate, today);
                  const meta = INVOICE_STATE_META[state];
                  const balance = Math.max(0, inv.amountCents - inv.amountPaidCents);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className={`${tdClass} font-medium text-slate-900`}>
                        <Link href={`/school/fees/${inv.id}`} className="hover:text-indigo-700 hover:underline">
                          {inv.title}
                        </Link>
                      </td>
                      <td className={tdClass}>{fullName(inv.student.firstName, inv.student.lastName)}</td>
                      <td className={tdClass}>{inv.student.class?.name ?? "—"}</td>
                      <td className={tdClass}>{formatDate(inv.dueDate)}</td>
                      <td className={tdClass}>{formatMoney(inv.amountCents)}</td>
                      <td className={tdClass}>{formatMoney(balance)}</td>
                      <td className={tdClass}>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <div className="flex items-center justify-end gap-2">
                          <Link href={`/school/fees/${inv.id}`} className={buttonStyles("neutral", "sm")}>
                            Record payment
                          </Link>
                        </div>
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
