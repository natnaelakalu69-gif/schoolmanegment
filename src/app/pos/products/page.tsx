import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { productCategories, products } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { ProductFields } from "@/app/pos/_components/product-fields";
import { createCategory, createProduct, deleteCategory } from "@/app/pos/actions";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const [productRows, categoryRows] = await Promise.all([
    db.query.products.findMany({
      with: { category: true },
      orderBy: [asc(products.name)],
    }),
    db.select().from(productCategories).orderBy(asc(productCategories.name)),
  ]);

  const lowCount = productRows.filter((p) => p.active && p.stock <= p.lowStockThreshold).length;

  return (
    <>
      <PageHeader
        title="Products & stock"
        description={`${productRows.length} products · ${lowCount} need restocking`}
      />

      <details className="group mb-6 rounded-2xl border border-emerald-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-emerald-700">
          <span>➕ Add a product</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createProduct} submitLabel="Add product" pendingLabel="Adding…" tone="emerald">
            <ProductFields categories={categoryRows} includeStock />
          </ActionForm>
        </div>
      </details>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Catalogue" className="xl:col-span-2">
          {productRows.length === 0 ? (
            <EmptyState>No products yet. Add your first product above.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Product</th>
                    <th className={thClass}>Category</th>
                    <th className={thClass}>Price</th>
                    <th className={thClass}>Stock</th>
                    <th className={thClass}>Status</th>
                    <th className={thClass}></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productRows.map((product) => {
                    const low = product.stock <= product.lowStockThreshold;
                    return (
                      <tr key={product.id} className="hover:bg-slate-50">
                        <td className={tdClass}>
                          <Link href={`/pos/products/${product.id}`} className="flex items-center gap-3 hover:underline">
                            <span className="text-xl" aria-hidden>
                              {product.emoji}
                            </span>
                            <span>
                              <span className="block font-medium text-slate-900">{product.name}</span>
                              <span className="block font-mono text-xs text-slate-500">{product.sku}</span>
                            </span>
                          </Link>
                        </td>
                        <td className={tdClass}>{product.category?.name ?? "—"}</td>
                        <td className={tdClass}>
                          {formatMoney(product.priceCents)}
                          {!product.taxable && <span className="ml-1 text-xs text-slate-400">no tax</span>}
                        </td>
                        <td className={tdClass}>
                          <Badge tone={product.stock === 0 ? "red" : low ? "amber" : "green"}>{product.stock}</Badge>
                        </td>
                        <td className={tdClass}>
                          <Badge tone={product.active ? "blue" : "neutral"}>{product.active ? "Active" : "Hidden"}</Badge>
                        </td>
                        <td className={`${tdClass} text-right`}>
                          <Link href={`/pos/products/${product.id}`} className="font-medium text-emerald-700 hover:underline">
                            Edit →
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

        <Card title="Categories" description="Group products on the register">
          <ActionForm action={createCategory} submitLabel="Add category" pendingLabel="Adding…" tone="emerald" className="flex flex-wrap items-end gap-2">
            <Field label="New category" className="flex-1">
              <input name="name" required placeholder="e.g. Toys" className={inputClass} />
            </Field>
          </ActionForm>

          <ul className="mt-5 divide-y divide-slate-100">
            {categoryRows.length === 0 && <li className="py-3 text-sm text-slate-400">No categories yet.</li>}
            {categoryRows.map((category) => (
              <li key={category.id} className="flex items-center justify-between py-2.5">
                <span className="text-sm font-medium text-slate-800">{category.name}</span>
                <ActionForm
                  action={deleteCategory}
                  submitLabel="Remove"
                  pendingLabel="…"
                  tone="danger"
                  confirmMessage={`Remove category "${category.name}"? Its products stay in the catalogue.`}
                  buttonClassName={buttonStyles("danger", "sm")}
                  className="inline-flex"
                  resetOnSuccess={false}
                >
                  <input type="hidden" name="id" value={category.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
