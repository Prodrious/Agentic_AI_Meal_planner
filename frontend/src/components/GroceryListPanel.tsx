"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartResponse,
  GroceryItem,
  IngredientMatchInput,
  PantryDiffResponse,
  PantryItem,
  ProductSKU,
} from "@/types/mealPlan";
import { fetchPantryDiff } from "@/lib/api";
import { findSkuForIngredient } from "@/lib/skuMatch";
import { Check, Copy, RotateCcw } from "lucide-react";

interface GroceryListPanelProps {
  items: GroceryItem[];
  products: ProductSKU[];
  cart: CartResponse;
  pantry: PantryItem[];
  onUpdateCartQty?: (skuId: string, qty: number) => void;
  totalCostInr: number;
  budgetInr: number;
  budgetStatus: "within_budget" | "tight_overrun";
  onOrderMissing: (missing: IngredientMatchInput[]) => Promise<void>;
  isOrderingToCart: boolean;
  onEffectiveSummaryChange?: (summary: {
    missingCount: number;
    missingCostInr: number;
    ownedCount: number;
  }) => void;
}

type DisplayGroupKey = "grains_pulses" | "proteins" | "vegetables" | "pantry_dairy";

const DISPLAY_GROUPS: {
  key: DisplayGroupKey;
  label: string;
  categories: GroceryItem["category"][];
}[] = [
  { key: "grains_pulses", label: "GRAINS & PULSES", categories: ["grains"] },
  { key: "proteins", label: "PROTEINS & DAL", categories: ["protein"] },
  { key: "vegetables", label: "VEGETABLES", categories: ["produce"] },
  {
    key: "pantry_dairy",
    label: "PANTRY & DAIRY",
    categories: ["dairy", "spices_oils", "pantry"],
  },
];

function formatQuantity(qty: number, unit: string): string {
  const rounded =
    qty >= 100
      ? Math.round(qty)
      : Number.isInteger(qty)
        ? qty
        : Number(qty.toFixed(1));
  return `${rounded} ${unit}`;
}

export default function GroceryListPanel({
  items,
  products,
  cart,
  pantry,
  totalCostInr,
  budgetInr,
  onOrderMissing,
  isOrderingToCart,
  onEffectiveSummaryChange,
}: GroceryListPanelProps) {
  // User overrides: key -> true (force at home) | false (force missing)
  const [manualOwned, setManualOwned] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [pantryDiff, setPantryDiff] = useState<PantryDiffResponse | null>(null);

  const qtyBySku = useMemo(
    () => new Map(cart.items.map((item) => [item.sku.sku_id, item.quantity])),
    [cart.items]
  );

  // Reset manual overrides when plan items change
  const itemsFingerprint = useMemo(
    () => items.map((i) => `${i.name}_${i.normalized_name}_${i.total_quantity}`).join("|"),
    [items]
  );
  useEffect(() => {
    setManualOwned({});
  }, [itemsFingerprint]);

  const diffInput: IngredientMatchInput[] = useMemo(
    () =>
      items.map((item) => ({
        name: item.normalized_name || item.name,
        quantity: item.total_quantity,
        unit: item.unit,
        category: item.category,
      })),
    [items]
  );

  useEffect(() => {
    let cancelled = false;
    if (diffInput.length === 0 || pantry.length === 0) {
      setPantryDiff(null);
      return;
    }
    fetchPantryDiff(diffInput)
      .then((res) => {
        if (!cancelled) setPantryDiff(res);
      })
      .catch(() => {
        // Ignore offline errors
      });
    return () => {
      cancelled = true;
    };
  }, [diffInput, pantry]);

  const diffByNormalized = useMemo(() => {
    const map = new Map<string, PantryDiffResponse["lines"][number]>();
    if (!pantryDiff) return map;
    for (const line of pantryDiff.lines) {
      map.set(line.normalized_name, line);
    }
    return map;
  }, [pantryDiff]);

  const { missingRows, ownedRows, missingTotalInr } = useMemo(() => {
    const missing: {
      key: string;
      item: GroceryItem;
      effectiveQty: number;
      effectiveCost: number;
      inCartQty: number;
      partiallyInPantry: boolean;
    }[] = [];
    const owned: { key: string; item: GroceryItem; fromPantry: boolean }[] = [];

    for (const item of items) {
      const key = `${item.name}_${item.normalized_name}_${item.unit}`;
      const diffLine = diffByNormalized.get(item.normalized_name);
      const autoOwned = !!diffLine?.fully_covered || item.estimated_cost_inr <= 0;
      const isOwned = key in manualOwned ? manualOwned[key] : autoOwned;

      if (isOwned) {
        owned.push({ key, item, fromPantry: autoOwned });
        continue;
      }

      const partial = !!(
        diffLine &&
        diffLine.covered_qty > 0 &&
        diffLine.net_to_buy_qty > 0
      );
      const effectiveQty = partial ? diffLine!.net_to_buy_qty : item.total_quantity;
      const ratio =
        item.total_quantity > 0 ? Math.min(1, effectiveQty / item.total_quantity) : 1;
      const effectiveCost = Math.round(item.estimated_cost_inr * ratio);

      const sku = findSkuForIngredient(item.normalized_name || item.name, products);
      const inCartQty = sku ? qtyBySku.get(sku.sku_id) || 0 : 0;

      missing.push({
        key,
        item,
        effectiveQty,
        effectiveCost,
        inCartQty,
        partiallyInPantry: partial,
      });
    }

    const sum = missing.reduce((acc, r) => acc + r.effectiveCost, 0);
    return { missingRows: missing, ownedRows: owned, missingTotalInr: sum };
  }, [items, diffByNormalized, manualOwned, products, qtyBySku]);

  useEffect(() => {
    onEffectiveSummaryChange?.({
      missingCount: missingRows.length,
      missingCostInr: missingTotalInr,
      ownedCount: ownedRows.length,
    });
  }, [missingRows.length, missingTotalInr, ownedRows.length, onEffectiveSummaryChange]);

  const groupedMissing = useMemo(() => {
    return DISPLAY_GROUPS.map((grp) => {
      const rows = missingRows.filter((r) =>
        grp.categories.includes(r.item.category)
      );
      return { ...grp, rows };
    }).filter((grp) => grp.rows.length > 0);
  }, [missingRows]);

  const missingIngredientsPayload: IngredientMatchInput[] = useMemo(
    () =>
      missingRows.map((r) => ({
        name: r.item.normalized_name || r.item.name,
        quantity: r.effectiveQty,
        unit: r.item.unit,
        category: r.item.category,
      })),
    [missingRows]
  );

  const toggleOwned = (key: string, currentlyOwned: boolean) => {
    setManualOwned((prev) => ({ ...prev, [key]: !currentlyOwned }));
  };

  const copyList = async () => {
    const text = missingRows
      .map(
        (r) =>
          `- ${r.item.name} (${formatQuantity(r.effectiveQty, r.item.unit)}): ₹${r.effectiveCost}`
      )
      .join("\n");
    await navigator.clipboard.writeText(
      `Missing Groceries (${missingRows.length} items · Est. ₹${missingTotalInr} / Budget ₹${budgetInr})\n\n${text}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <aside className="animate-fade-slide-up rounded-2xl border border-[#ECEAE4] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.04)] space-y-4 lg:sticky lg:top-[102px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[18px] font-extrabold text-[#1C1C1C] tracking-tight">
          Missing groceries
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#8C8A82]">
            {missingRows.length} {missingRows.length === 1 ? "item" : "items"}
          </span>
          {missingRows.length > 0 && (
            <button
              type="button"
              onClick={copyList}
              title="Copy missing grocery list"
              className="p-1 rounded-md text-[#8C8A82] hover:text-[#1C1C1C] hover:bg-[#FAF8F3] transition cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#0B7D1E]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Categorized Missing Items */}
      {groupedMissing.length === 0 ? (
        <div className="rounded-xl bg-[#F4F9F5] border border-[#0B7D1E]/20 p-4 text-center space-y-1">
          <div className="text-xs font-bold text-[#0B7D1E]">
            Everything is covered at home!
          </div>
          <p className="text-[11px] text-[#666666]">
            All {items.length} ingredients are marked as available in your kitchen.
          </p>
        </div>
      ) : (
        <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
          {groupedMissing.map((group) => (
            <div key={group.key} className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold tracking-[0.08em] uppercase text-[#0B7D1E]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.rows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => toggleOwned(row.key, false)}
                    title="Click to mark as already at home"
                    className="w-full flex items-baseline justify-between gap-3 py-1 px-2 -mx-2 rounded-lg hover:bg-[#FAF8F3] hover:translate-x-0.5 text-left transition-all duration-150 group cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 text-[13px] leading-snug">
                      <span className="font-semibold text-[#1C1C1C] capitalize group-hover:text-[#0B7D1E] transition-colors">
                        {row.item.name}
                      </span>
                      <span className="text-[#8C8A82] font-normal">
                        {" "}
                        · {formatQuantity(row.effectiveQty, row.item.unit)}
                      </span>
                      {row.partiallyInPantry && (
                        <span className="ml-1.5 text-[10px] font-bold text-[#0B7D1E]">
                          (pantry deducted)
                        </span>
                      )}
                      {row.inCartQty > 0 && (
                        <span className="ml-1.5 text-[10px] font-bold text-[#0B7D1E]">
                          · in cart
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-[10px] font-bold text-[#0B7D1E] bg-[#EEF8F0] px-1.5 py-0.5 rounded">
                        Have it
                      </span>
                      <span className="text-[13px] font-bold text-[#1C1C1C] tabular-nums">
                        ₹{row.effectiveCost}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Already at home box */}
      {ownedRows.length > 0 ? (
        <div className="rounded-xl bg-[#F4F1EA] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#6E6B63] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-[#535049]">Already at home:</strong>{" "}
              {ownedRows.map((r, i) => (
                <React.Fragment key={r.key}>
                  {i > 0 && ", "}
                  <button
                    type="button"
                    onClick={() => toggleOwned(r.key, true)}
                    title="Click to move back to Missing groceries"
                    className="underline decoration-dotted underline-offset-2 hover:text-[#1C1C1C] cursor-pointer lowercase"
                  >
                    {r.item.name}
                  </button>
                </React.Fragment>
              ))}
            </span>
            {Object.keys(manualOwned).length > 0 && (
              <button
                type="button"
                onClick={() => setManualOwned({})}
                title="Reset manual checkoffs"
                className="text-[#8C8A82] hover:text-[#1C1C1C] shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
          {totalCostInr > missingTotalInr && (
            <div className="text-[10.5px] font-bold text-[#0B7D1E]">
              Saves ₹{Math.round(totalCostInr - missingTotalInr)} from home kitchen stock
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-[#F4F1EA] px-3.5 py-2 text-[11px] text-[#7D7A72]">
          Tip: Click any item above if you already have it at home.
        </div>
      )}

      {/* Cart Total + Primary CTA */}
      <div className="border-t border-[#EFECE6] pt-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-bold text-[#1C1C1C]">Cart total</span>
          <span className="text-[17px] font-extrabold text-[#1C1C1C] tabular-nums">
            ₹{missingTotalInr.toFixed(0)}
          </span>
        </div>

        <button
          type="button"
          disabled={isOrderingToCart || missingRows.length === 0}
          onClick={() => onOrderMissing(missingIngredientsPayload)}
          className="w-full rounded-xl bg-[#0B7D1E] hover:bg-[#096918] hover:-translate-y-0.5 active:scale-[0.98] text-white py-3.5 px-4 text-[14px] font-extrabold transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:hover:translate-y-0 shadow-[0_4px_14px_rgba(11,125,30,0.22)] hover:shadow-[0_8px_20px_rgba(11,125,30,0.28)]"
        >
          {isOrderingToCart
            ? "Adding items to cart..."
            : `Add ${missingRows.length} ${missingRows.length === 1 ? "item" : "items"} to cart · 10 min`}
        </button>
      </div>
    </aside>
  );
}
