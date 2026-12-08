/** Flat sales tax applied to taxable items (8%). */
export const TAX_RATE = 0.08;

/** Customers earn one loyalty point per 1.00 spent. */
export const LOYALTY_CENTS_PER_POINT = 100;

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile", label: "Mobile" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function isPaymentMethod(value: string): value is PaymentMethod {
  return PAYMENT_METHODS.some((method) => method.value === value);
}

export type PricedLine = {
  unitPriceCents: number;
  quantity: number;
  taxable: boolean;
};

export type SaleTotals = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

/**
 * Shared by the register (preview) and the server (authoritative).
 * Discount is applied before tax, proportionally across taxable items.
 */
export function calculateTotals(lines: PricedLine[], requestedDiscountCents: number): SaleTotals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
  const discountCents = Math.min(Math.max(0, Math.round(requestedDiscountCents || 0)), subtotalCents);
  const taxableSubtotal = lines.reduce(
    (sum, line) => (line.taxable ? sum + line.unitPriceCents * line.quantity : sum),
    0,
  );
  const taxableAfterDiscount =
    subtotalCents > 0 ? taxableSubtotal - Math.round((discountCents * taxableSubtotal) / subtotalCents) : 0;
  const taxCents = Math.round(taxableAfterDiscount * TAX_RATE);
  const totalCents = subtotalCents - discountCents + taxCents;

  return { subtotalCents, discountCents, taxCents, totalCents };
}
