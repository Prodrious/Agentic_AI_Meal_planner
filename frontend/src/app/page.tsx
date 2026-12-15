"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AgentStreamEvent,
  CartResponse,
  IngredientMatchInput,
  MealItem,
  MealPlanRequest,
  MealPlanResponse,
  OrderResponse,
  PantryItem,
  ProductSKU,
  SavedPlanSummary,
} from "@/types/mealPlan";
import {
  checkoutCart,
  clearCart,
  deletePantryItem,
  deleteSavedPlan,
  fetchCart,
  fetchCookedMeals,
  fetchOrders,
  fetchPantry,
  fetchPlanById,
  fetchProducts,
  fetchSavedPlans,
  generatePlanStream,
  markMealCooked,
  matchIngredientsToCart,
  setCartItem,
  swapMealInPlan,
  upsertPantryItem,
} from "@/lib/api";
import StoreHeader, { AppMode } from "@/components/StoreHeader";
import StorefrontView from "@/components/StorefrontView";
import CartDrawer from "@/components/CartDrawer";
import PantryDrawer from "@/components/PantryDrawer";
import PlannerForm from "@/components/PlannerForm";
import AgentTimeline from "@/components/AgentTimeline";
import MealPlanView from "@/components/MealPlanView";
import RecipeDrawer from "@/components/RecipeDrawer";
import GroceryListPanel from "@/components/GroceryListPanel";
import BatchPrepGuide from "@/components/BatchPrepGuide";
import SavedPlansSidebar from "@/components/SavedPlansSidebar";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

type ResultTab = "meals" | "groceries" | "prep";

const EMPTY_CART: CartResponse = {
  items: [],
  total_items: 0,
  subtotal_inr: 0,
  total_mrp_inr: 0,
  total_savings_inr: 0,
};

export default function HomePage() {
  const [mode, setMode] = useState<AppMode>("store");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [allProducts, setAllProducts] = useState<ProductSKU[]>([]);
  const [products, setProducts] = useState<ProductSKU[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartResponse>(EMPTY_CART);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderResponse | null>(null);
  const [recentOrders, setRecentOrders] = useState<OrderResponse[]>([]);
  const [isOrderingToCart, setIsOrderingToCart] = useState(false);

  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [isPantryOpen, setIsPantryOpen] = useState(false);
  const [cookedMealIds, setCookedMealIds] = useState<string[]>([]);
  const [consumingMealId, setConsumingMealId] = useState<string | null>(null);

  const [savedPlans, setSavedPlans] = useState<SavedPlanSummary[]>([]);
  const [activePlan, setActivePlan] = useState<MealPlanResponse | null>(null);
  const [events, setEvents] = useState<AgentStreamEvent[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<ResultTab>("meals");
  const [drawerMeal, setDrawerMeal] = useState<{
    meal: MealItem;
    dayNumber: number;
  } | null>(null);
  const [swappingMealId, setSwappingMealId] = useState<string | null>(null);
  const [cartIngredientsForPlan, setCartIngredientsForPlan] = useState<string[]>([]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4500);
  };

  const loadHistory = async () => {
    try {
      const list = await fetchSavedPlans();
      setSavedPlans(list);
    } catch {
      // Backend might be offline during static render
    }
  };

  const loadInitialCatalogAndCart = useCallback(async () => {
    try {
      const [fullCatalog, currentCart, ords, pantryItems] = await Promise.all([
        fetchProducts(),
        fetchCart(),
        fetchOrders(),
        fetchPantry(),
      ]);
      setAllProducts(fullCatalog);
      setCart(currentCart);
      setRecentOrders(ords);
      setPantry(pantryItems);
    } catch {
      // Handled gracefully if backend is offline
    }
  }, []);

  const loadFilteredProducts = useCallback(async () => {
    setIsLoadingProducts(true);
    try {
      const prods = await fetchProducts(selectedCategory, searchQuery);
      setProducts(prods);
    } catch {
      // Handled gracefully if backend is offline
    } finally {
      setIsLoadingProducts(false);
    }
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    loadHistory();
    loadInitialCatalogAndCart();
  }, [loadInitialCatalogAndCart]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFilteredProducts();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadFilteredProducts]);

  const handleUpdateCartQty = async (skuId: string, qty: number) => {
    setErrorMsg(null);
    setConfirmedOrder(null);
    try {
      const updated = await setCartItem(skuId, Math.max(0, qty));
      setCart(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update cart.");
    }
  };

  const handleClearCart = async () => {
    try {
      const cleared = await clearCart();
      setCart(cleared);
      setConfirmedOrder(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to clear cart.");
    }
  };

  const handleCheckout = async () => {
    setIsCheckingOut(true);
    setErrorMsg(null);
    try {
      const order = await checkoutCart();
      setConfirmedOrder(order);
      setCart(EMPTY_CART);
      const [ords, updatedPantry] = await Promise.all([fetchOrders(), fetchPantry()]);
      setRecentOrders(ords);
      setPantry(updatedPantry);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleUpsertPantry = async (
    name: string,
    quantity: number,
    unit: string
  ) => {
    setErrorMsg(null);
    try {
      const updated = await upsertPantryItem(name, quantity, unit);
      setPantry(updated);
      showToast(`Updated ${name} in Home Pantry.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update pantry.");
    }
  };

  const handleDeletePantry = async (canonicalIngredient: string) => {
    setErrorMsg(null);
    try {
      const updated = await deletePantryItem(canonicalIngredient);
      setPantry(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove pantry item.");
    }
  };

  const handleMarkCooked = async (dayNumber: number, mealId: string) => {
    if (!activePlan) return;
    setConsumingMealId(mealId);
    setErrorMsg(null);
    try {
      const res = await markMealCooked(activePlan.plan_id, dayNumber, mealId);
      setPantry(res.pantry);
      setCookedMealIds(res.cooked_meal_ids);
      showToast(res.agent_summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update pantry.");
    } finally {
      setConsumingMealId(null);
    }
  };

  const handleMatchAndAddToCart = async (
    ingredients: IngredientMatchInput[],
    label?: string
  ) => {
    setIsOrderingToCart(true);
    setErrorMsg(null);
    setConfirmedOrder(null);
    try {
      const res = await matchIngredientsToCart(ingredients, true);
      setCart(res.cart);
      const skipped =
        res.unmatched.length > 0 ? ` (${res.unmatched.length} unmatched skipped)` : "";
      showToast(
        `Added ${res.added_packs} packs${label ? ` for ${label}` : ""} to cart${skipped}.`
      );
      setDrawerMeal(null);
      setIsCartOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not match ingredients to store."
      );
    } finally {
      setIsOrderingToCart(false);
    }
  };

  const handlePlanWithCart = (ingredients: string[]) => {
    const unique = Array.from(new Set(ingredients));
    setCartIngredientsForPlan(unique);
    setIsCartOpen(false);
    setIsPantryOpen(false);
    setMode("planner");
    showToast(`Loaded ${unique.length} items into Meal Planner.`);
  };

  const handleGenerate = async (req: MealPlanRequest) => {
    setErrorMsg(null);
    setEvents([]);
    setIsGenerating(true);
    try {
      const plan = await generatePlanStream(req, (ev) => {
        setEvents((prev) => [...prev, ev]);
      });
      setActivePlan(plan);
      setCookedMealIds([]);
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
      const [plan, cooked] = await Promise.all([
        fetchPlanById(planId),
        fetchCookedMeals(planId),
      ]);
      setActivePlan(plan);
      setCookedMealIds(cooked);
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
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader
        mode={mode}
        onModeChange={setMode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cartCount={cart.total_items}
        cartTotal={cart.subtotal_inr}
        onOpenCart={() => {
          setConfirmedOrder(null);
          setIsCartOpen(true);
        }}
        pantryCount={pantry.length}
        onOpenPantry={() => setIsPantryOpen(true)}
      />

      {(toastMsg || errorMsg) && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md space-y-2">
          {toastMsg && (
            <div className="rounded-lg border border-[#0C831F]/30 bg-white shadow-lg px-4 py-3 text-xs font-semibold text-[#1C1C1C] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0C831F] shrink-0" />
                <span>{toastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                className="text-[#666666] hover:text-[#1C1C1C] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 shadow-lg px-4 py-3 text-xs font-semibold text-rose-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-700 hover:text-rose-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <main className="max-w-[1280px] w-full mx-auto px-4 lg:px-6 py-6 flex-1">
        {mode === "store" ? (
          <StorefrontView
            products={products}
            isLoading={isLoadingProducts}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            searchQuery={searchQuery}
            cart={cart}
            onUpdateQty={handleUpdateCartQty}
            onOpenPlanner={() => setMode("planner")}
            recentOrders={recentOrders}
            activePlan={activePlan}
          />
        ) : (
          <div className="space-y-6 pb-12">
            <SavedPlansSidebar
              plans={savedPlans}
              activePlanId={activePlan?.plan_id ?? null}
              onSelectPlan={handleSelectSaved}
              onDeletePlan={handleDeleteSaved}
            />

            <PlannerForm
              onSubmit={handleGenerate}
              isGenerating={isGenerating}
              cartIngredients={cartIngredientsForPlan}
              onClearCartIngredients={() => setCartIngredientsForPlan([])}
              products={allProducts}
              pantry={pantry}
            />

            <AgentTimeline events={events} isGenerating={isGenerating} />

            {activePlan && (
              <section className="space-y-5">
                <div className="rounded-xl border border-[#E8E8E8] bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#1C1C1C] capitalize">
                      {activePlan.request.cuisine_style.replace("_", " ")} •{" "}
                      {activePlan.request.days} Days • {activePlan.request.people} People •{" "}
                      {activePlan.request.meals_per_day} Meals/Day
                    </div>
                    {activePlan.agent_notes && (
                      <p className="text-xs text-[#666666] max-w-2xl">
                        {activePlan.agent_notes}
                      </p>
                    )}
                    {activePlan.pantry_rescued_items &&
                      activePlan.pantry_rescued_items.length > 0 && (
                        <p className="text-xs font-semibold text-[#0C831F]">
                          Using from Home Pantry: {activePlan.pantry_rescued_items.join(", ")} (saves ~₹
                          {(activePlan.pantry_savings_inr ?? 0).toFixed(0)})
                        </p>
                      )}
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="text-right">
                      <div className="text-xs text-[#666666]">
                        {activePlan.budget_status === "within_budget"
                          ? "Within Budget"
                          : "Tight Overrun"}
                      </div>
                      {(activePlan.pantry_savings_inr ?? 0) > 0 &&
                      activePlan.net_checkout_cost_inr != null ? (
                        <div>
                          <div className="text-lg font-extrabold text-[#1C1C1C]">
                            Net ₹{activePlan.net_checkout_cost_inr.toFixed(0)}
                            <span className="text-xs font-normal text-[#828282] ml-1">
                              / ₹{activePlan.request.budget_inr.toFixed(0)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#666666]">
                            Recipe value ₹{activePlan.total_estimated_cost_inr.toFixed(0)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-lg font-extrabold text-[#1C1C1C]">
                          ₹{activePlan.total_estimated_cost_inr.toFixed(0)}
                          <span className="text-xs font-normal text-[#828282] ml-1">
                            / ₹{activePlan.request.budget_inr.toFixed(0)}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isOrderingToCart}
                      onClick={() =>
                        handleMatchAndAddToCart(
                          activePlan.grocery_list.map((g) => ({
                            name: g.normalized_name || g.name,
                            quantity: g.total_quantity,
                            unit: g.unit,
                            category: g.category,
                          })),
                          "full meal plan"
                        )
                      }
                      className="rounded-lg bg-[#0C831F] hover:bg-[#096918] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                    >
                      {isOrderingToCart ? "Adding..." : "Add All Groceries to Cart"}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-b border-[#EEEEEE] pb-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("meals")}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === "meals"
                        ? "bg-[#0C831F] text-white"
                        : "text-[#666666] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    Meal Plan &amp; Recipes
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("groceries")}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === "groceries"
                        ? "bg-[#0C831F] text-white"
                        : "text-[#666666] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    Shoppable Grocery List ({activePlan.grocery_list.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("prep")}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                      activeTab === "prep"
                        ? "bg-[#0C831F] text-white"
                        : "text-[#666666] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    Batch Prep ({activePlan.batch_prep_guide.length})
                  </button>
                </div>

                {activeTab === "meals" && (
                  <MealPlanView
                    days={activePlan.days}
                    products={allProducts}
                    onSelectMeal={(meal, dayNumber) => setDrawerMeal({ meal, dayNumber })}
                    onSwapMeal={handleSwapMeal}
                    onOrderDishIngredients={(ings, dishName) =>
                      handleMatchAndAddToCart(ings, dishName)
                    }
                    onMarkCooked={handleMarkCooked}
                    cookedMealIds={cookedMealIds}
                    consumingMealId={consumingMealId}
                    swappingMealId={swappingMealId}
                    isOrderingToCart={isOrderingToCart}
                  />
                )}

                {activeTab === "groceries" && (
                  <GroceryListPanel
                    items={activePlan.grocery_list}
                    products={allProducts}
                    cart={cart}
                    pantry={pantry}
                    onUpdateCartQty={handleUpdateCartQty}
                    totalCostInr={activePlan.total_estimated_cost_inr}
                    budgetInr={activePlan.request.budget_inr}
                    budgetStatus={activePlan.budget_status}
                    onOrderMissing={(missing) =>
                      handleMatchAndAddToCart(missing, "meal plan")
                    }
                    isOrderingToCart={isOrderingToCart}
                  />
                )}

                {activeTab === "prep" && (
                  <BatchPrepGuide tasks={activePlan.batch_prep_guide} />
                )}
              </section>
            )}
          </div>
        )}
      </main>

      <RecipeDrawer
        meal={drawerMeal?.meal ?? null}
        dayNumber={drawerMeal?.dayNumber ?? null}
        products={allProducts}
        cart={cart}
        onUpdateCartQty={handleUpdateCartQty}
        onClose={() => setDrawerMeal(null)}
        onOrderDishIngredients={(ings, dishName) =>
          handleMatchAndAddToCart(ings, dishName)
        }
        isOrderingToCart={isOrderingToCart}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateCartQty}
        onClearCart={handleClearCart}
        onCheckout={handleCheckout}
        isCheckingOut={isCheckingOut}
        confirmedOrder={confirmedOrder}
        onPlanWithCart={handlePlanWithCart}
        onOpenPantry={() => setIsPantryOpen(true)}
      />

      <PantryDrawer
        isOpen={isPantryOpen}
        onClose={() => setIsPantryOpen(false)}
        pantry={pantry}
        onUpsertItem={handleUpsertPantry}
        onDeleteItem={handleDeletePantry}
        onPlanWithPantry={handlePlanWithCart}
      />
    </div>
  );
}
