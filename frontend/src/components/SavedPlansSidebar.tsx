"use client";

import React from "react";
import { SavedPlanSummary } from "@/types/mealPlan";
import { History, Trash2, UtensilsCrossed } from "lucide-react";

interface SavedPlansSidebarProps {
  plans: SavedPlanSummary[];
  activePlanId: string | null;
  onSelectPlan: (planId: string) => void;
  onDeletePlan: (planId: string) => void;
}

const CUISINE_LABEL: Record<string, string> = {
  kerala: "Kerala",
  north_indian: "North Indian",
  south_indian: "South Indian",
};

export default function SavedPlansSidebar({
  plans,
  activePlanId,
  onSelectPlan,
  onDeletePlan,
}: SavedPlansSidebarProps) {
  return (
    <aside className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs">
      <div className="flex items-center gap-2 pb-2 border-b border-stone-100">
        <History className="w-4 h-4 text-amber-600" />
        <h2 className="text-sm font-bold text-stone-900">Saved Meal Plans</h2>
      </div>

      {plans.length === 0 ? (
        <div className="py-6 text-center text-xs text-stone-400 space-y-1.5">
          <UtensilsCrossed className="w-5 h-5 mx-auto text-stone-300" />
          <p>Generated plans save automatically here.</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
          {plans.map((p) => {
            const active = p.plan_id === activePlanId;
            return (
              <div
                key={p.plan_id}
                className={`group rounded-xl border p-3 transition flex items-start justify-between gap-2 ${
                  active
                    ? "border-amber-500 bg-amber-50/70"
                    : "border-stone-200 hover:border-stone-300 bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectPlan(p.plan_id)}
                  className="text-left flex-1 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                    <span>{CUISINE_LABEL[p.cuisine_style] || p.cuisine_style}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        p.diet_type === "veg" ? "bg-emerald-600" : "bg-rose-600"
                      }`}
                    />
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {p.days}d • {p.people}p • {p.meals_per_day} meals/day
                  </div>
                  <div className="text-[11px] font-semibold mt-1 text-stone-800">
                    ₹{p.total_estimated_cost_inr.toFixed(0)}{" "}
                    <span className="font-normal text-stone-400">
                      / ₹{p.budget_inr.toFixed(0)}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePlan(p.plan_id)}
                  aria-label="Delete saved plan"
                  className="opacity-60 hover:opacity-100 text-stone-400 hover:text-rose-600 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
