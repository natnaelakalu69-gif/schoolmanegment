"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, EmptyState, inputClass, tdClass, thClass } from "@/components/ui";
import { formatMoney } from "@/lib/format";

type ProductRow = {
  id: number;
  sku: string;
  name: string;
  emoji: string;
  priceCents: number;
  stock: number;
  taxable: boolean;
  active: boolean;
  lowStockThreshold: number;
  category: { name: string } | null;
};

export function ProductsCatalogue({ products }: { products: ProductRow[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "hidden" | "low">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      if (status === "active" && !product.active) return false;
      if (status === "hidden" && product.active) return false;
      if (status === "low" && !(product.active && product.stock <= product.lowStockThreshold)) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        (product.category?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, query, status]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products by name, SKU, or category…"
          className={`${inputClass} sm:max-w-sm`}
          aria-label="Search products"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={`${inputClass} sm:w-44`}>
          <option value="all">All products</option>
          <option value="active">Active only</option>
          <option value="hidden">Hidden only</option>
          <option value="low">Low / out of stock</option>
        </select>
        {(query || status !== "all") && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatus("all");
            }}
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Clear filters
          </button>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Showing {filtered.length} of {products.length} products
      </p>

      {filtered.length === 0 ? (
        <EmptyState>No products match your search.</EmptyState>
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
              {filtered.map((product) => {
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
    </div>
  );
}
