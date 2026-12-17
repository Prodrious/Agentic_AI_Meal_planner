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
import RecipeDrawer from "@/components/RecipeDrawer";
import MealPlannerWorkspace, { ResultTab } from "@/components/MealPlannerWorkspace";
import { DEFAULT_SOUTH_INDIAN_PLAN, DEFAULT_SOUTH_INDIAN_PLAN_ID } from "@/lib/defaultPlan";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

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
  const [activePlan, setActivePlan] = useState<MealPlanResponse | null>(
    DEFAULT_SOUTH_INDIAN_PLAN
  );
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

  const loadHistory = async (autoSelectLatest = false) => {
    try {
      const list = await fetchSavedPlans();
      setSavedPlans(list);
      if (autoSelectLatest && list.length > 0) {
        const [latestPlan, cooked] = await Promise.all([
          fetchPlanById(list[0].plan_id),
          fetchCookedMeals(list[0].plan_id),
        ]);
        setActivePlan(latestPlan);
        setCookedMealIds(cooked);
      }
    } catch {
      // Backend might be offline during static render
    }
  };

  const loadInitialData = useCallback(async () => {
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
      setProducts(await fetchProducts(selectedCategory, searchQuery));
    } catch {
      // Handled gracefully if backend is offline
    } finally {
      setIsLoadingProducts(false);
    }
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    loadHistory(true);
    loadInitialData();
  }, [loadInitialData]);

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
      setCart(await setCartItem(skuId, Math.max(0, qty)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update cart.");
    }
  };

  const handleClearCart = async () => {
    try {
      setCart(await clearCart());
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

  const handleUpsertPantry = async (name: string, quantity: number, unit: string) => {
    setErrorMsg(null);
    try {
      setPantry(await upsertPantryItem(name, quantity, unit));
      showToast(`Updated ${name} in Home Pantry.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update pantry.");
    }
  };

  const handleDeletePantry = async (canonicalIngredient: string) => {
    setErrorMsg(null);
    try {
      setPantry(await deletePantryItem(canonicalIngredient));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove pantry item.");
    }
  };

  const handleMarkCooked = async (dayNumber: number, mealId: string) => {
    if (!activePlan) return;
    if (activePlan.plan_id === DEFAULT_SOUTH_INDIAN_PLAN_ID) {
      setCookedMealIds((prev) =>
        prev.includes(mealId) ? prev : [...prev, mealId]
      );
      showToast("Marked as cooked in sample plan. Generate a custom plan to track live pantry deductions.");
      return;
    }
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

  const handlePlanWithItems = (ingredients: string[]) => {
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
        setActivePlan(DEFAULT_SOUTH_INDIAN_PLAN);
        setCookedMealIds([]);
      }
      await loadHistory(activePlan?.plan_id === planId);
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
    if (activePlan.plan_id === DEFAULT_SOUTH_INDIAN_PLAN_ID) {
      const alternates = [
        {
          dish_name: "Idiappam, coconut milk stew",
          short_description: "Steamed string hoppers paired with gently spiced vegetable stew.",
        },
        {
          dish_name: "Matta rice, avial, rasam",
          short_description: "Wholesome mixed vegetables in yogurt-coconut gravy with pepper rasam.",
        },
        {
          dish_name: "Kerala parippu, cabbage thoran, rice",
          short_description: "Comforting moong dal curry with crisp coconut cabbage stir-fry.",
        },
      ];
      setActivePlan((prev) => {
        if (!prev) return prev;
        const pick =
          alternates.find((a) =>
            preference ? a.dish_name.toLowerCase().includes(preference.toLowerCase()) : false
          ) || alternates[(dayNumber + mealId.length) % alternates.length];
        return {
          ...prev,
          days: prev.days.map((d) =>
            d.day_number !== dayNumber
              ? d
              : {
                  ...d,
                  meals: d.meals.map((m) =>
                    m.meal_id !== mealId
                      ? m
                      : {
                          ...m,
                          dish_name:
                            m.dish_name === pick.dish_name
                              ? "Upma, banana & kadala"
                              : pick.dish_name,
                          short_description: pick.short_description,
                        }
                  ),
                }
          ),
        };
      });
      showToast("Swapped dish in sample plan.");
      return;
    }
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
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        mode === "planner" ? "bg-[#FAF8F3]" : "bg-white"
      }`}
    >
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
            <div className="animate-pop-in rounded-xl border border-[#0C831F]/30 bg-white shadow-lg px-4 py-3 text-xs font-semibold text-[#1C1C1C] flex items-center justify-between gap-3">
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
            <div className="animate-pop-in rounded-xl border border-rose-300 bg-rose-50 shadow-lg px-4 py-3 text-xs font-semibold text-rose-800 flex items-center justify-between gap-3">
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
          <MealPlannerWorkspace
            savedPlans={savedPlans}
            activePlan={activePlan}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            events={events}
            isGenerating={isGenerating}
            allProducts={allProducts}
            cart={cart}
            pantry={pantry}
            cartIngredientsForPlan={cartIngredientsForPlan}
            onClearCartIngredients={() => setCartIngredientsForPlan([])}
            onGenerate={handleGenerate}
            onSelectSaved={handleSelectSaved}
            onDeleteSaved={handleDeleteSaved}
            onSelectMeal={(meal, dayNumber) => setDrawerMeal({ meal, dayNumber })}
            onSwapMeal={handleSwapMeal}
            onOrderIngredients={handleMatchAndAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            cookedMealIds={cookedMealIds}
            swappingMealId={swappingMealId}
            isOrderingToCart={isOrderingToCart}
          />
        )}
      </main>

      <RecipeDrawer
        meal={drawerMeal?.meal ?? null}
        dayNumber={drawerMeal?.dayNumber ?? null}
        cuisineStyle={activePlan?.request.cuisine_style ?? "south_indian"}
        products={allProducts}
        cart={cart}
        onUpdateCartQty={handleUpdateCartQty}
        onClose={() => setDrawerMeal(null)}
        onOrderDishIngredients={(ings, dishName) =>
          handleMatchAndAddToCart(ings, dishName)
        }
        onMarkCooked={handleMarkCooked}
        isCooked={drawerMeal ? cookedMealIds.includes(drawerMeal.meal.meal_id) : false}
        isConsuming={drawerMeal ? consumingMealId === drawerMeal.meal.meal_id : false}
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
        onPlanWithCart={handlePlanWithItems}
        onOpenPantry={() => setIsPantryOpen(true)}
      />

      <PantryDrawer
        isOpen={isPantryOpen}
        onClose={() => setIsPantryOpen(false)}
        pantry={pantry}
        onUpsertItem={handleUpsertPantry}
        onDeleteItem={handleDeletePantry}
        onPlanWithPantry={handlePlanWithItems}
      />
    </div>
  );
}
