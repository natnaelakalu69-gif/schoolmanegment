import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { productCategories, products, stockMovements } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, LinkButton, PageHeader, StatCard, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { ProductFields } from "@/app/pos/_components/product-fields";
import { adjustStock, deleteProduct, updateProduct } from "@/app/pos/actions";
import { formatDateTime, formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

const REASON_LABELS: Record<string, string> = {
  sale: "Sale",
  refund: "Refund",
  restock: "Restock",
  adjustment: "Adjustment",
  waste: "Waste / damage",
};

type Props = { params: Promise<{ id: string }> };

export default async function ProductDetailPage({ params }: Props) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const product = await db.query.products.findFirst({
    where: eq(products.id, id),
    with: { category: true },
  });
  if (!product) notFound();

  const [categories, movements] = await Promise.all([
    db.select().from(productCategories).orderBy(asc(productCategories.name)),
    db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.productId, id))
      .orderBy(desc(stockMovements.id))
      .limit(50),
  ]);

  const margin =
    product.priceCents > 0 ? Math.round(((product.priceCents - product.costCents) / product.priceCents) * 100) : 0;
  const isLow = product.stock <= product.lowStockThreshold;

  return (
    <>
      <PageHeader
        title={`${product.emoji} ${product.name}`}
        description={`${product.sku}${product.category ? ` · ${product.category.name}` : ""}`}
        actions={
          <>
            <Badge tone={product.active ? "blue" : "neutral"}>{product.active ? "Active" : "Hidden"}</Badge>
            <LinkButton href="/pos/products" tone="neutral">
              ← All products
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Selling price" value={formatMoney(product.priceCents)} hint={product.taxable ? "Taxable" : "Non-taxable"} />
        <StatCard label="Cost price" value={formatMoney(product.costCents)} accent="sky" />
        <StatCard label="Gross margin" value={`${margin}%`} hint="Per unit" accent="emerald" />
        <StatCard
          label="In stock"
          value={product.stock}
          hint={isLow ? `Below alert level of ${product.lowStockThreshold}` : `Alert at ${product.lowStockThreshold}`}
          accent={isLow ? "rose" : "amber"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Edit product" description="Stock is changed separately, on the right">
            <ActionForm action={updateProduct} submitLabel="Save changes" pendingLabel="Saving…" tone="emerald" resetOnSuccess={false}>
              <input type="hidden" name="id" value={product.id} />
              <ProductFields
                categories={categories}
                defaults={{
                  sku: product.sku,
                  name: product.name,
                  emoji: product.emoji,
                  categoryId: product.categoryId,
                  priceCents: product.priceCents,
                  costCents: product.costCents,
                  lowStockThreshold: product.lowStockThreshold,
                  taxable: product.taxable,
                  active: product.active,
                }}
              />
            </ActionForm>
          </Card>

          <Card title="Stock movement history" description="Latest 50 changes, including sales and refunds">
            {movements.length === 0 ? (
              <EmptyState>No stock movements recorded.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100">
                  <thead>
                    <tr>
                      <th className={thClass}>When</th>
                      <th className={thClass}>Reason</th>
                      <th className={thClass}>Change</th>
                      <th className={thClass}>Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movements.map((movement) => (
                      <tr key={movement.id}>
                        <td className={tdClass}>{formatDateTime(movement.createdAt)}</td>
                        <td className={tdClass}>{REASON_LABELS[movement.reason] ?? movement.reason}</td>
                        <td className={`${tdClass} font-semibold ${movement.change < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                          {movement.change > 0 ? `+${movement.change}` : movement.change}
                        </td>
                        <td className={`${tdClass} font-mono text-xs`}>{movement.note ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Adjust stock" description="Add stock, record waste, or correct a count">
            <ActionForm action={adjustStock} submitLabel="Apply adjustment" pendingLabel="Applying…" tone="emerald">
              <input type="hidden" name="productId" value={product.id} />
              <Field label="Quantity change *" hint="Use a minus sign to reduce, e.g. -3">
                <input name="change" type="number" step="1" required placeholder="+12" className={inputClass} />
              </Field>
              <Field label="Reason">
                <select name="reason" defaultValue="restock" className={inputClass}>
                  <option value="restock">Restock (received goods)</option>
                  <option value="adjustment">Stock count correction</option>
                  <option value="waste">Waste / damaged</option>
                </select>
              </Field>
              <Field label="Note">
                <input name="note" placeholder="e.g. Delivery from supplier #44" className={inputClass} />
              </Field>
            </ActionForm>
          </Card>

          <Card title="Danger zone" description="Deleting removes the product from the catalogue. Past sales keep their receipts.">
            <ActionForm
              action={deleteProduct}
              submitLabel="Delete product"
              pendingLabel="Deleting…"
              tone="danger"
              confirmMessage={`Delete ${product.name}? This cannot be undone.`}
              buttonClassName={buttonStyles("danger")}
              resetOnSuccess={false}
            >
              <input type="hidden" name="id" value={product.id} />
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
