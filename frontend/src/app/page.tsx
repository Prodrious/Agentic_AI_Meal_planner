"use client";

import React, { useEffect, useState } from "react";
import {
  AgentStreamEvent,
  MealItem,
  MealPlanRequest,
  MealPlanResponse,
  SavedPlanSummary,
} from "@/types/mealPlan";
import {
  deleteSavedPlan,
  fetchPlanById,
  fetchSavedPlans,
  generatePlanStream,
  swapMealInPlan,
} from "@/lib/api";
import PlannerForm from "@/components/PlannerForm";
import AgentTimeline from "@/components/AgentTimeline";
import MealPlanView from "@/components/MealPlanView";
import RecipeDrawer from "@/components/RecipeDrawer";
import GroceryListPanel from "@/components/GroceryListPanel";
import BatchPrepGuide from "@/components/BatchPrepGuide";
import SavedPlansSidebar from "@/components/SavedPlansSidebar";
import {
  Calendar,
  ShoppingCart,
  Layers,
  AlertCircle,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

type ResultTab = "meals" | "groceries" | "prep";

export default function HomePage() {
  const [savedPlans, setSavedPlans] = useState<SavedPlanSummary[]>([]);
  const [activePlan, setActivePlan] = useState<MealPlanResponse | null>(null);
  const [events, setEvents] = useState<AgentStreamEvent[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>("meals");
  const [drawerMeal, setDrawerMeal] = useState<{
    meal: MealItem;
    dayNumber: number;
  } | null>(null);
  const [swappingMealId, setSwappingMealId] = useState<string | null>(null);

  const loadHistory = async () => {
    try {
      const list = await fetchSavedPlans();
      setSavedPlans(list);
    } catch {
      // Backend might not be running on initial static render
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleGenerate = async (req: MealPlanRequest) => {
    setErrorMsg(null);
    setEvents([]);
    setIsGenerating(true);
    try {
      const plan = await generatePlanStream(req, (ev) => {
        setEvents((prev) => [...prev, ev]);
      });
      setActivePlan(plan);
      setActiveTab("meals");
      await loadHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate plan.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectSaved = async (planId: string) => {
    setErrorMsg(null);
    try {
      const plan = await fetchPlanById(planId);
      setActivePlan(plan);
      setEvents([]);
      setActiveTab("meals");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load saved plan.");
    }
  };

  const handleDeleteSaved = async (planId: string) => {
    try {
      await deleteSavedPlan(planId);
      if (activePlan?.plan_id === planId) {
        setActivePlan(null);
      }
      await loadHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete plan.");
    }
  };

  const handleSwapMeal = async (
    dayNumber: number,
    mealId: string,
    preference?: string
  ) => {
    if (!activePlan) return;
    setSwappingMealId(mealId);
    setErrorMsg(null);
    try {
      const updated = await swapMealInPlan(activePlan.plan_id, {
        day_number: dayNumber,
        meal_id: mealId,
        user_preference: preference,
      });
      setActivePlan(updated);
      await loadHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to swap meal.");
    } finally {
      setSwappingMealId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-stone-200 bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-600 to-orange-600 text-white font-bold flex items-center justify-center shadow-xs">
              R
            </span>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-stone-900">
                RasoiAgent
              </h1>
              <p className="text-[11px] text-stone-500">
                Agentic Indian Meal Prep &amp; Budget Planner (Groq + LangGraph)
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-stone-600 bg-stone-100 px-3 py-1.5 rounded-full">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            Kerala • North Indian • South Indian
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* Sidebar */}
        <div className="lg:col-span-3 order-2 lg:order-1">
          <SavedPlansSidebar
            plans={savedPlans}
            activePlanId={activePlan?.plan_id ?? null}
            onSelectPlan={handleSelectSaved}
            onDeletePlan={handleDeleteSaved}
          />
        </div>

        {/* Workspace */}
        <div className="lg:col-span-9 order-1 lg:order-2 space-y-6">
          <PlannerForm onSubmit={handleGenerate} isGenerating={isGenerating} />

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <AgentTimeline events={events} isGenerating={isGenerating} />

          {activePlan && (
            <section className="space-y-5">
              {/* Plan Summary Banner */}
              <div className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      {activePlan.request.cuisine_style.replace("_", " ")}
                    </span>
                    <span className="text-stone-300">•</span>
                    <span className="text-xs font-medium text-stone-600">
                      {activePlan.request.days} Days • {activePlan.request.people} People •{" "}
                      {activePlan.request.meals_per_day} Meals/Day
                    </span>
                  </div>
                  {activePlan.agent_notes && (
                    <p className="text-xs text-stone-500 max-w-2xl">
                      {activePlan.agent_notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-stone-500">Audited Total</div>
                    <div className="text-xl font-extrabold text-stone-900">
                      ₹{activePlan.total_estimated_cost_inr.toFixed(0)}
                      <span className="text-xs font-normal text-stone-400 ml-1">
                        / ₹{activePlan.request.budget_inr.toFixed(0)}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                      activePlan.budget_status === "within_budget"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-orange-50 text-orange-800 border border-orange-200"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {activePlan.budget_status === "within_budget"
                      ? "Within Budget"
                      : "Tight Overrun"}
                  </div>
                </div>
              </div>

              {/* Result Tabs */}
              <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("meals")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "meals"
                      ? "bg-amber-600 text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Meal Plan &amp; Recipes
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("groceries")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "groceries"
                      ? "bg-amber-600 text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Grocery List ({activePlan.grocery_list.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("prep")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "prep"
                      ? "bg-amber-600 text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Batch Prep Guide ({activePlan.batch_prep_guide.length})
                </button>
              </div>

              {activeTab === "meals" && (
                <MealPlanView
                  days={activePlan.days}
                  onSelectMeal={(meal, dayNumber) => setDrawerMeal({ meal, dayNumber })}
                  onSwapMeal={handleSwapMeal}
                  swappingMealId={swappingMealId}
                />
              )}

              {activeTab === "groceries" && (
                <GroceryListPanel
                  items={activePlan.grocery_list}
                  totalCostInr={activePlan.total_estimated_cost_inr}
                  budgetInr={activePlan.request.budget_inr}
                  budgetStatus={activePlan.budget_status}
                />
              )}

              {activeTab === "prep" && (
                <BatchPrepGuide tasks={activePlan.batch_prep_guide} />
              )}
            </section>
          )}
        </div>
      </main>

      <RecipeDrawer
        meal={drawerMeal?.meal ?? null}
        dayNumber={drawerMeal?.dayNumber ?? null}
        onClose={() => setDrawerMeal(null)}
      />
    </div>
  );
}
