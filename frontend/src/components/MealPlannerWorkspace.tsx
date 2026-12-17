"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AgentStreamEvent,
  CartResponse,
  IngredientMatchInput,
  MealItem,
  MealPlanRequest,
  MealPlanResponse,
  PantryItem,
  ProductSKU,
  SavedPlanSummary,
} from "@/types/mealPlan";
import SavedPlansSidebar from "@/components/SavedPlansSidebar";
import PlannerForm from "@/components/PlannerForm";
import AgentTimeline from "@/components/AgentTimeline";
import MealPlanView from "@/components/MealPlanView";
import GroceryListPanel from "@/components/GroceryListPanel";
import BatchPrepGuide from "@/components/BatchPrepGuide";
import { getHeroDishImages } from "@/lib/dishImage";
import { CalendarDays, ChefHat, SlidersHorizontal, X } from "lucide-react";

export type ResultTab = "meals" | "groceries" | "prep";

interface MealPlannerWorkspaceProps {
  savedPlans: SavedPlanSummary[];
  activePlan: MealPlanResponse | null;
  activeTab: ResultTab;
  onTabChange: (tab: ResultTab) => void;
  events: AgentStreamEvent[];
  isGenerating: boolean;
  allProducts: ProductSKU[];
  cart: CartResponse;
  pantry: PantryItem[];
  cartIngredientsForPlan: string[];
  onClearCartIngredients: () => void;
  onGenerate: (req: MealPlanRequest) => Promise<void>;
  onSelectSaved: (planId: string) => Promise<void>;
  onDeleteSaved: (planId: string) => Promise<void>;
  onSelectMeal: (meal: MealItem, dayNumber: number) => void;
  onSwapMeal: (dayNumber: number, mealId: string, preference?: string) => Promise<void>;
  onOrderIngredients: (ingredients: IngredientMatchInput[], label?: string) => Promise<void>;
  onUpdateCartQty: (skuId: string, qty: number) => Promise<void>;
  cookedMealIds: string[];
  swappingMealId: string | null;
  isOrderingToCart: boolean;
}

const CUISINE_DISPLAY: Record<string, string> = {
  north_indian: "NORTH INDIAN",
  south_indian: "SOUTH INDIAN",
};

export default function MealPlannerWorkspace({
  savedPlans,
  activePlan,
  activeTab,
  onTabChange,
  events,
  isGenerating,
  allProducts,
  cart,
  pantry,
  cartIngredientsForPlan,
  onClearCartIngredients,
  onGenerate,
  onSelectSaved,
  onDeleteSaved,
  onSelectMeal,
  onSwapMeal,
  onOrderIngredients,
  onUpdateCartQty,
  cookedMealIds,
  swappingMealId,
  isOrderingToCart,
}: MealPlannerWorkspaceProps) {
  const [isFormExpanded, setIsFormExpanded] = useState<boolean>(!activePlan);
  const [grocerySummary, setGrocerySummary] = useState<{
    missingCount: number;
    missingCostInr: number;
    ownedCount: number;
  } | null>(null);

  useEffect(() => {
    if (!activePlan || isGenerating || cartIngredientsForPlan.length > 0) {
      setIsFormExpanded(true);
    }
  }, [activePlan, isGenerating, cartIngredientsForPlan.length]);

  useEffect(() => {
    setGrocerySummary(null);
  }, [activePlan?.plan_id]);

  const handleEffectiveSummaryChange = useCallback(
    (summary: {
      missingCount: number;
      missingCostInr: number;
      ownedCount: number;
    }) => {
      setGrocerySummary(summary);
    },
    []
  );

  const heroImages = useMemo(
    () => (activePlan ? getHeroDishImages(activePlan) : []),
    [activePlan]
  );

  const handleSubmitForm = async (req: MealPlanRequest) => {
    await onGenerate(req);
    setIsFormExpanded(false);
  };

  const displayGroceriesCost = activePlan
    ? Math.round(
        grocerySummary?.missingCostInr ??
          activePlan.net_checkout_cost_inr ??
          activePlan.total_estimated_cost_inr
      )
    : 0;
  const budgetInr = activePlan ? Math.round(activePlan.request.budget_inr) : 0;
  const budgetDiff = budgetInr - displayGroceriesCost;
  const budgetPct =
    budgetInr > 0
      ? Math.min(100, Math.max(4, Math.round((displayGroceriesCost / budgetInr) * 100)))
      : 0;

  return (
    <div className="space-y-6 pb-14">
      {isFormExpanded && (
        <div className="space-y-3 animate-fade-slide-up">
          {activePlan && !isGenerating && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsFormExpanded(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD7] bg-white px-3 py-1.5 text-xs font-bold text-[#4F4F4F] hover:text-[#1C1C1C] active:scale-[0.98] transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Back to plan
              </button>
            </div>
          )}
          <PlannerForm
            onSubmit={handleSubmitForm}
            isGenerating={isGenerating}
            cartIngredients={cartIngredientsForPlan}
            onClearCartIngredients={onClearCartIngredients}
            products={allProducts}
            pantry={pantry}
          />
        </div>
      )}

      <AgentTimeline events={events} isGenerating={isGenerating} />

      {activePlan && (
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
          {/* LEFT MAIN COLUMN: Deep Green Hero + Multi-Column Day Cards */}
          <div className="space-y-5 min-w-0">
            {/* Deep Green Hero Card */}
            <div className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B5D1E] via-[#0B6620] to-[#084D18] p-5 sm:p-6 text-white shadow-[0_8px_28px_rgba(11,93,30,0.2)] animate-fade-slide-up">
              {/* Subtle radial ambient highlight */}
              <div className="pointer-events-none absolute -top-16 -right-12 h-56 w-56 rounded-full bg-[#9BE2AB]/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />

              <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex-1 min-w-0 space-y-3">
                  <div className="text-[11px] font-extrabold tracking-[0.09em] uppercase text-[#9BE2AB]">
                    {CUISINE_DISPLAY[activePlan.request.cuisine_style] ||
                      activePlan.request.cuisine_style}{" "}
                    · {activePlan.request.diet_type === "veg" ? "VEG" : "NON-VEG"} ·{" "}
                    {activePlan.request.people}{" "}
                    {activePlan.request.people === 1 ? "PERSON" : "PEOPLE"} ·{" "}
                    {activePlan.request.days}{" "}
                    {activePlan.request.days === 1 ? "DAY" : "DAYS"}
                  </div>

                  <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-white leading-tight">
                    Your meal plan is ready
                  </h1>

                  {/* Budget Progress Bar */}
                  <div className="space-y-1.5 max-w-md pt-0.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs sm:text-[13px]">
                      <span className="font-semibold text-white/95 tabular-nums">
                        Groceries ₹{displayGroceriesCost.toLocaleString("en-IN")} of ₹
                        {budgetInr.toLocaleString("en-IN")}
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          budgetDiff >= 0 ? "text-[#9BE2AB]" : "text-[#F8CB46]"
                        }`}
                      >
                        {budgetDiff >= 0
                          ? `₹${budgetDiff.toLocaleString("en-IN")} left`
                          : `₹${Math.abs(budgetDiff).toLocaleString("en-IN")} over`}
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                      <div
                        className={`relative h-full rounded-full transition-all duration-700 ease-out overflow-hidden ${
                          budgetDiff >= 0 ? "bg-[#E9B949]" : "bg-orange-400"
                        }`}
                        style={{ width: `${budgetPct}%` }}
                      >
                        <span className="animate-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Overlapping Real Dish Photos with interactive fan-out */}
                {heroImages.length > 0 && (
                  <div className="flex items-center justify-center sm:justify-end shrink-0 pt-1 sm:pt-0">
                    <div className="flex items-center">
                      {heroImages[0] && (
                        <div className="relative w-[74px] h-[74px] sm:w-[84px] sm:h-[84px] rounded-2xl overflow-hidden border-[3px] border-[#F6E6CA] bg-[#FBF2E1] shadow-md -mr-3.5 z-0 -rotate-2 transition-all duration-300 ease-out group-hover:-rotate-6 group-hover:-translate-x-1.5">
                          <Image
                            src={heroImages[0].src}
                            alt={heroImages[0].alt}
                            fill
                            sizes="84px"
                            className="object-cover"
                          />
                        </div>
                      )}
                      {heroImages[1] && (
                        <div className="relative w-[86px] h-[86px] sm:w-[98px] sm:h-[98px] rounded-2xl overflow-hidden border-[3px] border-white bg-white shadow-xl z-10 transition-all duration-300 ease-out group-hover:scale-105 group-hover:-translate-y-1">
                          <Image
                            src={heroImages[1].src}
                            alt={heroImages[1].alt}
                            fill
                            sizes="98px"
                            className="object-cover"
                          />
                        </div>
                      )}
                      {heroImages[2] && (
                        <div className="relative w-[74px] h-[74px] sm:w-[84px] sm:h-[84px] rounded-2xl overflow-hidden border-[3px] border-[#DDF0E2] bg-[#EBF7EE] shadow-md -ml-3.5 z-0 rotate-2 transition-all duration-300 ease-out group-hover:rotate-6 group-hover:translate-x-1.5">
                          <Image
                            src={heroImages[2].src}
                            alt={heroImages[2].alt}
                            fill
                            sizes="84px"
                            className="object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Day Grid or Batch Prep */}
            {activeTab === "prep" ? (
              <BatchPrepGuide tasks={activePlan.batch_prep_guide} />
            ) : (
              <MealPlanView
                days={activePlan.days}
                cuisineStyle={activePlan.request.cuisine_style}
                onSelectMeal={onSelectMeal}
                onSwapMeal={onSwapMeal}
                cookedMealIds={cookedMealIds}
                swappingMealId={swappingMealId}
              />
            )}

            {/* Clean Bottom Toolbar: Customize New Plan + Batch Prep + Pantry Rescue */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE6DD]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD7] bg-white hover:border-[#0B7D1E] px-3.5 py-2 text-xs font-bold text-[#1C1C1C] transition cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0B7D1E]" />
                  {isFormExpanded ? "Hide customizer" : "Customize / New plan"}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onTabChange(activeTab === "prep" ? "meals" : "prep")
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    activeTab === "prep"
                      ? "border-[#0B7D1E] bg-[#0B7D1E] text-white"
                      : "border-[#E2DFD7] bg-white hover:border-[#0B7D1E] text-[#1C1C1C]"
                  }`}
                >
                  {activeTab === "prep" ? (
                    <>
                      <CalendarDays className="w-3.5 h-3.5" />
                      Back to Meal Plan
                    </>
                  ) : (
                    <>
                      <ChefHat className="w-3.5 h-3.5 text-[#0B7D1E]" />
                      Batch Prep Guide ({activePlan.batch_prep_guide.length})
                    </>
                  )}
                </button>
              </div>

              {activePlan.pantry_rescued_items &&
                activePlan.pantry_rescued_items.length > 0 && (
                  <div className="text-[11.5px] font-semibold text-[#0B7D1E]">
                    Pantry rescue: {activePlan.pantry_rescued_items.slice(0, 4).join(", ")}
                  </div>
                )}
            </div>

            {/* Saved Plans Strip tucked neatly at the bottom */}
            <SavedPlansSidebar
              plans={savedPlans}
              activePlanId={activePlan?.plan_id ?? null}
              onSelectPlan={(planId) => {
                setIsFormExpanded(false);
                return onSelectSaved(planId);
              }}
              onDeletePlan={onDeleteSaved}
            />
          </div>

          {/* RIGHT STICKY SIDEBAR: Missing groceries */}
          <GroceryListPanel
            items={activePlan.grocery_list}
            products={allProducts}
            cart={cart}
            pantry={pantry}
            onUpdateCartQty={onUpdateCartQty}
            totalCostInr={activePlan.total_estimated_cost_inr}
            budgetInr={activePlan.request.budget_inr}
            budgetStatus={activePlan.budget_status}
            onOrderMissing={(missing) => onOrderIngredients(missing, "meal plan")}
            isOrderingToCart={isOrderingToCart}
            onEffectiveSummaryChange={handleEffectiveSummaryChange}
          />
        </section>
      )}
    </div>
  );
}
