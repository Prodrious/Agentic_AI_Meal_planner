import asyncio
import json
from pydantic import BaseModel, Field

from app.agents.llm import LLMFactory, invoke_structured
from app.agents.prompts import RECIPE_PREP_SYSTEM, diet_rule
from app.agents.state import PlannerState
from app.models.schemas import DayPlan


class DaysBatchOutput(BaseModel):
    days: list[DayPlan] = Field(..., min_length=1)


def make_recipe_prep_node(llm_factory: LLMFactory):
    """Create the LangGraph node that generates scaled ingredients and prep steps per day."""

    async def recipe_prep_agent_node(state: PlannerState) -> dict:
        req = state["request"]
        llm = llm_factory()

        by_day: dict[int, list[dict]] = {}
        for item in state["menu_outline"]:
            d = item["day_number"]
            by_day.setdefault(d, []).append(
                {
                    "meal_id": f"d{d}_m{len(by_day.get(d, [])) + 1}",
                    **item,
                }
            )

        semaphore = asyncio.Semaphore(4)

        async def _generate_day(day_num: int) -> DayPlan:
            async with semaphore:
                day_payload = {str(day_num): by_day[day_num]}
                user_prompt = (
                    f"Generate full recipes, scaled ingredients for {req.people} people, and step-by-step preparation "
                    f"instructions for Day {day_num} ({req.cuisine_style} cuisine).\n"
                    f"Dietary rule: {diet_rule(req.diet_type)}\n"
                    f"Day {day_num} meals:\n{json.dumps(day_payload, indent=2)}\n\n"
                    f"Return a 'days' list with exactly 1 DayPlan for day_number={day_num}, "
                    f"servings={req.people}, preserving each meal_id exactly."
                )
                batch_out: DaysBatchOutput = await invoke_structured(
                    llm, DaysBatchOutput, RECIPE_PREP_SYSTEM, user_prompt
                )
                day = batch_out.days[0]
                if day.day_number != day_num:
                    day = day.model_copy(update={"day_number": day_num})
                if req.diet_type == "veg":
                    fixed_meals = [m.model_copy(update={"is_veg": True}) for m in day.meals]
                    return day.model_copy(update={"meals": fixed_meals})
                return day

        all_days = list(await asyncio.gather(*(_generate_day(d) for d in sorted(by_day))))
        all_days.sort(key=lambda d: d.day_number)
        return {"days": all_days}

    return recipe_prep_agent_node
