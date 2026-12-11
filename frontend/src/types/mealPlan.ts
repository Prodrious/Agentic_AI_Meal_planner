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
