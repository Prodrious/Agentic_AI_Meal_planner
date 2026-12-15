from pydantic import BaseModel

from app.agents.cost_auditor import audit_plan_with_pantry
from app.agents.llm import LLMFactory, default_llm_factory, invoke_structured
from app.agents.pantry_inspector import PantryLoader, default_pantry_loader
from app.agents.prompts import SWAP_MEAL_SYSTEM, diet_rule
from app.models.schemas import MealItem, MealPlanResponse, SwapMealRequest


class SingleMealOutput(BaseModel):
    meal: MealItem


async def swap_single_meal(
    plan: MealPlanResponse,
    swap_req: SwapMealRequest,
    llm_factory: LLMFactory = default_llm_factory,
    pantry_loader: PantryLoader = default_pantry_loader,
) -> MealPlanResponse:
    """Replace one meal in an existing plan and re-audit the full grocery list & pantry savings."""
    target_day = next((d for d in plan.days if d.day_number == swap_req.day_number), None)
    if target_day is None:
        raise ValueError(f"Day {swap_req.day_number} not found in plan.")

    target_meal = next((m for m in target_day.meals if m.meal_id == swap_req.meal_id), None)
    if target_meal is None:
        raise ValueError(f"Meal '{swap_req.meal_id}' not found on Day {swap_req.day_number}.")

    existing_dishes = [m.dish_name for d in plan.days for m in d.meals]
    req = plan.request
    per_meal_fallback = req.budget_inr / max(1, req.days * req.meals_per_day)

    user_prompt = (
        f"Replace the following meal in a {req.cuisine_style} meal plan for {req.people} people:\n"
        f"- Day {swap_req.day_number}, Slot: {target_meal.slot}, Current Dish: {target_meal.dish_name} "
        f"(₹{target_meal.estimated_cost_inr:.0f})\n"
        f"- Keep meal_id='{target_meal.meal_id}', slot='{target_meal.slot}', servings={req.people}\n"
        f"- Target cost around or below ₹{max(target_meal.estimated_cost_inr, per_meal_fallback):.0f}\n"
        f"- Dietary rule: {diet_rule(req.diet_type)}\n"
        f"- User swap preference: {swap_req.user_preference or 'Something fresh and different from existing dishes'}\n"
        f"- Avoid repeating these dishes if possible: {', '.join(existing_dishes)}"
    )
    out: SingleMealOutput = await invoke_structured(
        llm_factory(), SingleMealOutput, SWAP_MEAL_SYSTEM, user_prompt
    )
    new_meal = out.meal.model_copy(
        update={
            "meal_id": target_meal.meal_id,
            "slot": target_meal.slot,
            "servings": req.people,
            "is_veg": True if req.diet_type == "veg" else out.meal.is_veg,
        }
    )

    updated_days = [
        d.model_copy(
            update={
                "meals": [
                    new_meal if m.meal_id == target_meal.meal_id else m
                    for m in d.meals
                ]
            }
        )
        if d.day_number == swap_req.day_number
        else d
        for d in plan.days
    ]

    pantry_items = await pantry_loader() if req.use_pantry else []
    summary = audit_plan_with_pantry(updated_days, req, pantry_items)
    return plan.model_copy(
        update={
            "days": summary.days,
            "grocery_list": summary.grocery_list,
            "total_estimated_cost_inr": summary.total_cost_inr,
            "pantry_savings_inr": summary.pantry_savings_inr,
            "net_checkout_cost_inr": summary.net_checkout_cost_inr,
            "pantry_rescued_items": summary.pantry_rescued_items,
            "budget_status": (
                "within_budget"
                if summary.net_checkout_cost_inr <= req.budget_inr
                else "tight_overrun"
            ),
        }
    )
