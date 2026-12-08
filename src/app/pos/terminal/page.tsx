import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { customers, productCategories, products } from "@/db/schema";
import { CartTerminal, type TerminalCategory, type TerminalCustomer, type TerminalProduct } from "@/app/pos/terminal/cart-terminal";

export const dynamic = "force-dynamic";

export default async function TerminalPage() {
  const [productRows, categoryRows, customerRows] = await Promise.all([
    db.query.products.findMany({
      where: eq(products.active, true),
      with: { category: true },
      orderBy: [asc(products.name)],
    }),
    db.select().from(productCategories).orderBy(asc(productCategories.name)),
    db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        loyaltyPoints: customers.loyaltyPoints,
      })
      .from(customers)
      .orderBy(asc(customers.name)),
  ]);

  const terminalProducts: TerminalProduct[] = productRows.map((product) => ({
    id: product.id,
    sku: product.sku,
    name: product.name,
    emoji: product.emoji,
    priceCents: product.priceCents,
    stock: product.stock,
    taxable: product.taxable,
    categoryId: product.categoryId,
    categoryName: product.category?.name ?? null,
    lowStockThreshold: product.lowStockThreshold,
  }));

  const terminalCategories: TerminalCategory[] = categoryRows.map((category) => ({
    id: category.id,
    name: category.name,
  }));

  const terminalCustomers: TerminalCustomer[] = customerRows;

  return (
    <CartTerminal products={terminalProducts} categories={terminalCategories} customers={terminalCustomers} />
  );
}
