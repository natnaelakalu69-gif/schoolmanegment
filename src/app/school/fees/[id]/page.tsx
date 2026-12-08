import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { feeInvoices, feePayments } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, LinkButton, PageHeader, StatCard, inputClass, tdClass, thClass } from "@/components/ui";
import { deleteInvoice, recordPayment } from "@/app/school/actions";
import { centsToInput, formatDate, formatDateTime, formatMoney, fullName, percentage, todayISO } from "@/lib/format";
import { FEE_METHOD_OPTIONS, INVOICE_STATE_META, invoiceState } from "@/lib/school-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function InvoiceDetailPage({ params }: Props) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const invoice = await db.query.feeInvoices.findFirst({
    where: eq(feeInvoices.id, id),
    with: {
      student: { with: { class: true } },
      payments: { orderBy: [desc(feePayments.id)] },
    },
  });
  if (!invoice) notFound();

  const today = todayISO();
  const balance = Math.max(0, invoice.amountCents - invoice.amountPaidCents);
  const state = invoiceState(invoice.amountCents, invoice.amountPaidCents, invoice.dueDate, today);
  const meta = INVOICE_STATE_META[state];

  return (
    <>
      <PageHeader
        title={invoice.title}
        description={`${fullName(invoice.student.firstName, invoice.student.lastName)} · ${invoice.student.studentCode} · ${invoice.student.class?.name ?? "Unassigned"}`}
        actions={
          <>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <LinkButton href="/school/fees" tone="neutral">
              ← All invoices
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Invoice amount" value={formatMoney(invoice.amountCents)} />
        <StatCard label="Paid" value={formatMoney(invoice.amountPaidCents)} hint={`${percentage(invoice.amountPaidCents, invoice.amountCents)}% collected`} accent="emerald" />
        <StatCard label="Balance" value={formatMoney(balance)} accent="amber" hint={balance > 0 ? "Due for payment" : "Settled"} />
        <StatCard label="Due date" value={formatDate(invoice.dueDate)} accent="rose" hint={state === "overdue" ? "Overdue" : "On schedule"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Record a payment" description="Payments cannot exceed the outstanding balance" className="xl:col-span-1">
          {balance <= 0 ? (
            <EmptyState>This invoice is fully paid. No further payments are needed.</EmptyState>
          ) : (
            <ActionForm action={recordPayment} submitLabel="Record payment" pendingLabel="Recording…" tone="emerald">
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <Field label="Amount *">
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={centsToInput(balance)}
                  required
                  defaultValue={centsToInput(balance)}
                  className={inputClass}
                />
              </Field>
              <Field label="Method">
                <select name="method" defaultValue="cash" className={inputClass}>
                  {FEE_METHOD_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Reference" hint="Receipt or transaction number (optional)">
                <input name="reference" className={inputClass} />
              </Field>
            </ActionForm>
          )}
        </Card>

        <Card title="Payment history" description="All payments made against this invoice" className="xl:col-span-2">
          {invoice.payments.length === 0 ? (
            <EmptyState>No payments recorded yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Date</th>
                    <th className={thClass}>Method</th>
                    <th className={thClass}>Reference</th>
                    <th className={thClass}>Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className={tdClass}>{formatDateTime(payment.paidAt)}</td>
                      <td className={tdClass}>
                        {FEE_METHOD_OPTIONS.find((m) => m.value === payment.method)?.label ?? payment.method}
                      </td>
                      <td className={`${tdClass} font-mono text-xs`}>{payment.reference ?? "—"}</td>
                      <td className={`${tdClass} font-semibold text-emerald-700`}>{formatMoney(payment.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-500">
              Need to cancel this invoice? Deleting it also removes its payment history.
            </p>
            <ActionForm
              action={deleteInvoice}
              submitLabel="Delete invoice"
              pendingLabel="Deleting…"
              tone="danger"
              confirmMessage="Delete this invoice and all of its payments? This cannot be undone."
              resetOnSuccess={false}
              className="flex"
            >
              <input type="hidden" name="id" value={invoice.id} />
            </ActionForm>
          </div>
        </Card>
      </div>

      <p className="mt-6 text-xs text-slate-400">
        Student profile:{" "}
        <Link href={`/school/students/${invoice.studentId}`} className="text-indigo-600 hover:underline">
          {fullName(invoice.student.firstName, invoice.student.lastName)}
        </Link>
      </p>
    </>
  );
}
