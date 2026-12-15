"use client";

import React from "react";
import { SavedPlanSummary } from "@/types/mealPlan";
import { Trash2 } from "lucide-react";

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
  if (plans.length === 0) return null;

  return (
    <section className="space-y-2">
      <div className="text-xs font-bold text-[#666666] uppercase tracking-wide">
        Saved Meal Plans
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {plans.map((p) => {
          const active = p.plan_id === activePlanId;
          return (
            <div
              key={p.plan_id}
              className={`w-[220px] shrink-0 rounded-2xl border p-3 flex items-start justify-between gap-2 transition ${
                active
                  ? "border-[#0B7D1E] bg-[#F4FBF5]"
                  : "border-[#ECEAE4] hover:border-[#D7D4CC] bg-white"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPlan(p.plan_id)}
                className="text-left flex-1 cursor-pointer min-w-0"
              >
                <div className="text-xs font-bold text-[#1C1C1C] truncate">
                  {CUISINE_LABEL[p.cuisine_style] || p.cuisine_style} (
                  {p.diet_type === "veg" ? "Veg" : "Non-Veg"})
                </div>
                <div className="text-[11px] text-[#666666] mt-0.5">
                  {p.days}d • {p.people}p • {p.meals_per_day} meals/day
                </div>
                <div className="text-[12px] font-bold mt-1 text-[#0C831F]">
                  ₹{p.total_estimated_cost_inr.toFixed(0)}{" "}
                  <span className="font-normal text-[#828282]">
                    / ₹{p.budget_inr.toFixed(0)}
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDeletePlan(p.plan_id)}
                aria-label="Delete saved plan"
                className="text-[#999999] hover:text-rose-600 p-0.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
