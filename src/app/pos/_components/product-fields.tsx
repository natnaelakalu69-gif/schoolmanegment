import { Field, inputClass } from "@/components/ui";
import { centsToInput } from "@/lib/format";

export type ProductFieldDefaults = {
  sku?: string;
  name?: string;
  emoji?: string;
  categoryId?: number | null;
  priceCents?: number;
  costCents?: number;
  stock?: number;
  lowStockThreshold?: number;
  taxable?: boolean;
  active?: boolean;
};

/** Shared product form fields for create and edit. Rendered inside an ActionForm. */
export function ProductFields({
  categories,
  defaults = {},
  includeStock = false,
}: {
  categories: { id: number; name: string }[];
  defaults?: ProductFieldDefaults;
  includeStock?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Field label="SKU / barcode" hint="Leave blank to auto-generate">
        <input name="sku" defaultValue={defaults.sku ?? ""} placeholder="e.g. BEV-010" className={`${inputClass} uppercase`} />
      </Field>
      <Field label="Name *">
        <input name="name" required defaultValue={defaults.name ?? ""} className={inputClass} />
      </Field>
      <Field label="Icon" hint="Emoji shown on the register tile">
        <input name="emoji" maxLength={8} defaultValue={defaults.emoji ?? "🛒"} className={inputClass} />
      </Field>
      <Field label="Category">
        <select name="categoryId" defaultValue={defaults.categoryId ?? ""} className={inputClass}>
          <option value="">Uncategorised</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Selling price *">
        <input
          name="price"
          type="number"
          step="0.01"
          min="0"
          required
          defaultValue={centsToInput(defaults.priceCents)}
          className={inputClass}
        />
      </Field>
      <Field label="Cost price" hint="Used for margin tracking">
        <input name="cost" type="number" step="0.01" min="0" defaultValue={centsToInput(defaults.costCents)} className={inputClass} />
      </Field>
      {includeStock && (
        <Field label="Opening stock">
          <input name="stock" type="number" min="0" step="1" defaultValue={defaults.stock ?? 0} className={inputClass} />
        </Field>
      )}
      <Field label="Low stock alert at">
        <input
          name="lowStockThreshold"
          type="number"
          min="0"
          step="1"
          defaultValue={defaults.lowStockThreshold ?? 5}
          className={inputClass}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-6 sm:col-span-2 xl:col-span-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="taxable" defaultChecked={defaults.taxable ?? true} className="h-4 w-4 rounded border-slate-300" />
          Taxable
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="active" defaultChecked={defaults.active ?? true} className="h-4 w-4 rounded border-slate-300" />
          Active (available to sell)
        </label>
      </div>
    </div>
  );
}
