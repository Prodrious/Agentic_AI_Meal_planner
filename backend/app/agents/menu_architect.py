from pydantic import BaseModel, Field

from app.agents.llm import LLMFactory, invoke_structured
from app.agents.prompts import (
    CUISINE_GUIDANCE,
    MENU_ARCHITECT_SYSTEM,
    diet_rule,
    get_slots_for_meals_per_day,
)
from app.agents.state import MenuSlotOutline, PlannerState


class OutlineSlotSchema(BaseModel):
    day_number: int
    slot: str
    dish_name: str
    is_veg: bool
    key_ingredients_hint: str


class MenuOutlineOutput(BaseModel):
    slots: list[OutlineSlotSchema] = Field(..., min_length=1)
    planning_note: str = ""


def _build_menu_prompt(state: PlannerState) -> str:
    req = state["request"]
    slots = get_slots_for_meals_per_day(req.meals_per_day)
    total_meals = req.days * req.meals_per_day
    per_meal_target = round(req.budget_inr / max(1, total_meals), 2)

    lines = [
        f"Create a {req.days}-day meal outline for {req.people} people.",
        f"- Cuisine style: {req.cuisine_style}",
        f"- Cuisine guidance: {CUISINE_GUIDANCE[req.cuisine_style]}",
        f"- Dietary rule: {diet_rule(req.diet_type)}",
        f"- Meals per day ({req.meals_per_day}): {', '.join(slots)}",
        (
            f"- Total out-of-pocket budget: ₹{req.budget_inr:.0f} "
            f"(~₹{per_meal_target:.0f} per meal slot for all {req.people} people)"
        ),
    ]

    if req.preferred_ingredients:
        joined = ", ".join(req.preferred_ingredients[:20])
        lines.append(
            f"- Prioritized Cart/Pantry Ingredients: {joined} "
            f"(incorporate these into the dishes wherever authentic to {req.cuisine_style} cuisine)."
        )

    expiring_summary = state.get("expiring_items_summary", [])
    if expiring_summary:
        lines.append(
            "- URGENT EXPIRING PANTRY ITEMS (Use on Day 1–2 first to avoid waste): "
            + ", ".join(expiring_summary[:12])
        )

    surplus_summary = state.get("surplus_items_summary", [])
    if surplus_summary:
        lines.append(
            "- AVAILABLE HOME PANTRY STAPLES (Already owned, reduces checkout cost): "
            + ", ".join(surplus_summary[:15])
        )

    lines.append(
        f"Return exactly {total_meals} slots (days 1 to {req.days}, each with {slots})."
    )
    return "\n".join(lines)


def make_menu_architect_node(llm_factory: LLMFactory):
    """Create the LangGraph node that designs the day-by-day regional menu outline."""

    async def menu_architect_node(state: PlannerState) -> dict:
        req = state["request"]
        out: MenuOutlineOutput = await invoke_structured(
            llm_factory(),
            MenuOutlineOutput,
            MENU_ARCHITECT_SYSTEM,
            _build_menu_prompt(state),
        )
        outline: list[MenuSlotOutline] = [
            {
                "day_number": s.day_number,
                "slot": s.slot,
                "dish_name": s.dish_name,
                "is_veg": True if req.diet_type == "veg" else s.is_veg,
                "key_ingredients_hint": s.key_ingredients_hint,
            }
            for s in out.slots
        ]
        return {
            "menu_outline": outline,
            "agent_notes": out.planning_note,
        }

    return menu_architect_node
