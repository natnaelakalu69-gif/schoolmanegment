"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { checkoutSale } from "@/app/pos/actions";
import { EmptyState, inputClass, labelClass } from "@/components/ui";
import { centsToInput, formatMoney, parseMoneyInput } from "@/lib/format";
import { calculateTotals, PAYMENT_METHODS, type PaymentMethod, TAX_RATE } from "@/lib/pos-calc";

export type TerminalProduct = {
  id: number;
  sku: string;
  name: string;
  emoji: string;
  priceCents: number;
  stock: number;
  taxable: boolean;
  categoryId: number | null;
  categoryName: string | null;
  lowStockThreshold: number;
};

export type TerminalCategory = { id: number; name: string };

export type TerminalCustomer = {
  id: number;
  name: string;
  phone: string | null;
  loyaltyPoints: number;
};

type CartItem = { productId: number; quantity: number };
type HeldOrder = {
  id: string;
  label: string;
  createdAt: string;
  items: CartItem[];
  customerId: string;
  discountInput: string;
  method: PaymentMethod;
};

const QUICK_TENDER_CENTS = [500, 1000, 2000, 5000];
const HELD_ORDERS_KEY = "pos-held-orders";

export function CartTerminal({
  products,
  categories,
  customers,
}: {
  products: TerminalProduct[];
  categories: TerminalCategory[];
  customers: TerminalCustomer[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<number | "all">("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const [pastCarts, setPastCarts] = useState<CartItem[][]>([]);
  const [futureCarts, setFutureCarts] = useState<CartItem[][]>([]);
  const [customerId, setCustomerId] = useState("");
  const [discountInput, setDiscountInput] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [tenderedInput, setTenderedInput] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [fsNumber, setFsNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(HELD_ORDERS_KEY);
      return raw ? (JSON.parse(raw) as HeldOrder[]) : [];
    } catch {
      return [];
    }
  });

  function persistHeldOrders(next: HeldOrder[]) {
    setHeldOrders(next);
    try {
      localStorage.setItem(HELD_ORDERS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function applyCart(next: CartItem[]) {
    setPastCarts((past) => [...past, cartRef.current]);
    setFutureCarts([]);
    setCart(next);
  }

  function undoCart() {
    const current = cartRef.current;
    setPastCarts((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setFutureCarts((future) => [current, ...future]);
      setCart(previous);
      setError(null);
      return past.slice(0, -1);
    });
  }

  function redoCart() {
    const current = cartRef.current;
    setFutureCarts((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setPastCarts((past) => [...past, current]);
      setCart(next);
      setError(null);
      return future.slice(1);
    });
  }

  const productById = useMemo(() => new Map<number, TerminalProduct>(products.map((p) => [p.id, p])), [products]);

  const lines = cart.flatMap((item) => {
    const product = productById.get(item.productId);
    return product ? [{ product, quantity: item.quantity }] : [];
  });

  const discountCents = parseMoneyInput(discountInput);
  const totals = calculateTotals(
    lines.map((line) => ({
      unitPriceCents: line.product.priceCents,
      quantity: line.quantity,
      taxable: line.product.taxable,
    })),
    discountCents,
  );
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const tenderedCents = method === "cash" ? parseMoneyInput(tenderedInput) : totals.totalCents;
  const changeCents = Math.max(0, tenderedCents - totals.totalCents);
  const shortBy = method === "cash" ? Math.max(0, totals.totalCents - tenderedCents) : 0;
  const canCheckout = lines.length > 0 && shortBy === 0 && !isPending;

  const search = query.trim().toLowerCase();
  const visibleProducts = products.filter((product) => {
    if (categoryFilter !== "all" && product.categoryId !== categoryFilter) return false;
    if (!search) return true;
    return product.name.toLowerCase().includes(search) || product.sku.toLowerCase().includes(search);
  });

  function addProduct(product: TerminalProduct) {
    const current = cart.find((item) => item.productId === product.id)?.quantity ?? 0;
    if (product.stock <= 0) {
      setError(`${product.name} is out of stock.`);
      return;
    }
    if (current >= product.stock) {
      setError(`Only ${product.stock} × ${product.name} available.`);
      return;
    }
    setError(null);
    applyCart(
      current > 0
        ? cart.map((item) => (item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...cart, { productId: product.id, quantity: 1 }],
    );
  }

  function changeQuantity(productId: number, delta: number) {
    const product = productById.get(productId);
    const item = cart.find((entry) => entry.productId === productId);
    if (!product || !item) return;

    const next = item.quantity + delta;
    if (next <= 0) {
      applyCart(cart.filter((entry) => entry.productId !== productId));
      return;
    }
    if (next > product.stock) {
      setError(`Only ${product.stock} × ${product.name} available.`);
      return;
    }
    setError(null);
    applyCart(cart.map((entry) => (entry.productId === productId ? { ...entry, quantity: next } : entry)));
  }

  function removeLine(productId: number) {
    applyCart(cart.filter((entry) => entry.productId !== productId));
  }

  function clearSale() {
    if (cart.length > 0) {
      applyCart([]);
    } else {
      setCart([]);
    }
    setCustomerId("");
    setDiscountInput("");
    setTenderedInput("");
    setReceiptNumber("");
    setFsNumber("");
    setError(null);
  }

  function holdOrder() {
    if (lines.length === 0) {
      setError("Add items to the cart before holding an order.");
      return;
    }
    const customer = customers.find((c) => String(c.id) === customerId);
    const labelParts = [customer?.name ?? "Walk-in", `${itemCount} item${itemCount === 1 ? "" : "s"}`, formatMoney(totals.totalCents)];
    const order: HeldOrder = {
      id: `${new Date().getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      label: labelParts.join(" · "),
      createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      items: cart,
      customerId,
      discountInput,
      method,
    };
    persistHeldOrders([order, ...heldOrders]);
    clearSale();
  }

  function recallOrder(id: string) {
    const order = heldOrders.find((o) => o.id === id);
    if (!order) return;
    if (cart.length > 0) {
      setError("Clear or hold the current cart before recalling a held order.");
      return;
    }
    applyCart(order.items);
    setCustomerId(order.customerId);
    setDiscountInput(order.discountInput);
    setMethod(order.method);
    setTenderedInput("");
    setError(null);
    persistHeldOrders(heldOrders.filter((o) => o.id !== id));
  }

  function deleteHeldOrder(id: string) {
    persistHeldOrders(heldOrders.filter((o) => o.id !== id));
  }

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = query.trim().toLowerCase();
    if (!code) return;
    const exact = products.find((product) => product.sku.toLowerCase() === code);
    const match = exact ?? (visibleProducts.length === 1 ? visibleProducts[0] : undefined);
    if (match) {
      addProduct(match);
      setQuery("");
    } else {
      setError(`No product matches "${query.trim()}".`);
    }
  }

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable;
      if (typing) return;

      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undoCart();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redoCart();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cart, pastCarts, futureCarts]);

  function checkout() {
    if (!canCheckout) return;
    setError(null);
    startTransition(async () => {
      const result = await checkoutSale({
        items: cart,
        customerId: customerId ? Number(customerId) : null,
        discountCents,
        paymentMethod: method,
        amountTenderedCents: tenderedCents,
        receiptNumber: receiptNumber.trim() || undefined,
        fsNumber: fsNumber.trim() || undefined,
      });
      if (result.ok && result.data) {
        setCart([]);
        setPastCarts([]);
        setFutureCarts([]);
        setCustomerId("");
        setDiscountInput("");
        setTenderedInput("");
        setReceiptNumber("");
        setFsNumber("");
        setError(null);
        router.push(`/pos/sales/${result.data.saleId}?print=1&method=${encodeURIComponent(method)}`);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="min-w-0 space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Register</h1>
          <p className="text-sm text-slate-600">Tap products to add them. Type a SKU and press Enter to scan.</p>
        </div>

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKey}
          placeholder="Search by name or scan SKU, then press Enter…"
          className={`${inputClass} py-3 text-base`}
          autoFocus
        />

        <div className="flex flex-wrap gap-2">
          <CategoryChip active={categoryFilter === "all"} onClick={() => setCategoryFilter("all")}>
            All items
          </CategoryChip>
          {categories.map((category) => (
            <CategoryChip
              key={category.id}
              active={categoryFilter === category.id}
              onClick={() => setCategoryFilter(category.id)}
            >
              {category.name}
            </CategoryChip>
          ))}
        </div>

        {visibleProducts.length === 0 ? (
          <EmptyState>No products match your search.</EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
            {visibleProducts.map((product) => {
              const inCart = cart.find((item) => item.productId === product.id)?.quantity ?? 0;
              const outOfStock = product.stock <= 0;
              const lowStock = !outOfStock && product.stock <= product.lowStockThreshold;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addProduct(product)}
                  disabled={outOfStock}
                  className="group relative flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {inCart > 0 && (
                    <span className="absolute right-2 top-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
                      {inCart}
                    </span>
                  )}
                  <span className="text-3xl" aria-hidden>
                    {product.emoji}
                  </span>
                  <span className="line-clamp-2 text-sm font-medium text-slate-900">{product.name}</span>
                  <span className="text-xs text-slate-500">
                    {product.sku}
                    {product.categoryName ? ` · ${product.categoryName}` : ""}
                  </span>
                  <span className="mt-auto flex w-full items-end justify-between gap-2">
                    <span className="font-semibold text-emerald-700">{formatMoney(product.priceCents)}</span>
                    <span
                      className={`text-xs font-medium ${
                        outOfStock ? "text-rose-600" : lowStock ? "text-amber-600" : "text-slate-400"
                      }`}
                    >
                      {outOfStock ? "Out of stock" : `${product.stock} left`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Current sale</h2>
              <p className="text-xs text-slate-500">
                {itemCount} item{itemCount === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={undoCart}
                disabled={pastCarts.length === 0}
                title="Undo (Ctrl+Z)"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ? Undo
              </button>
              <button
                type="button"
                onClick={redoCart}
                disabled={futureCarts.length === 0}
                title="Redo (Ctrl+Y)"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ? Redo
              </button>
              {cart.length > 0 && (
                <button type="button" onClick={holdOrder} className="text-xs font-medium text-amber-700 hover:underline">
                  Hold order
                </button>
              )}
              {(cart.length > 0 || discountInput || tenderedInput || customerId) && (
                <button type="button" onClick={clearSale} className="text-xs font-medium text-rose-600 hover:underline">
                  Clear
                </button>
              )}
            </div>
          </div>

          <label className="mb-4 block">
            <span className={labelClass}>Customer</span>
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)} className={inputClass}>
              <option value="">Walk-in customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                  {customer.phone ? ` · ${customer.phone}` : ""} · {customer.loyaltyPoints} pts
                </option>
              ))}
            </select>
          </label>

          <div className="max-h-72 overflow-y-auto border-y border-slate-100">
            {lines.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Cart is empty. Tap a product to add it.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {lines.map(({ product, quantity }) => (
                  <li key={product.id} className="flex items-center gap-3 py-3">
                    <span className="text-2xl" aria-hidden>
                      {product.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{product.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatMoney(product.priceCents)} each{product.taxable ? "" : " · no tax"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeQuantity(product.id, -1)}
                        aria-label={`Decrease ${product.name}`}
                        className="h-7 w-7 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-sm font-semibold">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(product.id, 1)}
                        aria-label={`Increase ${product.name}`}
                        className="h-7 w-7 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200"
                      >
                        +
                      </button>
                    </div>
                    <p className="w-20 text-right text-sm font-semibold text-slate-900">
                      {formatMoney(product.priceCents * quantity)}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeLine(product.id)}
                      aria-label={`Remove ${product.name}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="mt-4 flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm text-slate-600">Discount (Br)</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={discountInput}
              onChange={(event) => setDiscountInput(event.target.value)}
              placeholder="0.00"
              className={inputClass}
            />
          </label>

          <label className="mt-3 flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm text-slate-600">Receipt No.</span>
            <input
              type="text"
              value={receiptNumber}
              onChange={(event) => setReceiptNumber(event.target.value)}
              placeholder="Auto"
              className={inputClass}
              maxLength={40}
            />
          </label>

          <label className="mt-3 flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm text-slate-600">FS No.</span>
            <input
              type="text"
              value={fsNumber}
              onChange={(event) => setFsNumber(event.target.value)}
              placeholder="Auto (0000000001)"
              className={inputClass}
              maxLength={40}
            />
          </label>

          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd>{formatMoney(totals.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>Discount</dt>
              <dd>−{formatMoney(totals.discountCents)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>Tax ({Math.round(TAX_RATE * 100)}% on taxable items)</dt>
              <dd>{formatMoney(totals.taxCents)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold text-slate-950">
              <dt>Total</dt>
              <dd>{formatMoney(totals.totalCents)}</dd>
            </div>
          </dl>

          <div className="mt-5">
            <span className={labelClass}>Payment</span>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={method === option.value}
                  onClick={() => setMethod(option.value)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    method === option.value
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {method === "cash" && (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className={labelClass}>Cash received</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={tenderedInput}
                  onChange={(event) => setTenderedInput(event.target.value)}
                  placeholder={centsToInput(totals.totalCents)}
                  className={inputClass}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <QuickButton onClick={() => setTenderedInput(centsToInput(totals.totalCents))}>Exact</QuickButton>
                {QUICK_TENDER_CENTS.map((cents) => (
                  <QuickButton key={cents} onClick={() => setTenderedInput(centsToInput(cents))}>
                    {formatMoney(cents)}
                  </QuickButton>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <span className="text-slate-600">{shortBy > 0 ? "Still due" : "Change to return"}</span>
                <span className={`text-base font-semibold ${shortBy > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                  {formatMoney(shortBy > 0 ? shortBy : changeCents)}
                </span>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={checkout}
            disabled={!canCheckout}
            className="mt-5 w-full rounded-xl bg-emerald-600 py-3.5 text-base font-semibold text-white shadow transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Processing sale…" : `Charge ${formatMoney(totals.totalCents)}`}
          </button>
        </div>

        {heldOrders.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-900">Held orders</h3>
              <span className="text-xs text-amber-700">{heldOrders.length}</span>
            </div>
            <ul className="space-y-2">
              {heldOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 border border-amber-100">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{order.label}</p>
                    <p className="text-xs text-slate-500">Held at {order.createdAt}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => recallOrder(order.id)} className="text-xs font-medium text-emerald-700 hover:underline">
                      Recall
                    </button>
                    <button type="button" onClick={() => deleteHeldOrder(order.id)} className="text-xs font-medium text-rose-600 hover:underline">
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function CategoryChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
        active
          ? "border-emerald-600 bg-emerald-600 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400"
      }`}
    >
      {children}
    </button>
  );
}

function QuickButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700"
    >
      {children}
    </button>
  );
}
