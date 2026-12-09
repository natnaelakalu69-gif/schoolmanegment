"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { customers, productCategories, products, saleItems, sales, stockMovements } from "@/db/schema";
import { AppError, type ActionResult, errorResult, getCheckbox, getInt, getMoneyCents, getString } from "@/lib/form";
import { calculateTotals, isPaymentMethod, LOYALTY_CENTS_PER_POINT, type PaymentMethod } from "@/lib/pos-calc";

function refresh() {
  revalidatePath("/pos", "layout");
}

function requireId(formData: FormData, key: string, label: string): number {
  const id = getInt(formData, key);
  if (!id || id <= 0) throw new AppError(`Missing ${label} reference.`);
  return id;
}

function generateSku(): string {
  return `SKU-${Date.now().toString(36).toUpperCase()}`;
}

function generateReceiptNumber(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `R${stamp}${random}`;
}

function normalizeFsNumber(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^\d+$/.test(trimmed)) return trimmed.padStart(10, "0").slice(-10);
  return trimmed.slice(0, 40);
}

const STOCK_REASONS = ["restock", "adjustment", "waste"] as const;

function readProduct(formData: FormData) {
  const name = getString(formData, "name");
  if (!name) throw new AppError("Product name is required.");

  const priceCents = getMoneyCents(formData, "price");
  if (priceCents === null || priceCents < 0) throw new AppError("Enter a valid selling price.");

  const costCents = getMoneyCents(formData, "cost") ?? 0;
  if (costCents < 0) throw new AppError("Cost price cannot be negative.");

  const lowStockThreshold = getInt(formData, "lowStockThreshold") ?? 5;
  if (lowStockThreshold < 0) throw new AppError("Low stock threshold cannot be negative.");

  return {
    sku: getString(formData, "sku").toUpperCase(),
    name,
    emoji: getString(formData, "emoji") || "🛒",
    categoryId: getInt(formData, "categoryId"),
    priceCents,
    costCents,
    lowStockThreshold,
    taxable: getCheckbox(formData, "taxable"),
    active: getCheckbox(formData, "active"),
  };
}

// ---------------------------------------------------------------
// Products & categories
// ---------------------------------------------------------------
export async function createProduct(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const fields = readProduct(formData);
    const stock = getInt(formData, "stock") ?? 0;
    if (stock < 0) throw new AppError("Opening stock cannot be negative.");
    const sku = fields.sku || generateSku();

    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(products)
        .values({ ...fields, sku, stock })
        .returning({ id: products.id });
      if (stock > 0) {
        await tx.insert(stockMovements).values({
          productId: created.id,
          change: stock,
          reason: "restock",
          note: "Opening stock",
        });
      }
    });

    refresh();
    return { ok: true, message: `Product "${fields.name}" created.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function updateProduct(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "id", "product");
    const fields = readProduct(formData);
    if (!fields.sku) throw new AppError("SKU is required.");
    await db.update(products).set(fields).where(eq(products.id, id));
    refresh();
    return { ok: true, message: "Product updated." };
  } catch (error) {
    return errorResult(error);
  }
}

export async function adjustStock(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const productId = requireId(formData, "productId", "product");
    const change = getInt(formData, "change");
    if (change === null || change === 0) throw new AppError("Enter a non-zero quantity (use a minus sign to reduce).");

    const reason = getString(formData, "reason") || "restock";
    if (!(STOCK_REASONS as readonly string[]).includes(reason)) throw new AppError("Choose a valid reason.");
    const note = getString(formData, "note") || null;

    await db.transaction(async (tx) => {
      const updated = await tx
        .update(products)
        .set({ stock: sql`${products.stock} + ${change}` })
        .where(and(eq(products.id, productId), sql`${products.stock} + ${change} >= 0`))
        .returning({ id: products.id });
      if (updated.length === 0) {
        throw new AppError("Stock cannot go below zero, or the product no longer exists.");
      }
      await tx.insert(stockMovements).values({ productId, change, reason, note });
    });

    refresh();
    return { ok: true, message: `Stock ${change > 0 ? "increased" : "reduced"} by ${Math.abs(change)}.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteProduct(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "id", "product");
    await db.delete(products).where(eq(products.id, id));
    refresh();
  } catch (error) {
    return errorResult(error);
  }
  redirect("/pos/products");
}

export async function createCategory(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const name = getString(formData, "name");
    if (!name) throw new AppError("Category name is required.");
    await db.insert(productCategories).values({ name });
    refresh();
    return { ok: true, message: `Category "${name}" added.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteCategory(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "id", "category");
    await db.delete(productCategories).where(eq(productCategories.id, id));
    refresh();
    return { ok: true, message: "Category removed. Its products are now uncategorised." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Customers
// ---------------------------------------------------------------
export async function createCustomer(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const name = getString(formData, "name");
    if (!name) throw new AppError("Customer name is required.");
    await db.insert(customers).values({
      name,
      phone: getString(formData, "phone") || null,
      email: getString(formData, "email") || null,
    });
    refresh();
    return { ok: true, message: `Customer ${name} added.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteCustomer(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "id", "customer");
    await db.delete(customers).where(eq(customers.id, id));
    refresh();
    return { ok: true, message: "Customer removed. Past sales are kept as walk-in." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Checkout and refunds
// ---------------------------------------------------------------
export type CheckoutInput = {
  items: { productId: number; quantity: number }[];
  customerId: number | null;
  discountCents: number;
  paymentMethod: PaymentMethod;
  amountTenderedCents: number;
  receiptNumber?: string;
  fsNumber?: string;
};

export type CheckoutResult = { saleId: number; receiptNumber: string };

/**
 * Creates a sale atomically: prices are re-read from the database, stock is
 * decremented with a guard so it can never go negative, and a receipt is written.
 */
export async function checkoutSale(input: CheckoutInput): Promise<ActionResult<CheckoutResult>> {
  try {
    if (!input || !Array.isArray(input.items) || input.items.length === 0) {
      throw new AppError("Add at least one item to the cart.");
    }
    if (!isPaymentMethod(String(input.paymentMethod))) throw new AppError("Choose a valid payment method.");

    const quantities = new Map<number, number>();
    for (const item of input.items) {
      const productId = Math.trunc(Number(item.productId));
      const quantity = Math.trunc(Number(item.quantity));
      if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0) {
        throw new AppError("The cart contains an invalid item.");
      }
      quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
    }
    const requestedDiscount = Math.max(0, Math.round(Number(input.discountCents) || 0));
    const productIds = [...quantities.keys()];

    const result = await db.transaction(async (tx) => {
      const rows = await tx.select().from(products).where(inArray(products.id, productIds));
      if (rows.length !== productIds.length) {
        throw new AppError("One or more products are no longer available. Please refresh the register.");
      }

      for (const row of rows) {
        if (!row.active) throw new AppError(`"${row.name}" is no longer for sale.`);
        const quantity = quantities.get(row.id) ?? 0;
        if (row.stock < quantity) throw new AppError(`Only ${row.stock} of "${row.name}" left in stock.`);
      }

      const lines = rows.map((row) => ({ product: row, quantity: quantities.get(row.id) ?? 0 }));
      const totals = calculateTotals(
        lines.map((line) => ({
          unitPriceCents: line.product.priceCents,
          quantity: line.quantity,
          taxable: line.product.taxable,
        })),
        requestedDiscount,
      );

      let customerId: number | null = null;
      if (input.customerId) {
        const [customer] = await tx
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.id, input.customerId));
        if (!customer) throw new AppError("The selected customer no longer exists.");
        customerId = customer.id;
      }

      let tenderedCents = totals.totalCents;
      if (input.paymentMethod === "cash") {
        tenderedCents = Math.round(Number(input.amountTenderedCents) || 0);
        if (tenderedCents < totals.totalCents) throw new AppError("Cash received is less than the total due.");
      }

      const receiptNumber = (input.receiptNumber ?? "").trim().slice(0, 40) || generateReceiptNumber();
      const manualFs = normalizeFsNumber(input.fsNumber ?? "");
      const [lastFsSale] = await tx
        .select({ fsNumber: sales.fsNumber })
        .from(sales)
        .where(sql`${sales.fsNumber} ~ '^[0-9]{1,10}$'`)
        .orderBy(sql`CAST(${sales.fsNumber} AS BIGINT) DESC`)
        .limit(1);
      const lastFs = Number.parseInt(lastFsSale?.fsNumber ?? "0", 10);
      const nextFs = String(lastFs + 1).padStart(10, "0");
      const fsNumber = manualFs || nextFs;

      const [sale] = await tx
        .insert(sales)
        .values({
          receiptNumber,
          fsNumber,
          customerId,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          paymentMethod: input.paymentMethod,
          amountTenderedCents: tenderedCents,
          changeCents: tenderedCents - totals.totalCents,
          status: "completed",
        })
        .returning({ id: sales.id });

      await tx.insert(saleItems).values(
        lines.map((line) => ({
          saleId: sale.id,
          productId: line.product.id,
          productName: line.product.name,
          unitPriceCents: line.product.priceCents,
          quantity: line.quantity,
          taxable: line.product.taxable,
          lineTotalCents: line.product.priceCents * line.quantity,
        })),
      );

      for (const line of lines) {
        const updated = await tx
          .update(products)
          .set({ stock: sql`${products.stock} - ${line.quantity}` })
          .where(and(eq(products.id, line.product.id), gte(products.stock, line.quantity)))
          .returning({ id: products.id });
        if (updated.length === 0) {
          throw new AppError(`"${line.product.name}" just sold out. Please update your cart.`);
        }
      }

      await tx.insert(stockMovements).values(
        lines.map((line) => ({
          productId: line.product.id,
          change: -line.quantity,
          reason: "sale",
          note: receiptNumber,
        })),
      );

      if (customerId) {
        const points = Math.floor(totals.totalCents / LOYALTY_CENTS_PER_POINT);
        if (points > 0) {
          await tx
            .update(customers)
            .set({ loyaltyPoints: sql`${customers.loyaltyPoints} + ${points}` })
            .where(eq(customers.id, customerId));
        }
      }

      return { saleId: sale.id, receiptNumber };
    });

    refresh();
    return { ok: true, message: "Sale completed.", data: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.toLowerCase().includes("duplicate") || message.toLowerCase().includes("unique")) {
      return errorResult<CheckoutResult>(new AppError("That receipt or FS number is already used. Choose a different one."));
    }
    return errorResult<CheckoutResult>(error);
  }
}

export async function refundSale(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const saleId = requireId(formData, "id", "sale");

    await db.transaction(async (tx) => {
      const [sale] = await tx.select().from(sales).where(eq(sales.id, saleId));
      if (!sale) throw new AppError("Sale not found.");
      if (sale.status !== "completed") throw new AppError("Only completed sales can be refunded.");

      const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));

      await tx.update(sales).set({ status: "refunded" }).where(eq(sales.id, saleId));

      for (const item of items) {
        if (!item.productId) continue;
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId));
        await tx.insert(stockMovements).values({
          productId: item.productId,
          change: item.quantity,
          reason: "refund",
          note: sale.receiptNumber,
        });
      }

      if (sale.customerId) {
        const points = Math.floor(sale.totalCents / LOYALTY_CENTS_PER_POINT);
        if (points > 0) {
          await tx
            .update(customers)
            .set({ loyaltyPoints: sql`greatest(${customers.loyaltyPoints} - ${points}, 0)` })
            .where(eq(customers.id, sale.customerId));
        }
      }
    });

    refresh();
    return { ok: true, message: "Sale refunded and stock restored." };
  } catch (error) {
    return errorResult(error);
  }
}
