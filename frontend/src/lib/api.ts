import {
  AgentStreamEvent,
  CartResponse,
  IngredientCategory,
  IngredientMatchInput,
  MarkMealCookedResponse,
  MatchIngredientsResponse,
  MealPlanRequest,
  MealPlanResponse,
  OrderResponse,
  PantryDiffResponse,
  PantryItem,
  ProductSKU,
  SavedPlanSummary,
  SwapMealRequest,
} from "@/types/mealPlan";

function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    return `http://${window.location.hostname}:8000`;
  }
  return "http://localhost:8000";
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return data.detail[0].msg;
    }
  } catch {
    // ignore json parse errors
  }
  return fallback;
}

export async function generatePlanStream(
  request: MealPlanRequest,
  onEvent: (event: AgentStreamEvent) => void
): Promise<MealPlanResponse> {
  const response = await fetch(`${getApiBase()}/api/plans/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok || !response.body) {
    const errText = await response.text();
    throw new Error(errText || `Failed to generate plan (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedPlan: MealPlanResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const line = part
        .split("\n")
        .find((l) => l.startsWith("data: "));
      if (!line) continue;

      const payload = JSON.parse(line.slice(6)) as AgentStreamEvent;
      onEvent(payload);

      if (payload.event === "error") {
        throw new Error(payload.message || "Agent execution failed.");
      }
      if (payload.event === "plan_completed" && payload.plan) {
        completedPlan = payload.plan;
      }
    }
  }

  if (!completedPlan) {
    throw new Error("Stream ended before returning a completed meal plan.");
  }
  return completedPlan;
}

export async function fetchSavedPlans(): Promise<SavedPlanSummary[]> {
  const res = await fetch(`${getApiBase()}/api/plans`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load saved plans."));
  return res.json();
}

export async function fetchPlanById(planId: string): Promise<MealPlanResponse> {
  const res = await fetch(`${getApiBase()}/api/plans/${planId}`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load selected plan."));
  return res.json();
}

export async function swapMealInPlan(
  planId: string,
  swapReq: SwapMealRequest
): Promise<MealPlanResponse> {
  const res = await fetch(`${getApiBase()}/api/plans/${planId}/swap-meal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(swapReq),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Failed to swap meal."));
  }
  return res.json();
}

export async function deleteSavedPlan(planId: string): Promise<void> {
  const res = await fetch(`${getApiBase()}/api/plans/${planId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to delete saved plan."));
}

// --- Quick Commerce Store, Cart & Order APIs ---

export async function fetchProducts(
  category?: string,
  search?: string
): Promise<ProductSKU[]> {
  const params = new URLSearchParams();
  if (category && category !== "all") params.set("category", category);
  if (search && search.trim()) params.set("search", search.trim());
  const query = params.toString();
  const res = await fetch(`${getApiBase()}/api/store/products${query ? `?${query}` : ""}`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load store products."));
  return res.json();
}

export async function fetchCart(): Promise<CartResponse> {
  const res = await fetch(`${getApiBase()}/api/store/cart`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load cart."));
  return res.json();
}

export async function setCartItem(
  skuId: string,
  quantity: number
): Promise<CartResponse> {
  const res = await fetch(`${getApiBase()}/api/store/cart/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sku_id: skuId, quantity }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to update cart item."));
  return res.json();
}

export async function clearCart(): Promise<CartResponse> {
  const res = await fetch(`${getApiBase()}/api/store/cart`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to clear cart."));
  return res.json();
}

export async function matchIngredientsToCart(
  ingredients: IngredientMatchInput[],
  addToCart = true
): Promise<MatchIngredientsResponse> {
  const res = await fetch(`${getApiBase()}/api/store/cart/match-ingredients`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ingredients, add_to_cart: addToCart }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Failed to match ingredients to store items."));
  }
  return res.json();
}

export async function checkoutCart(): Promise<OrderResponse> {
  const res = await fetch(`${getApiBase()}/api/store/checkout`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Checkout failed."));
  }
  return res.json();
}

export async function fetchOrders(): Promise<OrderResponse[]> {
  const res = await fetch(`${getApiBase()}/api/store/orders`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load orders."));
  return res.json();
}

// --- Order-to-Pantry Ledger & Consumption Agent APIs ---

export async function fetchPantry(): Promise<PantryItem[]> {
  const res = await fetch(`${getApiBase()}/api/store/pantry`);
  if (!res.ok) throw new Error(await parseError(res, "Could not load pantry."));
  return res.json();
}

export async function upsertPantryItem(
  name: string,
  quantity: number,
  unit: string,
  category: IngredientCategory = "pantry"
): Promise<PantryItem[]> {
  const res = await fetch(`${getApiBase()}/api/store/pantry/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, quantity, unit, category }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Could not update pantry item."));
  return res.json();
}

export async function deletePantryItem(canonicalIngredient: string): Promise<PantryItem[]> {
  const res = await fetch(
    `${getApiBase()}/api/store/pantry/items/${encodeURIComponent(canonicalIngredient)}`,
    { method: "DELETE" }
  );
  if (!res.ok) throw new Error(await parseError(res, "Could not remove pantry item."));
  return res.json();
}

export async function fetchPantryDiff(
  items: IngredientMatchInput[]
): Promise<PantryDiffResponse> {
  const res = await fetch(`${getApiBase()}/api/store/pantry/diff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Could not check pantry diff."));
  return res.json();
}

export async function fetchCookedMeals(planId: string): Promise<string[]> {
  const res = await fetch(`${getApiBase()}/api/store/pantry/cooked/${planId}`);
  if (!res.ok) return [];
  return res.json();
}

export async function markMealCooked(
  planId: string,
  dayNumber: number,
  mealId: string
): Promise<MarkMealCookedResponse> {
  const res = await fetch(`${getApiBase()}/api/store/pantry/consume-meal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      plan_id: planId,
      day_number: dayNumber,
      meal_id: mealId,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to mark meal cooked."));
  return res.json();
}
