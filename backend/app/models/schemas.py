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
