import json
from pydantic import BaseModel

from app.agents.llm import LLMFactory, invoke_structured
from app.agents.prompts import (
    BUDGET_REFINER_SYSTEM,
    CUISINE_GUIDANCE,
    diet_rule,
)
from app.agents.state import PlannerState
from app.models.schemas import DayPlan, MealItem


class MealReplacement(BaseModel):
    day_number: int
    meal: MealItem


class BudgetRefinementOutput(BaseModel):
    replacements: list[MealReplacement]
    refinement_note: str = ""


def _apply_replacements(
    days: list[DayPlan],
    replacements: list[MealReplacement],
    force_veg: bool,
) -> list[DayPlan]:
    days_map = {d.day_number: d for d in days}
    for rep in replacements:
        day = days_map.get(rep.day_number)
        if not day:
            continue

        new_meal = rep.meal.model_copy(update={"is_veg": True}) if force_veg else rep.meal
        updated_meals = []
        replaced = False
        for meal in day.meals:
            if meal.meal_id == new_meal.meal_id:
                updated_meals.append(new_meal)
                replaced = True
            else:
                updated_meals.append(meal)

        if not replaced and updated_meals:
            for idx, meal in enumerate(updated_meals):
                if meal.slot.lower() == new_meal.slot.lower():
                    updated_meals[idx] = new_meal.model_copy(update={"meal_id": meal.meal_id})
                    break

        days_map[rep.day_number] = day.model_copy(update={"meals": updated_meals})

    return [days_map[k] for k in sorted(days_map)]


def make_budget_refiner_node(llm_factory: LLMFactory):
    """Create the LangGraph node that swaps costly meals when net cost exceeds budget."""

    async def budget_refiner_node(state: PlannerState) -> dict:
        req = state["request"]
        overrun = state["budget_delta_inr"]
        current_meals_compact = [
            {
                "day_number": d.day_number,
                "meals": [
                    {
                        "meal_id": m.meal_id,
                        "slot": m.slot,
                        "dish_name": m.dish_name,
                        "estimated_cost_inr": m.estimated_cost_inr,
                    }
                    for m in d.meals
                ],
            }
            for d in state["days"]
        ]
        user_prompt = (
            f"Current estimated total: ₹{state['total_cost_inr']:.0f}, User Budget: ₹{req.budget_inr:.0f} "
            f"(Over budget by ₹{overrun:.0f}).\n"
            f"Cuisine style: {req.cuisine_style} ({CUISINE_GUIDANCE[req.cuisine_style]})\n"
            f"Dietary rule: {diet_rule(req.diet_type)}\n"
            f"People: {req.people}\n"
            f"Top costliest meals:\n" + "\n".join(state["expensive_meals_summary"]) + "\n\n"
            f"Full meal cost overview:\n{json.dumps(current_meals_compact, indent=2)}\n\n"
            f"Replace 1 to 3 of the costliest meals with authentic, affordable {req.cuisine_style} alternatives "
            f"to cut at least ₹{overrun:.0f}. Return full replacement MealItem objects with scaled ingredients and steps."
        )
        refined: BudgetRefinementOutput = await invoke_structured(
            llm_factory(),
            BudgetRefinementOutput,
            BUDGET_REFINER_SYSTEM,
            user_prompt,
        )

        updated_days = _apply_replacements(
            state["days"], refined.replacements, force_veg=req.diet_type == "veg"
        )
        note = state.get("agent_notes", "")
        if refined.refinement_note:
            note = f"{note} | Refinement #{state['retry_count'] + 1}: {refined.refinement_note}".strip(" |")

        return {
            "days": updated_days,
            "retry_count": state["retry_count"] + 1,
            "agent_notes": note,
        }

    return budget_refiner_node
