from typing import TypedDict
from app.models.schemas import (
    BatchPrepTask,
    DayPlan,
    GroceryItem,
    MealPlanRequest,
    PantryItem,
)


class MenuSlotOutline(TypedDict):
    day_number: int
    slot: str
    dish_name: str
    is_veg: bool
    key_ingredients_hint: str


class PlannerState(TypedDict):
    request: MealPlanRequest
    pantry_items: list[PantryItem]
    expiring_items_summary: list[str]
    surplus_items_summary: list[str]
    menu_outline: list[MenuSlotOutline]
    days: list[DayPlan]
    grocery_list: list[GroceryItem]
    batch_prep_guide: list[BatchPrepTask]
    total_cost_inr: float
    pantry_savings_inr: float
    net_checkout_cost_inr: float
    pantry_rescued_items: list[str]
    budget_delta_inr: float
    expensive_meals_summary: list[str]
    retry_count: int
    max_retries: int
    agent_notes: str
