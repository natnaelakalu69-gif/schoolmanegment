import { asc } from "drizzle-orm";
import { db } from "@/db";
import { productCategories, products } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState, Field, PageHeader, buttonStyles, inputClass } from "@/components/ui";
import { ProductFields } from "@/app/pos/_components/product-fields";
import { ProductsCatalogue } from "@/app/pos/products/products-catalogue";
import { createCategory, createProduct, deleteCategory } from "@/app/pos/actions";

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
          <span>+ Add a product</span>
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
            <ProductsCatalogue
              products={productRows.map((product) => ({
                id: product.id,
                sku: product.sku,
                name: product.name,
                emoji: product.emoji,
                priceCents: product.priceCents,
                stock: product.stock,
                taxable: product.taxable,
                active: product.active,
                lowStockThreshold: product.lowStockThreshold,
                category: product.category ? { name: product.category.name } : null,
              }))}
            />
          )}
        </Card>

        <Card title="Categories" description="Group products on the register">
          <ActionForm
            action={createCategory}
            submitLabel="Add category"
            pendingLabel="Adding…"
            tone="emerald"
            className="flex flex-wrap items-end gap-2"
          >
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
