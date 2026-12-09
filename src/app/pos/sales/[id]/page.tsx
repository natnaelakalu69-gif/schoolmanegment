import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sales, saleItems } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, LinkButton, PageHeader, buttonStyles } from "@/components/ui";
import { PrintButton } from "@/app/pos/_components/print-button";
import { refundSale } from "@/app/pos/actions";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PAYMENT_METHODS, TAX_RATE } from "@/lib/pos-calc";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string; method?: string }>;
};

export default async function ReceiptPage({ params, searchParams }: Props) {
  const { id: rawId } = await params;
  const sp = await searchParams;
  const autoPrint = sp.print === "1";
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const sale = await db.query.sales.findFirst({
    where: eq(sales.id, id),
    with: {
      customer: true,
      items: { orderBy: [asc(saleItems.id)] },
    },
  });
  if (!sale) notFound();

  const methodLabel = PAYMENT_METHODS.find((m) => m.value === sale.paymentMethod)?.label ?? sale.paymentMethod;
  const isRefunded = sale.status !== "completed";

  return (
    <>
      <PageHeader
        title={`Receipt ${sale.receiptNumber}`}
        description={formatDateTime(sale.createdAt)}
        actions={
          <>
            <Badge tone={isRefunded ? "red" : "green"}>{sale.status}</Badge>
            <PrintButton autoPrint={autoPrint} />
            <LinkButton href="/pos/sales" tone="neutral">
              ← All sales
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <article className="receipt mx-auto w-full max-w-[302px] rounded-2xl border border-black bg-white p-6 font-mono text-sm font-bold text-black shadow-sm">
          <header className="text-center text-black">
            <p className="text-lg font-extrabold tracking-wide">CAMPUS STORE</p>
            <p className="text-xs font-bold">Point of Sale Receipt</p>
            <p className="mt-2 text-xs font-bold">{formatDateTime(sale.createdAt)}</p>
            <p className="text-xs font-bold">Receipt #{sale.receiptNumber}</p>
            {sale.fsNumber && <p className="text-xs font-bold">FS No: {sale.fsNumber}</p>}
            {sale.customer && <p className="text-xs font-bold">Customer: {sale.customer.name}</p>}
          </header>

          <div className="my-4 border-t border-dashed border-black" />

          <table className="w-full text-xs">
            <thead>
              <tr className="text-left">
                <th className="pb-1 font-bold">Item</th>
                <th className="pb-1 text-right font-bold">Qty</th>
                <th className="pb-1 text-right font-bold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-1 pr-2">
                    {item.productName}
                    {!item.taxable && <span className="text-black"> (non-tax)</span>}
                    <div className="text-[11px] text-black">
                      {item.quantity} × {formatMoney(item.unitPriceCents)}
                    </div>
                  </td>
                  <td className="py-1 text-right">{item.quantity}</td>
                  <td className="py-1 text-right">{formatMoney(item.lineTotalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="my-4 border-t border-dashed border-black" />

          <dl className="space-y-1 text-xs">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatMoney(sale.subtotalCents)}</dd>
            </div>
            {sale.discountCents > 0 && (
              <div className="flex justify-between">
                <dt>Discount</dt>
                <dd>−{formatMoney(sale.discountCents)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>Tax ({Math.round(TAX_RATE * 100)}%)</dt>
              <dd>{formatMoney(sale.taxCents)}</dd>
            </div>
            <div className="flex justify-between border-t border-black pt-2 text-base font-bold">
              <dt>TOTAL</dt>
              <dd>{formatMoney(sale.totalCents)}</dd>
            </div>
          </dl>

          <div className="mt-4 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Paid by</span>
              <span>{methodLabel}</span>
            </div>
            <div className="flex justify-between">
              <span>Tendered</span>
              <span>{formatMoney(sale.amountTenderedCents)}</span>
            </div>
            <div className="flex justify-between">
              <span>Change</span>
              <span>{formatMoney(sale.changeCents)}</span>
            </div>
          </div>

          <div className="my-4 border-t border-dashed border-black" />
          <p className="text-center text-xs">
            {isRefunded ? "*** REFUNDED ***" : "Thank you for shopping with us!"}
          </p>
          <div className="h-4 print:h-6" aria-hidden />
        </article>

        <div className="no-print space-y-6">
          <Card title="Sale summary" description="Internal details for this transaction">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wide text-black">Items sold</dt>
                <dd className="mt-1 font-bold text-slate-900">
                  {sale.items.reduce((sum, item) => sum + item.quantity, 0)}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-black">Total</dt>
                <dd className="mt-1 font-bold text-slate-900">{formatMoney(sale.totalCents)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-black">Customer</dt>
                <dd className="mt-1">
                  {sale.customer ? (
                    <span className="text-slate-900">{sale.customer.name}</span>
                  ) : (
                    <span className="text-black">Walk-in</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-black">FS No</dt>
                <dd className="mt-1 font-semibold text-slate-900">{sale.fsNumber ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-black">Status</dt>
                <dd className="mt-1">
                  <Badge tone={isRefunded ? "red" : "green"}>{sale.status}</Badge>
                </dd>
              </div>
            </dl>
            {sale.customer && (
              <p className="mt-4 text-xs text-black">
                <Link href="/pos/customers" className="text-emerald-700 hover:underline">
                  Manage customers
                </Link>
              </p>
            )}
          </Card>

          {!isRefunded && (
            <Card title="Refund this sale" description="Marks the sale as refunded, restores stock and reverses loyalty points.">
              <ActionForm
                action={refundSale}
                submitLabel="Refund sale"
                pendingLabel="Refunding…"
                tone="danger"
                confirmMessage="Refund this sale? Stock will be returned to inventory."
                resetOnSuccess={false}
                buttonClassName={buttonStyles("danger")}
              >
                <input type="hidden" name="id" value={sale.id} />
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
