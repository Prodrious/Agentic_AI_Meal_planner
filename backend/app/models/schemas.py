from typing import Literal
from pydantic import BaseModel, Field

CuisineStyle = Literal["kerala", "north_indian", "south_indian"]
DietType = Literal["veg", "non_veg"]
IngredientCategory = Literal[
    "produce",
    "protein",
    "dairy",
    "grains",
    "spices_oils",
    "pantry",
]
UnitType = Literal["g", "kg", "ml", "l", "pcs", "tbsp", "tsp", "cup", "bunch"]


class MealPlanRequest(BaseModel):
    """User inputs specifying budget, duration, household size, diet, and regional style."""

    budget_inr: float = Field(..., gt=0, description="Total food budget in INR")
    days: int = Field(..., ge=1, le=30, description="Number of days to plan")
    people: int = Field(..., ge=1, le=20, description="Number of people")
    meals_per_day: int = Field(..., ge=1, le=5, description="Meals per day")
    diet_type: DietType
    cuisine_style: CuisineStyle
    preferred_ingredients: list[str] = Field(
        default_factory=list,
        description="Optional ingredients from the user's cart or pantry to prioritize",
    )
    use_pantry: bool = Field(
        default=True,
        description="Inspect home pantry for expiring/leftover ingredients and deduct from net checkout cost",
    )


class IngredientItem(BaseModel):
    """Single scaled ingredient in a dish."""

    name: str
    quantity: float = Field(..., ge=0)
    unit: str
    category: IngredientCategory = "pantry"
    estimated_cost_inr: float = 0.0


class MealItem(BaseModel):
    """Single meal with scaled ingredients and step-by-step preparation guide."""

    meal_id: str
    slot: str
    dish_name: str
    short_description: str
    prep_time_mins: int = Field(..., ge=0)
    cook_time_mins: int = Field(..., ge=0)
    servings: int = Field(..., ge=1)
    ingredients: list[IngredientItem]
    preparation_steps: list[str]
    storage_tip: str
    estimated_cost_inr: float = 0.0
    is_veg: bool = True


class DayPlan(BaseModel):
    """Meals for a single day."""

    day_number: int = Field(..., ge=1)
    meals: list[MealItem]
    day_total_inr: float = 0.0


class GroceryItem(BaseModel):
    """Consolidated grocery list item aggregated across the whole plan."""

    name: str
    normalized_name: str
    total_quantity: float
    unit: str
    category: IngredientCategory
    estimated_cost_inr: float
    price_source: Literal["curated", "category_fallback"] = "curated"


class BatchPrepTask(BaseModel):
    """Make-ahead prep task reducing daily cooking effort."""

    task_title: str
    prep_day: str
    duration_mins: int = Field(..., ge=1)
    applies_to_meals: list[str]
    instructions: list[str]
    storage_method: str
    shelf_life: str


class MealPlanResponse(BaseModel):
    """Complete generated and cost-audited meal prep plan."""

    plan_id: str
    created_at: str
    request: MealPlanRequest
    days: list[DayPlan]
    grocery_list: list[GroceryItem]
    batch_prep_guide: list[BatchPrepTask]
    total_estimated_cost_inr: float
    budget_status: Literal["within_budget", "tight_overrun"]
    refinement_iterations: int = 0
    agent_notes: str = ""
    pantry_rescued_items: list[str] = Field(default_factory=list)
    pantry_savings_inr: float = 0.0
    net_checkout_cost_inr: float | None = None


class SavedPlanSummary(BaseModel):
    """Lightweight summary for plan history sidebar."""

    plan_id: str
    created_at: str
    cuisine_style: CuisineStyle
    diet_type: DietType
    days: int
    people: int
    meals_per_day: int
    budget_inr: float
    total_estimated_cost_inr: float
    budget_status: Literal["within_budget", "tight_overrun"]


class SwapMealRequest(BaseModel):
    """Request to swap a single meal in an existing plan."""

    day_number: int = Field(..., ge=1)
    meal_id: str
    user_preference: str | None = None


# --- Quick Commerce Store, Cart & Order Schemas ---


class ProductSKU(BaseModel):
    """Retail SKU in the Quick Commerce storefront."""

    sku_id: str
    name: str
    canonical_ingredient: str
    category: IngredientCategory
    pack_size: float
    pack_unit: str
    pack_label: str
    mrp_inr: float
    price_inr: float
    discount_pct: int = 0
    brand: str
    in_stock: bool = True
    delivery_mins: int = 10
    image_emoji: str = "🛒"
    image_url: str = "/images/products/pantry.jpg"


class CartItemInput(BaseModel):
    sku_id: str
    quantity: int = Field(..., ge=0, le=50)


class CartItemView(BaseModel):
    sku: ProductSKU
    quantity: int
    line_total_inr: float
    line_mrp_inr: float


class CartResponse(BaseModel):
    items: list[CartItemView]
    total_items: int
    subtotal_inr: float
    total_mrp_inr: float
    total_savings_inr: float


class IngredientMatchInput(BaseModel):
    name: str
    quantity: float = Field(default=1.0, ge=0)
    unit: str
    category: IngredientCategory = "pantry"


class MatchIngredientsRequest(BaseModel):
    ingredients: list[IngredientMatchInput]
    add_to_cart: bool = True


class MatchedCartLine(BaseModel):
    requested_name: str
    requested_quantity: float
    requested_unit: str
    sku: ProductSKU
    packs_needed: int
    line_total_inr: float


class MatchIngredientsResponse(BaseModel):
    matched: list[MatchedCartLine]
    unmatched: list[str]
    added_packs: int
    cart: CartResponse


class OrderItem(BaseModel):
    sku_id: str
    name: str
    pack_label: str
    quantity: int
    unit_price_inr: float
    line_total_inr: float


class OrderResponse(BaseModel):
    order_id: str
    created_at: str
    items: list[OrderItem]
    total_inr: float
    total_savings_inr: float
    eta_mins: int = 10
    status: Literal["confirmed"] = "confirmed"


# --- Order-to-Pantry Ledger & Consumption Agent Schemas ---


class PantryItem(BaseModel):
    canonical_ingredient: str
    display_name: str
    category: IngredientCategory
    remaining_qty: float
    unit: str
    source: Literal["order", "manual"] = "order"
    last_order_id: str | None = None
    updated_at: str
    estimated_expiry_at: str
    confidence: Literal["high", "medium", "low"] = "high"
    image_url: str = "/images/products/pantry.jpg"


class PantryItemUpsert(BaseModel):
    name: str
    quantity: float = Field(..., ge=0)
    unit: str = "g"
    category: IngredientCategory = "pantry"


class MarkMealCookedRequest(BaseModel):
    plan_id: str
    day_number: int = Field(..., ge=1)
    meal_id: str


class PantryDeduction(BaseModel):
    canonical_ingredient: str
    display_name: str
    deducted_qty: float
    unit: str
    remaining_qty: float


class MarkMealCookedResponse(BaseModel):
    plan_id: str
    meal_id: str
    already_cooked: bool = False
    deductions: list[PantryDeduction]
    pantry: list[PantryItem]
    cooked_meal_ids: list[str]
    agent_summary: str


class PantryDiffRequest(BaseModel):
    items: list[IngredientMatchInput]


class PantryDiffLine(BaseModel):
    grocery_name: str
    normalized_name: str
    needed_qty: float
    needed_unit: str
    pantry_available_qty: float
    pantry_unit: str
    covered_qty: float
    net_to_buy_qty: float
    estimated_savings_inr: float
    fully_covered: bool


class PantryDiffResponse(BaseModel):
    lines: list[PantryDiffLine]
    total_estimated_savings_inr: float
    covered_count: int
    partial_count: int
