import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import datetime, timezone
import json
import re
from typing import Any
import uuid

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from langgraph.graph import END, StateGraph
from pydantic import BaseModel, Field

from app.agents.prompts import (
    BATCH_PREP_SYSTEM,
    BUDGET_REFINER_SYSTEM,
    CUISINE_GUIDANCE,
    MENU_ARCHITECT_SYSTEM,
    RECIPE_PREP_SYSTEM,
    SWAP_MEAL_SYSTEM,
    diet_rule,
    get_slots_for_meals_per_day,
)
from app.agents.state import MenuSlotOutline, PlannerState
from app.config import settings
from app.db.repository import PantryRepository
from app.models.schemas import (
    BatchPrepTask,
    DayPlan,
    IngredientMatchInput,
    MealItem,
    MealPlanRequest,
    MealPlanResponse,
    PantryItem,
    SwapMealRequest,
)
from app.tools.pantry_ledger import (
    compute_pantry_diff,
    inspect_pantry_for_planning,
)
from app.tools.pricing_tools import audit_and_aggregate_plan


# --- Structured output helper schemas for LLM steps ---
class OutlineSlotSchema(BaseModel):
    day_number: int
    slot: str
    dish_name: str
    is_veg: bool
    key_ingredients_hint: str


class MenuOutlineOutput(BaseModel):
    slots: list[OutlineSlotSchema] = Field(..., min_length=1)
    planning_note: str = ""


class DaysBatchOutput(BaseModel):
    days: list[DayPlan] = Field(..., min_length=1)


class MealReplacement(BaseModel):
    day_number: int
    meal: MealItem


class BudgetRefinementOutput(BaseModel):
    replacements: list[MealReplacement]
    refinement_note: str = ""


class BatchPrepOutput(BaseModel):
    tasks: list[BatchPrepTask]


class SingleMealOutput(BaseModel):
    meal: MealItem


def default_llm_factory() -> ChatGroq:
    if not settings.groq_api_key:
        raise ValueError(
            "GROQ_API_KEY is not configured. Set it in backend/.env before generating a live plan."
        )
    return ChatGroq(
        model=settings.groq_model,
        api_key=settings.groq_api_key,
        temperature=0.3,
        max_tokens=8192,
    )


def _extract_json_block(text: str) -> str:
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fenced:
        return fenced.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return text[start : end + 1]
    return text.strip()


async def _invoke_structured(
    llm: Any,
    schema: type[BaseModel],
    system_prompt: str,
    user_prompt: str,
    max_attempts: int = 2,
) -> BaseModel:
    """Invoke LLM with structured output, using Groq json_mode and retry on parse failure."""
    schema_json = json.dumps(schema.model_json_schema())
    json_instruction = (
        f"\n\nRespond ONLY with a valid JSON object matching this JSON schema "
        f"(no markdown, no extra text):\n{schema_json}"
    )

    last_error: Exception | None = None
    for attempt in range(max_attempts):
        retry_hint = (
            f"\n\nPrevious attempt failed validation with error: {last_error}. "
            f"Fix the JSON formatting/fields and return ONLY valid JSON."
            if last_error is not None
            else ""
        )
        try:
            if isinstance(llm, ChatGroq):
                structured = llm.with_structured_output(schema, method="json_mode")
                result = await structured.ainvoke(
                    [
                        SystemMessage(content=system_prompt + json_instruction),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )
            else:
                structured = llm.with_structured_output(schema)
                result = await structured.ainvoke(
                    [
                        SystemMessage(content=system_prompt),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )

            if isinstance(result, schema):
                return result
            return schema.model_validate(result)
        except Exception as exc:
            last_error = exc
            # Fallback to raw json_object invocation if available
            try:
                bound = (
                    llm.bind(response_format={"type": "json_object"})
                    if hasattr(llm, "bind")
                    else llm
                )
                raw_msg = await bound.ainvoke(
                    [
                        SystemMessage(content=system_prompt + json_instruction),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )
                content = raw_msg.content if hasattr(raw_msg, "content") else str(raw_msg)
                payload = json.loads(_extract_json_block(content))
                return schema.model_validate(payload)
            except Exception as inner_exc:
                last_error = inner_exc
                if attempt + 1 >= max_attempts:
                    raise inner_exc from exc

    raise RuntimeError(f"Failed structured invocation: {last_error}")


async def default_pantry_loader() -> list[PantryItem]:
    return await PantryRepository().list_pantry()


def build_planner_graph(
    llm_factory: Callable[[], Any] = default_llm_factory,
    pantry_loader: Callable[[], Awaitable[list[PantryItem]]] = default_pantry_loader,
):
    """Build and compile the stateful LangGraph meal prep pipeline."""

    async def pantry_inspector_node(state: PlannerState) -> dict:
        req = state["request"]
        if not req.use_pantry:
            return {
                "pantry_items": [],
                "expiring_items_summary": [],
                "surplus_items_summary": [],
            }
        pantry = await pantry_loader()
        inspection = inspect_pantry_for_planning(pantry)
        return {
            "pantry_items": pantry,
            "expiring_items_summary": inspection.expiring_summary,
            "surplus_items_summary": inspection.surplus_summary,
        }

    async def menu_architect_node(state: PlannerState) -> dict:
        req = state["request"]
        slots = get_slots_for_meals_per_day(req.meals_per_day)
        total_meals = req.days * req.meals_per_day
        per_meal_target = round(req.budget_inr / max(1, total_meals), 2)

        preferred_note = ""
        if req.preferred_ingredients:
            joined = ", ".join(req.preferred_ingredients[:20])
            preferred_note = (
                f"\n- Prioritized Cart/Pantry Ingredients: {joined} "
                f"(incorporate these into the dishes wherever authentic to {req.cuisine_style} cuisine)."
            )

        pantry_note = ""
        expiring_summary = state.get("expiring_items_summary", [])
        surplus_summary = state.get("surplus_items_summary", [])
        if expiring_summary:
            pantry_note += (
                "\n- URGENT EXPIRING PANTRY ITEMS (Use on Day 1–2 first to avoid waste): "
                + ", ".join(expiring_summary[:12])
            )
        if surplus_summary:
            pantry_note += (
                "\n- AVAILABLE HOME PANTRY STAPLES (Already owned, reduces checkout cost): "
                + ", ".join(surplus_summary[:15])
            )

        user_prompt = (
            f"Create a {req.days}-day meal outline for {req.people} people.\n"
            f"- Cuisine style: {req.cuisine_style}\n"
            f"- Cuisine guidance: {CUISINE_GUIDANCE[req.cuisine_style]}\n"
            f"- Dietary rule: {diet_rule(req.diet_type)}\n"
            f"- Meals per day ({req.meals_per_day}): {', '.join(slots)}\n"
            f"- Total out-of-pocket budget: ₹{req.budget_inr:.0f} (~₹{per_meal_target:.0f} per meal slot for all {req.people} people)"
            f"{preferred_note}{pantry_note}\n"
            f"Return exactly {total_meals} slots (days 1 to {req.days}, each with {slots})."
        )
        llm = llm_factory()
        out: MenuOutlineOutput = await _invoke_structured(
            llm, MenuOutlineOutput, MENU_ARCHITECT_SYSTEM, user_prompt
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

    async def recipe_prep_agent_node(state: PlannerState) -> dict:
        req = state["request"]
        outline = state["menu_outline"]
        llm = llm_factory()

        # Group outline by day and chunk in groups of 3 days to prevent token truncation on custom long durations
        by_day: dict[int, list[dict]] = {}
        for idx, item in enumerate(outline):
            d = item["day_number"]
            by_day.setdefault(d, []).append(
                {
                    "meal_id": f"d{d}_m{len(by_day.get(d, [])) + 1}",
                    **item,
                }
            )

        sorted_day_nums = sorted(by_day.keys())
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
                batch_out: DaysBatchOutput = await _invoke_structured(
                    llm, DaysBatchOutput, RECIPE_PREP_SYSTEM, user_prompt
                )
                day = batch_out.days[0]
                if day.day_number != day_num:
                    day = day.model_copy(update={"day_number": day_num})
                if req.diet_type == "veg":
                    fixed_meals = [m.model_copy(update={"is_veg": True}) for m in day.meals]
                    return day.model_copy(update={"meals": fixed_meals})
                return day

        all_days = list(await asyncio.gather(*(_generate_day(d) for d in sorted_day_nums)))
        all_days.sort(key=lambda d: d.day_number)
        return {"days": all_days}

    async def cost_auditor_node(state: PlannerState) -> dict:
        req = state["request"]
        audit = audit_and_aggregate_plan(state["days"], req.budget_inr)
        pantry_items = state.get("pantry_items", [])
        pantry_savings = 0.0
        net_checkout = audit.total_cost_inr
        rescued: list[str] = []

        if req.use_pantry and pantry_items:
            diff = compute_pantry_diff(
                [
                    IngredientMatchInput(
                        name=g.normalized_name or g.name,
                        quantity=g.total_quantity,
                        unit=g.unit,
                        category=g.category,
                    )
                    for g in audit.grocery_list
                ],
                pantry_items,
            )
            pantry_savings = round(min(audit.total_cost_inr, diff.total_estimated_savings_inr), 2)
            net_checkout = round(max(0.0, audit.total_cost_inr - pantry_savings), 2)
            pantry_display_by_canon = {p.canonical_ingredient: p.display_name for p in pantry_items}
            rescued = [
                pantry_display_by_canon.get(line.normalized_name, line.normalized_name.title())
                for line in diff.lines
                if line.covered_qty > 0
            ]

        budget_delta = round(net_checkout - req.budget_inr, 2)
        return {
            "days": audit.days,
            "grocery_list": audit.grocery_list,
            "total_cost_inr": audit.total_cost_inr,
            "pantry_savings_inr": pantry_savings,
            "net_checkout_cost_inr": net_checkout,
            "pantry_rescued_items": rescued,
            "budget_delta_inr": budget_delta,
            "expensive_meals_summary": audit.expensive_meals_summary,
        }

    async def budget_refiner_node(state: PlannerState) -> dict:
        req = state["request"]
        llm = llm_factory()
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
        refined: BudgetRefinementOutput = await _invoke_structured(
            llm, BudgetRefinementOutput, BUDGET_REFINER_SYSTEM, user_prompt
        )

        days_map = {d.day_number: d for d in state["days"]}
        for rep in refined.replacements:
            day = days_map.get(rep.day_number)
            if not day:
                continue
            new_meal = rep.meal
            if req.diet_type == "veg":
                new_meal = new_meal.model_copy(update={"is_veg": True})
            replaced = False
            updated_meals = []
            for m in day.meals:
                if m.meal_id == new_meal.meal_id:
                    updated_meals.append(new_meal)
                    replaced = True
                else:
                    updated_meals.append(m)
            if not replaced and updated_meals:
                # Fallback: match by slot name if LLM altered meal_id
                for idx, m in enumerate(updated_meals):
                    if m.slot.lower() == new_meal.slot.lower():
                        updated_meals[idx] = new_meal.model_copy(update={"meal_id": m.meal_id})
                        break
            days_map[rep.day_number] = day.model_copy(update={"meals": updated_meals})

        updated_days = [days_map[k] for k in sorted(days_map.keys())]
        note = state.get("agent_notes", "")
        if refined.refinement_note:
            note = f"{note} | Refinement #{state['retry_count'] + 1}: {refined.refinement_note}".strip(" |")

        return {
            "days": updated_days,
            "retry_count": state["retry_count"] + 1,
            "agent_notes": note,
        }

    async def batch_prep_strategist_node(state: PlannerState) -> dict:
        req = state["request"]
        llm = llm_factory()
        menu_summary = [
            {
                "day": d.day_number,
                "dishes": [f"{m.slot}: {m.dish_name}" for m in d.meals],
            }
            for d in state["days"]
        ]
        user_prompt = (
            f"Design a batch-prep & storage guide for this {req.days}-day {req.cuisine_style} meal plan "
            f"for {req.people} people.\n"
            f"Finalized menu:\n{json.dumps(menu_summary, indent=2)}"
        )
        out: BatchPrepOutput = await _invoke_structured(
            llm, BatchPrepOutput, BATCH_PREP_SYSTEM, user_prompt
        )
        return {"batch_prep_guide": out.tasks}

    def should_refine_budget(state: PlannerState) -> str:
        if state["budget_delta_inr"] > 0 and state["retry_count"] < state["max_retries"]:
            return "refine"
        return "finalize"

    graph = StateGraph(PlannerState)
    graph.add_node("pantry_inspector", pantry_inspector_node)
    graph.add_node("menu_architect", menu_architect_node)
    graph.add_node("recipe_prep_agent", recipe_prep_agent_node)
    graph.add_node("cost_auditor", cost_auditor_node)
    graph.add_node("budget_refiner", budget_refiner_node)
    graph.add_node("batch_prep_strategist", batch_prep_strategist_node)

    graph.set_entry_point("pantry_inspector")
    graph.add_edge("pantry_inspector", "menu_architect")
    graph.add_edge("menu_architect", "recipe_prep_agent")
    graph.add_edge("recipe_prep_agent", "cost_auditor")
    graph.add_conditional_edges(
        "cost_auditor",
        should_refine_budget,
        {
            "refine": "budget_refiner",
            "finalize": "batch_prep_strategist",
        },
    )
    graph.add_edge("budget_refiner", "cost_auditor")
    graph.add_edge("batch_prep_strategist", END)

    return graph.compile()


NODE_LABELS = {
    "pantry_inspector": "Pantry Inspector checking expiring & leftover kitchen items",
    "menu_architect": "Menu Architect designing regional meal outline",
    "recipe_prep_agent": "Recipe & Prep Agent scaling ingredients & writing steps",
    "cost_auditor": "Cost & Budget Auditor pricing groceries in INR",
    "budget_refiner": "Budget Refiner swapping costly dishes to fit budget",
    "batch_prep_strategist": "Batch Prep Strategist building prep & storage guide",
}


async def stream_meal_plan(
    request: MealPlanRequest,
    llm_factory: Callable[[], Any] = default_llm_factory,
    pantry_loader: Callable[[], Awaitable[list[PantryItem]]] = default_pantry_loader,
) -> AsyncIterator[dict]:
    """Run the LangGraph workflow and yield live SSE-friendly progress events."""
    compiled = build_planner_graph(
        llm_factory=llm_factory,
        pantry_loader=pantry_loader,
    )
    initial_state: PlannerState = {
        "request": request,
        "pantry_items": [],
        "expiring_items_summary": [],
        "surplus_items_summary": [],
        "menu_outline": [],
        "days": [],
        "grocery_list": [],
        "batch_prep_guide": [],
        "total_cost_inr": 0.0,
        "pantry_savings_inr": 0.0,
        "net_checkout_cost_inr": 0.0,
        "pantry_rescued_items": [],
        "budget_delta_inr": 0.0,
        "expensive_meals_summary": [],
        "retry_count": 0,
        "max_retries": settings.max_budget_retries,
        "agent_notes": "",
    }

    yield {
        "event": "node_started",
        "node": "pantry_inspector",
        "message": NODE_LABELS["pantry_inspector"],
    }

    accumulated = dict(initial_state)

    async for chunk in compiled.astream(initial_state, stream_mode="updates"):
        for node_name, update in chunk.items():
            accumulated.update(update)
            yield {
                "event": "node_completed",
                "node": node_name,
                "message": NODE_LABELS.get(node_name, node_name),
            }

            if node_name == "cost_auditor":
                total = accumulated["total_cost_inr"]
                savings = accumulated["pantry_savings_inr"]
                net = accumulated["net_checkout_cost_inr"]
                delta = accumulated["budget_delta_inr"]
                retries = accumulated["retry_count"]
                within = delta <= 0
                audit_msg = (
                    f"Audit: Net ₹{net:.0f} to buy (₹{total:.0f} recipe value, ₹{savings:.0f} saved from pantry) vs ₹{request.budget_inr:.0f} budget "
                    if savings > 0
                    else f"Audit: ₹{total:.0f} vs ₹{request.budget_inr:.0f} budget "
                ) + ("(Within budget!)" if within else f"(Over by ₹{delta:.0f})")
                yield {
                    "event": "budget_audit",
                    "total_cost_inr": total,
                    "pantry_savings_inr": savings,
                    "net_checkout_cost_inr": net,
                    "budget_inr": request.budget_inr,
                    "budget_delta_inr": delta,
                    "within_budget": within,
                    "retry_count": retries,
                    "message": audit_msg,
                }
                if not within and retries < accumulated["max_retries"]:
                    yield {
                        "event": "node_started",
                        "node": "budget_refiner",
                        "message": f"Refining costly meals (Attempt {retries + 1}/{accumulated['max_retries']})...",
                    }
                else:
                    yield {
                        "event": "node_started",
                        "node": "batch_prep_strategist",
                        "message": NODE_LABELS["batch_prep_strategist"],
                    }
            elif node_name == "pantry_inspector":
                exp_count = len(accumulated.get("expiring_items_summary", []))
                pantry_count = len(accumulated.get("pantry_items", []))
                msg = (
                    f"Found {pantry_count} pantry items ({exp_count} expiring soon) — designing menu..."
                    if pantry_count > 0
                    else NODE_LABELS["menu_architect"]
                )
                yield {
                    "event": "node_started",
                    "node": "menu_architect",
                    "message": msg,
                }
            elif node_name == "menu_architect":
                yield {
                    "event": "node_started",
                    "node": "recipe_prep_agent",
                    "message": NODE_LABELS["recipe_prep_agent"],
                }
            elif node_name == "recipe_prep_agent":
                yield {
                    "event": "node_started",
                    "node": "cost_auditor",
                    "message": NODE_LABELS["cost_auditor"],
                }
            elif node_name == "budget_refiner":
                yield {
                    "event": "node_started",
                    "node": "cost_auditor",
                    "message": "Re-auditing updated menu cost in INR...",
                }

    final_plan = MealPlanResponse(
        plan_id=f"plan_{uuid.uuid4().hex[:10]}",
        created_at=datetime.now(timezone.utc).isoformat(),
        request=request,
        days=accumulated["days"],
        grocery_list=accumulated["grocery_list"],
        batch_prep_guide=accumulated["batch_prep_guide"],
        total_estimated_cost_inr=accumulated["total_cost_inr"],
        budget_status="within_budget" if accumulated["budget_delta_inr"] <= 0 else "tight_overrun",
        refinement_iterations=accumulated["retry_count"],
        agent_notes=accumulated.get("agent_notes", ""),
        pantry_rescued_items=accumulated.get("pantry_rescued_items", []),
        pantry_savings_inr=accumulated.get("pantry_savings_inr", 0.0),
        net_checkout_cost_inr=accumulated.get("net_checkout_cost_inr", accumulated["total_cost_inr"]),
    )
    yield {
        "event": "plan_completed",
        "plan": final_plan.model_dump(),
    }


async def swap_single_meal(
    plan: MealPlanResponse,
    swap_req: SwapMealRequest,
    llm_factory: Callable[[], Any] = default_llm_factory,
) -> MealPlanResponse:
    """Replace one meal in an existing plan and re-audit the full grocery list & budget."""
    target_day = next((d for d in plan.days if d.day_number == swap_req.day_number), None)
    if target_day is None:
        raise ValueError(f"Day {swap_req.day_number} not found in plan.")

    target_meal = next((m for m in target_day.meals if m.meal_id == swap_req.meal_id), None)
    if target_meal is None:
        raise ValueError(f"Meal '{swap_req.meal_id}' not found on Day {swap_req.day_number}.")

    existing_dishes = [m.dish_name for d in plan.days for m in d.meals]
    req = plan.request
    llm = llm_factory()

    user_prompt = (
        f"Replace the following meal in a {req.cuisine_style} meal plan for {req.people} people:\n"
        f"- Day {swap_req.day_number}, Slot: {target_meal.slot}, Current Dish: {target_meal.dish_name} "
        f"(₹{target_meal.estimated_cost_inr:.0f})\n"
        f"- Keep meal_id='{target_meal.meal_id}', slot='{target_meal.slot}', servings={req.people}\n"
        f"- Target cost around or below ₹{max(target_meal.estimated_cost_inr, req.budget_inr / max(1, req.days * req.meals_per_day)):.0f}\n"
        f"- Dietary rule: {diet_rule(req.diet_type)}\n"
        f"- User swap preference: {swap_req.user_preference or 'Something fresh and different from existing dishes'}\n"
        f"- Avoid repeating these dishes if possible: {', '.join(existing_dishes)}"
    )
    out: SingleMealOutput = await _invoke_structured(
        llm, SingleMealOutput, SWAP_MEAL_SYSTEM, user_prompt
    )
    new_meal = out.meal.model_copy(
        update={
            "meal_id": target_meal.meal_id,
            "slot": target_meal.slot,
            "servings": req.people,
            "is_veg": True if req.diet_type == "veg" else out.meal.is_veg,
        }
    )

    updated_days = []
    for d in plan.days:
        if d.day_number == swap_req.day_number:
            meals = [new_meal if m.meal_id == target_meal.meal_id else m for m in d.meals]
            updated_days.append(d.model_copy(update={"meals": meals}))
        else:
            updated_days.append(d)

    audit = audit_and_aggregate_plan(updated_days, req.budget_inr)
    pantry_savings = 0.0
    net_checkout = audit.total_cost_inr
    rescued: list[str] = []

    if req.use_pantry:
        pantry_items = await default_pantry_loader()
        if pantry_items:
            diff = compute_pantry_diff(
                [
                    IngredientMatchInput(
                        name=g.normalized_name or g.name,
                        quantity=g.total_quantity,
                        unit=g.unit,
                        category=g.category,
                    )
                    for g in audit.grocery_list
                ],
                pantry_items,
            )
            pantry_savings = round(min(audit.total_cost_inr, diff.total_estimated_savings_inr), 2)
            net_checkout = round(max(0.0, audit.total_cost_inr - pantry_savings), 2)
            pantry_display_by_canon = {p.canonical_ingredient: p.display_name for p in pantry_items}
            rescued = [
                pantry_display_by_canon.get(line.normalized_name, line.normalized_name.title())
                for line in diff.lines
                if line.covered_qty > 0
            ]

    return plan.model_copy(
        update={
            "days": audit.days,
            "grocery_list": audit.grocery_list,
            "total_estimated_cost_inr": audit.total_cost_inr,
            "pantry_savings_inr": pantry_savings,
            "net_checkout_cost_inr": net_checkout,
            "pantry_rescued_items": rescued,
            "budget_status": "within_budget" if net_checkout <= req.budget_inr else "tight_overrun",
        }
    )
