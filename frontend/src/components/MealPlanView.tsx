"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  DayPlan,
  IngredientMatchInput,
  MealItem,
  ProductSKU,
} from "@/types/mealPlan";
import { findSkuForIngredient } from "@/lib/skuMatch";

interface MealPlanViewProps {
  days: DayPlan[];
  products: ProductSKU[];
  onSelectMeal: (meal: MealItem, dayNumber: number) => void;
  onSwapMeal: (dayNumber: number, mealId: string, preference?: string) => Promise<void>;
  onOrderDishIngredients: (
    ingredients: IngredientMatchInput[],
    dishName: string
  ) => Promise<void>;
  onMarkCooked: (dayNumber: number, mealId: string) => Promise<void>;
  cookedMealIds: string[];
  consumingMealId: string | null;
  swappingMealId: string | null;
  isOrderingToCart: boolean;
}

export default function MealPlanView({
  days,
  products,
  onSelectMeal,
  onSwapMeal,
  onOrderDishIngredients,
  onMarkCooked,
  cookedMealIds,
  consumingMealId,
  swappingMealId,
  isOrderingToCart,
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
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {days.map((day) => {
          const active = day.day_number === activeDay?.day_number;
          return (
            <button
              key={day.day_number}
              type="button"
              onClick={() => setSelectedDay(day.day_number)}
              className={`shrink-0 rounded-lg px-4 py-2 text-xs font-bold border transition cursor-pointer ${
                active
                  ? "bg-[#1C1C1C] text-white border-[#1C1C1C]"
                  : "bg-white text-[#4F4F4F] border-[#E8E8E8] hover:border-[#1C1C1C]"
              }`}
            >
              Day {day.day_number} • ₹{day.day_total_inr.toFixed(0)}
            </button>
          );
        })}
      </div>

      {activeDay && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeDay.meals.map((meal) => {
            const isSwapping = swappingMealId === meal.meal_id;
            const isCooked = cookedMealIds.includes(meal.meal_id);
            const isConsuming = consumingMealId === meal.meal_id;
            const showSwapBox =
              swapTarget?.dayNumber === activeDay.day_number &&
              swapTarget?.mealId === meal.meal_id;

            // Resolve unique SKU thumbnails for this meal's ingredients
            const seenImages = new Set<string>();
            const thumbs: { url: string; alt: string }[] = [];
            for (const ing of meal.ingredients) {
              const sku = findSkuForIngredient(ing.name, products);
              const url = sku?.image_url || "/images/products/pantry.jpg";
              if (!seenImages.has(url)) {
                seenImages.add(url);
                thumbs.push({ url, alt: ing.name });
              }
              if (thumbs.length >= 4) break;
            }

            return (
              <div
                key={meal.meal_id}
                className="rounded-xl border border-[#E8E8E8] bg-white p-4 flex flex-col justify-between gap-4 hover:shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition"
              >
                <div className="space-y-3">
                  {/* Top row: Slot + Veg mark + Cost */}
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#666666]">{meal.slot}</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-xs ${
                          meal.is_veg ? "bg-[#0C831F]" : "bg-rose-600"
                        }`}
                        title={meal.is_veg ? "Veg" : "Non-Veg"}
                      />
                      <span className="font-extrabold text-[#1C1C1C]">
                        ₹{meal.estimated_cost_inr.toFixed(0)}
                      </span>
                    </div>
                  </div>

                  {/* Ingredient Packshot Strip */}
                  {thumbs.length > 0 && (
                    <div className="flex items-center gap-1.5 bg-[#F8F8F8] rounded-lg p-2 border border-[#F0F0F0]">
                      {thumbs.map((t, idx) => (
                        <div
                          key={`${t.url}-${idx}`}
                          className="h-12 w-12 rounded-md bg-white border border-[#EEEEEE] p-1 flex items-center justify-center shrink-0"
                        >
                          <Image
                            src={t.url}
                            alt={t.alt}
                            width={40}
                            height={40}
                            className="h-10 w-10 object-contain"
                          />
                        </div>
                      ))}
                      {meal.ingredients.length > thumbs.length && (
                        <span className="text-[11px] font-bold text-[#666666] pl-1">
                          +{meal.ingredients.length - thumbs.length} more
                        </span>
                      )}
                    </div>
                  )}

                  <div>
                    <h3 className="text-[15px] font-bold text-[#1C1C1C] leading-snug">
                      {meal.dish_name}
                    </h3>
                    <p className="text-xs text-[#666666] leading-relaxed mt-1 line-clamp-2">
                      {meal.short_description}
                    </p>
                    <div className="text-[11px] text-[#828282] mt-1.5">
                      {meal.prep_time_mins + meal.cook_time_mins} mins •{" "}
                      {meal.ingredients.length} ingredients •{" "}
                      {meal.preparation_steps.length} steps
                    </div>
                  </div>
                </div>

                {showSwapBox ? (
                  <div className="rounded-lg bg-[#F8F8F8] border border-[#E8E8E8] p-3 space-y-2">
                    <input
                      type="text"
                      placeholder="Optional preference (e.g. lighter, egg-based)..."
                      value={swapNote}
                      onChange={(e) => setSwapNote(e.target.value)}
                      className="w-full rounded-md border border-[#DDDDDD] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0C831F]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSwapTarget(null)}
                        className="text-xs text-[#666666] px-2 py-1 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSwapping}
                        onClick={handleConfirmSwap}
                        className="rounded-md bg-[#0C831F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#096918] disabled:opacity-60 cursor-pointer"
                      >
                        {isSwapping ? "Swapping..." : "Confirm"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F2F2F2]">
                    <button
                      type="button"
                      onClick={() => onSelectMeal(meal, activeDay.day_number)}
                      className="flex-1 rounded-lg bg-[#1C1C1C] hover:bg-[#333333] px-2.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                    >
                      Recipe
                    </button>
                    <button
                      type="button"
                      disabled={isCooked || isConsuming}
                      onClick={() => onMarkCooked(activeDay.day_number, meal.meal_id)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                        isCooked
                          ? "border-[#0C831F]/30 bg-[#F7FFF9] text-[#0C831F] cursor-default"
                          : "border-[#E8E8E8] bg-white hover:border-[#0C831F] hover:text-[#0C831F] text-[#1C1C1C] cursor-pointer"
                      }`}
                    >
                      {isCooked ? "Cooked ✓" : isConsuming ? "Updating..." : "Mark Cooked"}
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
                      className="rounded-lg border border-[#E8E8E8] bg-white hover:border-[#1C1C1C] px-2.5 py-2 text-xs font-bold text-[#1C1C1C] transition cursor-pointer disabled:opacity-50"
                    >
                      Swap
                    </button>
                    <button
                      type="button"
                      disabled={isOrderingToCart}
                      onClick={() =>
                        onOrderDishIngredients(
                          meal.ingredients.map((ing) => ({
                            name: ing.name,
                            quantity: ing.quantity,
                            unit: ing.unit,
                            category: ing.category,
                          })),
                          meal.dish_name
                        )
                      }
                      className="rounded-lg border border-[#318616] bg-[#F7FFF9] hover:bg-[#318616] text-[#318616] hover:text-white px-2.5 py-2 text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                    >
                      + Cart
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
