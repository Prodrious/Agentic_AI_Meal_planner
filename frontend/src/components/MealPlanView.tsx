"use client";

import React, { useState } from "react";
import { DayPlan, MealItem } from "@/types/mealPlan";
import { BookOpen, Clock, RefreshCw, Sparkles } from "lucide-react";

interface MealPlanViewProps {
  days: DayPlan[];
  onSelectMeal: (meal: MealItem, dayNumber: number) => void;
  onSwapMeal: (dayNumber: number, mealId: string, preference?: string) => Promise<void>;
  swappingMealId: string | null;
}

export default function MealPlanView({
  days,
  onSelectMeal,
  onSwapMeal,
  swappingMealId,
}: MealPlanViewProps) {
  const [selectedDay, setSelectedDay] = useState<number>(days[0]?.day_number ?? 1);
  const [swapTarget, setSwapTarget] = useState<{
    dayNumber: number;
    mealId: string;
  } | null>(null);
  const [swapNote, setSwapNote] = useState("");

  const activeDay = days.find((d) => d.day_number === selectedDay) || days[0];

  const handleConfirmSwap = async () => {
    if (!swapTarget) return;
    await onSwapMeal(swapTarget.dayNumber, swapTarget.mealId, swapNote.trim() || undefined);
    setSwapTarget(null);
    setSwapNote("");
  };

  return (
    <div className="space-y-4">
      {/* Day Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {days.map((day) => {
          const active = day.day_number === activeDay?.day_number;
          return (
            <button
              key={day.day_number}
              type="button"
              onClick={() => setSelectedDay(day.day_number)}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold border transition cursor-pointer ${
                active
                  ? "bg-stone-900 text-white border-stone-900 shadow-xs"
                  : "bg-white text-stone-700 border-stone-200 hover:border-amber-400"
              }`}
            >
              Day {day.day_number}{" "}
              <span className={active ? "text-amber-300 ml-1" : "text-stone-400 ml-1"}>
                ₹{day.day_total_inr.toFixed(0)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Meals for active day */}
      {activeDay && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeDay.meals.map((meal) => {
            const isSwapping = swappingMealId === meal.meal_id;
            const showSwapBox =
              swapTarget?.dayNumber === activeDay.day_number &&
              swapTarget?.mealId === meal.meal_id;

            return (
              <div
                key={meal.meal_id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-amber-300 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                      {meal.slot}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          meal.is_veg ? "bg-emerald-600" : "bg-rose-600"
                        }`}
                        title={meal.is_veg ? "Vegetarian" : "Non-Vegetarian"}
                      />
                      <span className="text-sm font-bold text-stone-900">
                        ₹{meal.estimated_cost_inr.toFixed(0)}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-stone-900">
                    {meal.dish_name}
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {meal.short_description}
                  </p>

                  <div className="flex items-center gap-4 text-[11px] text-stone-500 pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      {meal.prep_time_mins + meal.cook_time_mins} mins
                    </span>
                    <span>{meal.ingredients.length} ingredients</span>
                    <span>{meal.preparation_steps.length} prep steps</span>
                  </div>
                </div>

                {showSwapBox ? (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-2">
                    <input
                      type="text"
                      placeholder="Optional preference (e.g. lighter, egg-based, no coconut)..."
                      value={swapNote}
                      onChange={(e) => setSwapNote(e.target.value)}
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSwapTarget(null)}
                        className="text-xs text-stone-500 px-2.5 py-1 hover:text-stone-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSwapping}
                        onClick={handleConfirmSwap}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        {isSwapping ? "Swapping..." : "Confirm Swap"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => onSelectMeal(meal, activeDay.day_number)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 transition cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      How to Prepare
                    </button>
                    <button
                      type="button"
                      disabled={isSwapping}
                      onClick={() =>
                        setSwapTarget({
                          dayNumber: activeDay.day_number,
                          mealId: meal.meal_id,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSwapping ? "animate-spin" : ""}`} />
                      Swap
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
