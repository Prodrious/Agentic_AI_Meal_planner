"use client";

import React from "react";
import Image from "next/image";
import {
  CartResponse,
  IngredientMatchInput,
  MealItem,
  ProductSKU,
} from "@/types/mealPlan";
import { findSkuForIngredient } from "@/lib/skuMatch";
import { Minus, Plus, X } from "lucide-react";

interface RecipeDrawerProps {
  meal: MealItem | null;
  dayNumber: number | null;
  products: ProductSKU[];
  cart: CartResponse;
  onUpdateCartQty: (skuId: string, qty: number) => void;
  onClose: () => void;
  onOrderDishIngredients?: (
    ingredients: IngredientMatchInput[],
    dishName: string
  ) => Promise<void>;
  isOrderingToCart?: boolean;
}

export default function RecipeDrawer({
  meal,
  dayNumber,
  products,
  cart,
  onUpdateCartQty,
  onClose,
  onOrderDishIngredients,
  isOrderingToCart = false,
}: RecipeDrawerProps) {
  if (!meal) return null;

  const qtyBySku = new Map(cart.items.map((item) => [item.sku.sku_id, item.quantity]));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="w-full max-w-xl bg-white h-full overflow-y-auto shadow-2xl border-l border-[#EEEEEE] flex flex-col">
        <div className="sticky top-0 z-10 bg-white border-b border-[#EEEEEE] px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#666666]">
              Day {dayNumber} • {meal.slot} • {meal.is_veg ? "Veg" : "Non-Veg"}
            </div>
            <h3 className="text-lg font-extrabold text-[#1C1C1C] mt-0.5">
              {meal.dish_name}
            </h3>
            <p className="text-xs text-[#666666] mt-0.5">{meal.short_description}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close recipe drawer"
            className="rounded-md p-1.5 text-[#666666] hover:bg-[#F5F5F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-3">
              <div className="text-[#666666]">Time</div>
              <div className="font-bold text-[#1C1C1C] mt-0.5">
                {meal.prep_time_mins + meal.cook_time_mins} mins
              </div>
            </div>
            <div className="rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-3">
              <div className="text-[#666666]">Servings</div>
              <div className="font-bold text-[#1C1C1C] mt-0.5">
                {meal.servings} {meal.servings === 1 ? "person" : "people"}
              </div>
            </div>
            <div className="rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-3">
              <div className="text-[#666666]">Est. Cost</div>
              <div className="font-bold text-[#1C1C1C] mt-0.5">
                ₹{meal.estimated_cost_inr.toFixed(0)}
              </div>
            </div>
          </div>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#1C1C1C]">
                Ingredients ({meal.servings} servings)
              </h4>
              {onOrderDishIngredients && (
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
                  className="rounded-lg bg-[#0C831F] hover:bg-[#096918] px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                >
                  {isOrderingToCart ? "Adding..." : "Add All to Cart"}
                </button>
              )}
            </div>
            <div className="rounded-lg border border-[#EEEEEE] divide-y divide-[#F5F5F5]">
              {meal.ingredients.map((ing, idx) => {
                const sku = findSkuForIngredient(ing.name, products);
                const qty = sku ? qtyBySku.get(sku.sku_id) || 0 : 0;
                return (
                  <div
                    key={`${ing.name}-${idx}`}
                    className="flex items-center justify-between px-3 py-2.5 text-xs gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-10 w-10 rounded-md border border-[#EEEEEE] bg-white p-0.5 flex items-center justify-center shrink-0">
                        <Image
                          src={sku?.image_url || "/images/products/pantry.jpg"}
                          alt={ing.name}
                          width={34}
                          height={34}
                          className="h-8 w-8 object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1C1C1C] capitalize truncate">
                          {ing.name}
                        </div>
                        <div className="text-[11px] text-[#666666]">
                          Need {ing.quantity} {ing.unit} (~₹
                          {ing.estimated_cost_inr.toFixed(0)})
                        </div>
                      </div>
                    </div>

                    {sku && (
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-[#666666] hidden sm:inline">
                          {sku.pack_label} • ₹{sku.price_inr.toFixed(0)}
                        </span>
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
          </section>

          <section className="space-y-2.5">
            <h4 className="text-sm font-bold text-[#1C1C1C]">How to Prepare</h4>
            <ol className="space-y-2.5">
              {meal.preparation_steps.map((step, i) => (
                <li
                  key={i}
                  className="flex gap-3 rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-3 text-xs text-[#1C1C1C] leading-relaxed"
                >
                  <span className="font-bold text-[#0C831F] shrink-0">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          {meal.storage_tip && (
            <section className="rounded-lg border border-[#EEEEEE] bg-[#F8F8F8] p-3.5 text-xs">
              <div className="font-bold text-[#1C1C1C]">Storage Tip</div>
              <p className="text-[#666666] mt-1">{meal.storage_tip}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
