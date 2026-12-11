"use client";

import React, { useState } from "react";
import { GroceryItem } from "@/types/mealPlan";
import { ShoppingBasket, Copy, Check, CheckSquare, Square } from "lucide-react";

interface GroceryListPanelProps {
  items: GroceryItem[];
  totalCostInr: number;
  budgetInr: number;
  budgetStatus: "within_budget" | "tight_overrun";
}

const CATEGORY_LABELS: Record<string, string> = {
  produce: "Fresh Produce & Aromatics",
  protein: "Proteins & Lentils",
  grains: "Grains & Flours",
  dairy: "Dairy & Coconut",
  spices_oils: "Spices & Oils",
  pantry: "Pantry Staples",
};

export default function GroceryListPanel({
  items,
  totalCostInr,
  budgetInr,
  budgetStatus,
}: GroceryListPanelProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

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
    <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShoppingBasket className="w-5 h-5 text-amber-600" />
          <div>
            <h3 className="text-base font-bold text-stone-900">
              Consolidated Grocery List
            </h3>
            <p className="text-xs text-stone-500">
              {items.length} aggregated items across all planned meals
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={copyList}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy List"}
        </button>
      </div>

      {/* Budget meter */}
      <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-stone-600">
            Estimated Spend: <strong className="text-stone-900">₹{totalCostInr.toFixed(0)}</strong>
          </span>
          <span
            className={
              budgetStatus === "within_budget" ? "text-emerald-700" : "text-orange-700"
            }
          >
            Budget: ₹{budgetInr.toFixed(0)} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-stone-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              budgetStatus === "within_budget" ? "bg-emerald-600" : "bg-orange-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Categorized items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(grouped).map(([category, catItems]) => (
          <div
            key={category}
            className="rounded-xl border border-stone-200 overflow-hidden"
          >
            <div className="bg-stone-50 px-3.5 py-2 border-b border-stone-200 text-xs font-bold text-stone-700">
              {CATEGORY_LABELS[category] || category}
            </div>
            <div className="divide-y divide-stone-100">
              {catItems.map((item) => {
                const key = `${item.normalized_name}_${item.unit}`;
                const isDone = !!checked[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleItem(key)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs hover:bg-stone-50 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {isDone ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-stone-300 shrink-0" />
                      )}
                      <span
                        className={`font-medium ${
                          isDone ? "line-through text-stone-400" : "text-stone-800"
                        }`}
                      >
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-stone-600 font-semibold">
                        {item.total_quantity} {item.unit}
                      </span>
                      <span className="text-stone-500 w-12 text-right">
                        ₹{item.estimated_cost_inr.toFixed(0)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
