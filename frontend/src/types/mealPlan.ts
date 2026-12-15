export type CuisineStyle = "kerala" | "north_indian" | "south_indian";
export type DietType = "veg" | "non_veg";
export type IngredientCategory =
  | "produce"
  | "protein"
  | "dairy"
  | "grains"
  | "spices_oils"
  | "pantry";

export interface MealPlanRequest {
  budget_inr: number;
  days: number;
  people: number;
  meals_per_day: number;
  diet_type: DietType;
  cuisine_style: CuisineStyle;
  preferred_ingredients?: string[];
  use_pantry?: boolean;
}

export interface IngredientItem {
  name: string;
  quantity: number;
  unit: string;
  category: IngredientCategory;
  estimated_cost_inr: number;
}

export interface MealItem {
  meal_id: string;
  slot: string;
  dish_name: string;
  short_description: string;
  prep_time_mins: number;
  cook_time_mins: number;
  servings: number;
  ingredients: IngredientItem[];
  preparation_steps: string[];
  storage_tip: string;
  estimated_cost_inr: number;
  is_veg: boolean;
}

export interface DayPlan {
  day_number: number;
  meals: MealItem[];
  day_total_inr: number;
}

export interface GroceryItem {
  name: string;
  normalized_name: string;
  total_quantity: number;
  unit: string;
  category: IngredientCategory;
  estimated_cost_inr: number;
  price_source: "curated" | "category_fallback";
}

export interface BatchPrepTask {
  task_title: string;
  prep_day: string;
  duration_mins: number;
  applies_to_meals: string[];
  instructions: string[];
  storage_method: string;
  shelf_life: string;
}

export interface MealPlanResponse {
  plan_id: string;
  created_at: string;
  request: MealPlanRequest;
  days: DayPlan[];
  grocery_list: GroceryItem[];
  batch_prep_guide: BatchPrepTask[];
  total_estimated_cost_inr: number;
  budget_status: "within_budget" | "tight_overrun";
  refinement_iterations: number;
  agent_notes: string;
  pantry_rescued_items?: string[];
  pantry_savings_inr?: number;
  net_checkout_cost_inr?: number | null;
}

export interface SavedPlanSummary {
  plan_id: string;
  created_at: string;
  cuisine_style: CuisineStyle;
  diet_type: DietType;
  days: number;
  people: number;
  meals_per_day: number;
  budget_inr: number;
  total_estimated_cost_inr: number;
  budget_status: "within_budget" | "tight_overrun";
}

export interface SwapMealRequest {
  day_number: number;
  meal_id: string;
  user_preference?: string;
}

export interface AgentStreamEvent {
  event: "node_started" | "node_completed" | "budget_audit" | "plan_completed" | "error";
  node?: string;
  message?: string;
  total_cost_inr?: number;
  budget_inr?: number;
  budget_delta_inr?: number;
  within_budget?: boolean;
  retry_count?: number;
  plan?: MealPlanResponse;
}

// --- Quick Commerce Store, Cart & Order Types ---

export interface ProductSKU {
  sku_id: string;
  name: string;
  canonical_ingredient: string;
  category: IngredientCategory;
  pack_size: number;
  pack_unit: string;
  pack_label: string;
  mrp_inr: number;
  price_inr: number;
  discount_pct: number;
  brand: string;
  in_stock: boolean;
  delivery_mins: number;
  image_emoji: string;
  image_url: string;
}

export interface CartItemView {
  sku: ProductSKU;
  quantity: number;
  line_total_inr: number;
  line_mrp_inr: number;
}

export interface CartResponse {
  items: CartItemView[];
  total_items: number;
  subtotal_inr: number;
  total_mrp_inr: number;
  total_savings_inr: number;
}

export interface IngredientMatchInput {
  name: string;
  quantity: number;
  unit: string;
  category: IngredientCategory;
}

export interface MatchedCartLine {
  requested_name: string;
  requested_quantity: number;
  requested_unit: string;
  sku: ProductSKU;
  packs_needed: number;
  line_total_inr: number;
}

export interface MatchIngredientsResponse {
  matched: MatchedCartLine[];
  unmatched: string[];
  added_packs: number;
  cart: CartResponse;
}

export interface OrderItem {
  sku_id: string;
  name: string;
  pack_label: string;
  quantity: number;
  unit_price_inr: number;
  line_total_inr: number;
}

export interface OrderResponse {
  order_id: string;
  created_at: string;
  items: OrderItem[];
  total_inr: number;
  total_savings_inr: number;
  eta_mins: number;
  status: "confirmed";
}

// --- Order-to-Pantry Ledger & Consumption Agent Types ---

export interface PantryItem {
  canonical_ingredient: string;
  display_name: string;
  category: IngredientCategory;
  remaining_qty: number;
  unit: string;
  source: "order" | "manual";
  last_order_id: string | null;
  updated_at: string;
  estimated_expiry_at: string;
  confidence: "high" | "medium" | "low";
  image_url: string;
}

export interface PantryDeduction {
  canonical_ingredient: string;
  display_name: string;
  deducted_qty: number;
  unit: string;
  remaining_qty: number;
}

export interface MarkMealCookedResponse {
  plan_id: string;
  meal_id: string;
  already_cooked: boolean;
  deductions: PantryDeduction[];
  pantry: PantryItem[];
  cooked_meal_ids: string[];
  agent_summary: string;
}

export interface PantryDiffLine {
  grocery_name: string;
  normalized_name: string;
  needed_qty: number;
  needed_unit: string;
  pantry_available_qty: number;
  pantry_unit: string;
  covered_qty: number;
  net_to_buy_qty: number;
  estimated_savings_inr: number;
  fully_covered: boolean;
}

export interface PantryDiffResponse {
  lines: PantryDiffLine[];
  total_estimated_savings_inr: number;
  covered_count: number;
  partial_count: number;
}
