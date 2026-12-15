"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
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
import { Check, Copy, CheckSquare, Square, Minus, Plus } from "lucide-react";

interface GroceryListPanelProps {
  items: GroceryItem[];
  products: ProductSKU[];
  cart: CartResponse;
  pantry: PantryItem[];
  onUpdateCartQty: (skuId: string, qty: number) => void;
  totalCostInr: number;
  budgetInr: number;
  budgetStatus: "within_budget" | "tight_overrun";
  onOrderMissing: (missing: IngredientMatchInput[]) => Promise<void>;
  isOrderingToCart: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  produce: "Vegetables & Fruits",
  protein: "Proteins & Dal",
  grains: "Atta, Rice & Grains",
  dairy: "Dairy & Coconut",
  spices_oils: "Oil & Masalas",
  pantry: "Pantry Staples",
};

export default function GroceryListPanel({
  items,
  products,
  cart,
  pantry,
  onUpdateCartQty,
  totalCostInr,
  budgetInr,
  budgetStatus,
  onOrderMissing,
  isOrderingToCart,
}: GroceryListPanelProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [pantryDiff, setPantryDiff] = useState<PantryDiffResponse | null>(null);

  const qtyBySku = new Map(cart.items.map((item) => [item.sku.sku_id, item.quantity]));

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

  const applyPantryDeductions = () => {
    if (!pantryDiff) return;
    const next = { ...checked };
    for (const item of items) {
      const line = diffByNormalized.get(item.normalized_name);
      if (line && line.fully_covered) {
        next[`${item.normalized_name}_${item.unit}`] = true;
      }
    }
    setChecked(next);
  };

  // Use net_to_buy_qty when partial pantry coverage exists
  const uncheckedIngredients: IngredientMatchInput[] = items
    .filter((item) => !checked[`${item.normalized_name}_${item.unit}`])
    .map((item) => {
      const diffLine = diffByNormalized.get(item.normalized_name);
      const qty =
        diffLine && diffLine.covered_qty > 0 && diffLine.net_to_buy_qty > 0
          ? diffLine.net_to_buy_qty
          : item.total_quantity;
      return {
        name: item.normalized_name || item.name,
        quantity: qty,
        unit: item.unit,
        category: item.category,
      };
    });

  const pct = Math.min(100, Math.round((totalCostInr / Math.max(1, budgetInr)) * 100));

  const grouped = items.reduce<Record<string, GroceryItem[]>>((acc, item) => {
    acc[item.category] = acc[item.category] || [];
    acc[item.category].push(item);
    return acc;
  }, {});

  const toggleItem = (key: string) => {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const copyList = async () => {
    const text = items
      .map(
        (i) =>
          `- ${i.name}: ${i.total_quantity} ${i.unit} (~₹${i.estimated_cost_inr.toFixed(0)})`
      )
      .join("\n");
    await navigator.clipboard.writeText(
      `Grocery List (Est. Total: ₹${totalCostInr.toFixed(0)} / Budget: ₹${budgetInr})\n\n${text}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-xl border border-[#E8E8E8] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#1C1C1C]">
            Shoppable Grocery List
          </h3>
          <p className="text-xs text-[#666666]">
            Check off items already in your kitchen, add individual packs, or order all
            missing items in one click.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E8E8] px-3 py-2 text-xs font-bold text-[#1C1C1C] hover:border-[#1C1C1C] cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#0C831F]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            disabled={isOrderingToCart || uncheckedIngredients.length === 0}
            onClick={() => onOrderMissing(uncheckedIngredients)}
            className="rounded-lg bg-[#0C831F] hover:bg-[#096918] px-4 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            {isOrderingToCart
              ? "Adding..."
              : `Order Missing (${uncheckedIngredients.length})`}
          </button>
        </div>
      </div>

      {/* Pantry Diff Banner */}
      {pantryDiff && (pantryDiff.covered_count > 0 || pantryDiff.partial_count > 0) && (
        <div className="rounded-lg border border-[#0C831F]/30 bg-[#F7FFF9] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#1C1C1C]">
            <strong className="text-[#0C831F]">Home Pantry Match:</strong>{" "}
            {pantryDiff.covered_count} items fully covered
            {pantryDiff.partial_count > 0
              ? ` and ${pantryDiff.partial_count} partially covered`
              : ""}{" "}
            (saves ~₹{pantryDiff.total_estimated_savings_inr.toFixed(0)}).
          </div>
          {pantryDiff.covered_count > 0 && (
            <button
              type="button"
              onClick={applyPantryDeductions}
              className="rounded-md bg-[#0C831F] hover:bg-[#096918] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              Skip {pantryDiff.covered_count} Owned Items
            </button>
          )}
        </div>
      )}

      <div className="rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-[#4F4F4F]">
            Estimated Spend:{" "}
            <strong className="text-[#1C1C1C]">₹{totalCostInr.toFixed(0)}</strong>
          </span>
          <span
            className={
              budgetStatus === "within_budget" ? "text-[#0C831F]" : "text-orange-700"
            }
          >
            Budget: ₹{budgetInr.toFixed(0)} ({pct}%)
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#E5E5E5] overflow-hidden">
          <div
            className={`h-full rounded-full ${
              budgetStatus === "within_budget" ? "bg-[#0C831F]" : "bg-orange-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(grouped).map(([category, catItems]) => (
          <div
            key={category}
            className="rounded-lg border border-[#EEEEEE] overflow-hidden"
          >
            <div className="bg-[#F8F8F8] px-3.5 py-2 border-b border-[#EEEEEE] text-xs font-bold text-[#1C1C1C]">
              {CATEGORY_LABELS[category] || category}
            </div>
            <div className="divide-y divide-[#F2F2F2]">
              {catItems.map((item) => {
                const key = `${item.normalized_name}_${item.unit}`;
                const isDone = !!checked[key];
                const sku = findSkuForIngredient(
                  item.normalized_name || item.name,
                  products
                );
                const qty = sku ? qtyBySku.get(sku.sku_id) || 0 : 0;
                const diffLine = diffByNormalized.get(item.normalized_name);

                return (
                  <div
                    key={key}
                    className="flex items-center justify-between px-3 py-2.5 text-xs gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(key)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {isDone ? (
                        <CheckSquare className="w-4 h-4 text-[#0C831F] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-[#CCCCCC] shrink-0" />
                      )}
                      <div className="h-10 w-10 rounded-md border border-[#EEEEEE] bg-white p-0.5 flex items-center justify-center shrink-0">
                        <Image
                          src={sku?.image_url || "/images/products/pantry.jpg"}
                          alt={item.name}
                          width={34}
                          height={34}
                          className={`h-8 w-8 object-contain ${
                            isDone ? "opacity-40" : ""
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`font-semibold truncate ${
                            isDone ? "line-through text-[#999999]" : "text-[#1C1C1C]"
                          }`}
                        >
                          {sku ? sku.name : item.name}
                        </div>
                        <div className="text-[11px] text-[#666666]">
                          Need {item.total_quantity} {item.unit}
                          {sku && ` • Pack ${sku.pack_label} (₹${sku.price_inr.toFixed(0)})`}
                        </div>
                        {diffLine && diffLine.pantry_available_qty > 0 && (
                          <div className="text-[10px] font-semibold text-[#0C831F]">
                            In pantry: {diffLine.pantry_available_qty} {diffLine.pantry_unit}
                            {!diffLine.fully_covered && diffLine.net_to_buy_qty > 0
                              ? ` (buy ${diffLine.net_to_buy_qty} ${item.unit})`
                              : " (covered)"}
                          </div>
                        )}
                      </div>
                    </button>

                    {sku && !isDone && (
                      <div className="shrink-0">
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(sku.sku_id, 1)}
                            className="h-[28px] w-[58px] rounded border border-[#318616] bg-[#F7FFF9] hover:bg-[#318616] text-[#318616] hover:text-white text-xs font-bold transition cursor-pointer"
                          >
                            ADD
                          </button>
                        ) : (
                          <div className="h-[28px] w-[58px] rounded bg-[#318616] text-white flex items-center justify-between px-1.5 text-xs font-bold">
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(sku.sku_id, qty - 1)}
                              className="cursor-pointer"
                            >
                              <Minus className="w-3 h-3 stroke-[2.5]" />
                            </button>
                            <span>{qty}</span>
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(sku.sku_id, qty + 1)}
                              className="cursor-pointer"
                            >
                              <Plus className="w-3 h-3 stroke-[2.5]" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
