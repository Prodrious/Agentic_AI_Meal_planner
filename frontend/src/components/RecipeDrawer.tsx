"use client";

import React from "react";
import { MealItem } from "@/types/mealPlan";
import { X, Clock, Users, IndianRupee, Archive, ListOrdered } from "lucide-react";

interface RecipeDrawerProps {
  meal: MealItem | null;
  dayNumber: number | null;
  onClose: () => void;
}

export default function RecipeDrawer({ meal, dayNumber, onClose }: RecipeDrawerProps) {
  if (!meal) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-900/40 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-white h-full overflow-y-auto shadow-2xl border-l border-stone-200 flex flex-col">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-700">
              <span>Day {dayNumber}</span>
              <span>•</span>
              <span>{meal.slot}</span>
              <span
                className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] ${
                  meal.is_veg
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {meal.is_veg ? "Veg" : "Non-Veg"}
              </span>
            </div>
            <h3 className="text-xl font-bold text-stone-900 mt-1">
              {meal.dish_name}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">{meal.short_description}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close recipe drawer"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* Quick stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                Total Time
              </div>
              <div className="text-sm font-bold text-stone-900 mt-0.5">
                {meal.prep_time_mins + meal.cook_time_mins} mins
              </div>
              <div className="text-[10px] text-stone-400">
                Prep {meal.prep_time_mins}m + Cook {meal.cook_time_mins}m
              </div>
            </div>
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-amber-600" />
                Servings
              </div>
              <div className="text-sm font-bold text-stone-900 mt-0.5">
                {meal.servings} {meal.servings === 1 ? "person" : "people"}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3">
              <div className="text-[11px] text-amber-800 flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5" />
                Est. Cost
              </div>
              <div className="text-sm font-bold text-amber-950 mt-0.5">
                ₹{meal.estimated_cost_inr.toFixed(0)}
              </div>
            </div>
          </div>

          {/* Scaled Ingredients */}
          <section className="space-y-2.5">
            <h4 className="text-sm font-semibold text-stone-900">
              Scaled Ingredients ({meal.servings} servings)
            </h4>
            <div className="rounded-xl border border-stone-200 divide-y divide-stone-100">
              {meal.ingredients.map((ing, idx) => (
                <div
                  key={`${ing.name}-${idx}`}
                  className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-medium text-stone-800 capitalize">
                      {ing.name}
                    </span>
                    <span className="ml-2 text-[11px] text-stone-400">
                      ({ing.category.replace("_", " ")})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-stone-700">
                      {ing.quantity} {ing.unit}
                    </span>
                    <span className="text-xs text-stone-500 w-14 text-right">
                      ₹{ing.estimated_cost_inr.toFixed(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* How to Prepare */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <ListOrdered className="w-4 h-4 text-amber-600" />
              How to Prepare
            </h4>
            <ol className="space-y-3">
              {meal.preparation_steps.map((step, i) => (
                <li
                  key={i}
                  className="flex gap-3 rounded-xl bg-stone-50/80 border border-stone-100 p-3.5 text-sm text-stone-700 leading-relaxed"
                >
                  <span className="h-6 w-6 shrink-0 rounded-full bg-amber-600 text-white text-xs font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Storage Tip */}
          {meal.storage_tip && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                <Archive className="w-4 h-4 text-emerald-700" />
                Meal Prep & Storage Tip
              </div>
              <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                {meal.storage_tip}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
