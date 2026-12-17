"use client";

import React, { useState } from "react";
import Image from "next/image";
import { CuisineStyle, DayPlan, MealItem } from "@/types/mealPlan";
import { getDishImage } from "@/lib/dishImage";
import { Check, RefreshCw, Sparkles } from "lucide-react";

interface MealPlanViewProps {
  days: DayPlan[];
  cuisineStyle: CuisineStyle;
  onSelectMeal: (meal: MealItem, dayNumber: number) => void;
  onSwapMeal: (dayNumber: number, mealId: string, preference?: string) => Promise<void>;
  cookedMealIds: string[];
  swappingMealId: string | null;
}

export default function MealPlanView({
  days,
  cuisineStyle,
  onSelectMeal,
  onSwapMeal,
  cookedMealIds,
  swappingMealId,
}: MealPlanViewProps) {
  const [swapDayActive, setSwapDayActive] = useState<Record<number, boolean>>({});
  const [swapTarget, setSwapTarget] = useState<{
    dayNumber: number;
    mealId: string;
  } | null>(null);
  const [swapNote, setSwapNote] = useState("");

  const toggleDaySwapMode = (dayNumber: number) => {
    setSwapDayActive((prev) => {
      const next = !prev[dayNumber];
      if (!next && swapTarget?.dayNumber === dayNumber) {
        setSwapTarget(null);
        setSwapNote("");
      }
      return { ...prev, [dayNumber]: next };
    });
  };

  const handleConfirmSwap = async () => {
    if (!swapTarget) return;
    await onSwapMeal(
      swapTarget.dayNumber,
      swapTarget.mealId,
      swapNote.trim() || undefined
    );
    setSwapTarget(null);
    setSwapNote("");
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
      {days.map((day, dayIdx) => {
        const isDaySwapOpen = !!swapDayActive[day.day_number];

        return (
          <div key={day.day_number} className="space-y-2.5 min-w-0">
            {/* Day Header Row: "Day 1" + "Swap meals" */}
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[15px] font-extrabold text-[#1C1C1C]">
                Day {day.day_number}
              </h2>

              <button
                type="button"
                onClick={() => toggleDaySwapMode(day.day_number)}
                className={`text-[12px] font-bold transition active:scale-95 cursor-pointer ${
                  isDaySwapOpen
                    ? "text-[#1C1C1C] underline underline-offset-2"
                    : "text-[#0B7D1E] hover:text-[#095E16]"
                }`}
              >
                {isDaySwapOpen ? "Done" : "Swap meals"}
              </button>
            </div>

            {/* Stacked Meal Cards */}
            <div className="space-y-2.5">
              {day.meals.map((meal, mealIdx) => {
                const dishPhoto = getDishImage(meal, cuisineStyle);
                const isSwapping = swappingMealId === meal.meal_id;
                const isCooked = cookedMealIds.includes(meal.meal_id);
                const showSwapBox =
                  swapTarget?.dayNumber === day.day_number &&
                  swapTarget?.mealId === meal.meal_id;
                const staggerDelayMs = Math.min(450, (dayIdx * 3 + mealIdx) * 45);

                return (
                  <div
                    key={meal.meal_id}
                    style={{ animationDelay: `${staggerDelayMs}ms` }}
                    className={`group animate-fade-slide-up rounded-2xl border bg-white p-3 transition-all duration-200 ease-out shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(11,93,30,0.08)] ${
                      isCooked
                        ? "border-[#0B7D1E]/35 bg-[#FAFDFB]"
                        : "border-[#ECEAE4] hover:border-[#C9D9CC]"
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      {/* Real Dish Photo */}
                      <button
                        type="button"
                        onClick={() => onSelectMeal(meal, day.day_number)}
                        className="relative w-[64px] h-[64px] rounded-xl overflow-hidden shrink-0 bg-[#FAF8F3] cursor-pointer"
                        aria-label={`View recipe for ${meal.dish_name}`}
                      >
                        <Image
                          src={dishPhoto.src}
                          alt={dishPhoto.alt}
                          fill
                          sizes="64px"
                          className="object-cover transition-transform duration-300 ease-out group-hover:scale-110"
                        />
                      </button>

                      {/* Slot + Dish Name */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold tracking-[0.07em] uppercase text-[#8C8A82] truncate">
                            {meal.slot}
                          </span>
                          {isCooked && (
                            <span className="animate-pop-in inline-flex items-center gap-0.5 rounded-md bg-[#E8F6EB] px-1.5 py-0.5 text-[10px] font-bold text-[#0B7D1E]">
                              <Check className="w-2.5 h-2.5" />
                              Cooked
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectMeal(meal, day.day_number)}
                          className="text-left w-full cursor-pointer mt-0.5"
                        >
                          <h3 className="text-[13.5px] font-bold text-[#1C1C1C] leading-[1.3] line-clamp-2 group-hover:text-[#0B7D1E] transition-colors">
                            {meal.dish_name}
                          </h3>
                        </button>

                        {isDaySwapOpen && (
                          <div className="mt-1.5 animate-fade-slide-up">
                            <button
                              type="button"
                              disabled={isSwapping}
                              onClick={() =>
                                setSwapTarget(
                                  showSwapBox
                                    ? null
                                    : {
                                        dayNumber: day.day_number,
                                        mealId: meal.meal_id,
                                      }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-[#F2F8F3] border border-[#0B7D1E]/25 px-2 py-0.5 text-[10.5px] font-bold text-[#0B7D1E] hover:bg-[#0B7D1E] hover:text-white active:scale-95 transition cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-2.5 h-2.5 ${
                                  isSwapping ? "animate-spin" : ""
                                }`}
                              />
                              {isSwapping ? "Swapping..." : "Swap dish"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Swap Note Box */}
                    {showSwapBox && (
                      <div className="mt-3 pt-2.5 border-t border-[#F0EDE6] space-y-2 animate-fade-slide-up">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B7D1E]">
                          <Sparkles className="w-3 h-3" />
                          <span>Replace {meal.dish_name}</span>
                        </div>
                        <input
                          type="text"
                          placeholder="Preference (e.g. lighter, paneer, egg-based)..."
                          value={swapNote}
                          onChange={(e) => setSwapNote(e.target.value)}
                          className="w-full rounded-lg border border-[#E2DFD7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-[#0B7D1E]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSwapTarget(null)}
                            className="text-[11px] font-semibold text-[#666666] px-2 py-1 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSwapping}
                            onClick={handleConfirmSwap}
                            className="rounded-lg bg-[#0B7D1E] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#096918] disabled:opacity-60 cursor-pointer"
                          >
                            {isSwapping ? "Swapping..." : "Confirm swap"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
