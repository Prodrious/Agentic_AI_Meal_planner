from collections.abc import AsyncIterator
from datetime import datetime, timezone
import uuid

from langgraph.graph import END, StateGraph

from app.agents.batch_prep_strategist import BatchPrepOutput, make_batch_prep_node
from app.agents.budget_refiner import (
    BudgetRefinementOutput,
    MealReplacement,
    make_budget_refiner_node,
)
from app.agents.cost_auditor import cost_auditor_node
from app.agents.llm import LLMFactory, default_llm_factory, invoke_structured
from app.agents.meal_swapper import SingleMealOutput, swap_single_meal
from app.agents.menu_architect import (
    MenuOutlineOutput,
    OutlineSlotSchema,
    make_menu_architect_node,
)
from app.agents.pantry_inspector import (
    PantryLoader,
    default_pantry_loader,
    make_pantry_inspector_node,
)
from app.agents.recipe_prep_agent import DaysBatchOutput, make_recipe_prep_node
from app.agents.state import PlannerState
from app.config import settings
from app.models.schemas import MealPlanRequest, MealPlanResponse

# Backwards-compatible alias for unit tests
_invoke_structured = invoke_structured

NODE_LABELS = {
    "pantry_inspector": "Pantry Inspector checking expiring & leftover kitchen items",
    "menu_architect": "Menu Architect designing regional meal outline",
    "recipe_prep_agent": "Recipe & Prep Agent scaling ingredients & writing steps",
    "cost_auditor": "Cost & Budget Auditor pricing groceries in INR",
    "budget_refiner": "Budget Refiner swapping costly dishes to fit budget",
    "batch_prep_strategist": "Batch Prep Strategist building prep & storage guide",
}

_NEXT_NODE_START = {
    "menu_architect": "recipe_prep_agent",
    "recipe_prep_agent": "cost_auditor",
}


def build_planner_graph(
    llm_factory: LLMFactory = default_llm_factory,
    pantry_loader: PantryLoader = default_pantry_loader,
):
    """Assemble and compile the stateful LangGraph meal prep pipeline."""

    def should_refine_budget(state: PlannerState) -> str:
        if state["budget_delta_inr"] > 0 and state["retry_count"] < state["max_retries"]:
            return "refine"
        return "finalize"

    graph = StateGraph(PlannerState)
    graph.add_node("pantry_inspector", make_pantry_inspector_node(pantry_loader))
    graph.add_node("menu_architect", make_menu_architect_node(llm_factory))
    graph.add_node("recipe_prep_agent", make_recipe_prep_node(llm_factory))
    graph.add_node("cost_auditor", cost_auditor_node)
    graph.add_node("budget_refiner", make_budget_refiner_node(llm_factory))
    graph.add_node("batch_prep_strategist", make_batch_prep_node(llm_factory))

    graph.set_entry_point("pantry_inspector")
    graph.add_edge("pantry_inspector", "menu_architect")
    graph.add_edge("menu_architect", "recipe_prep_agent")
    graph.add_edge("recipe_prep_agent", "cost_auditor")
    graph.add_conditional_edges(
        "cost_auditor",
        should_refine_budget,
        {"refine": "budget_refiner", "finalize": "batch_prep_strategist"},
    )
    graph.add_edge("budget_refiner", "cost_auditor")
    graph.add_edge("batch_prep_strategist", END)

    return graph.compile()


def _initial_state(request: MealPlanRequest) -> PlannerState:
    return {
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


def _events_after_node(
    node_name: str,
    accumulated: dict,
    budget_inr: float,
) -> list[dict]:
    """Build SSE progress events emitted after a LangGraph node completes."""
    events: list[dict] = [
        {
            "event": "node_completed",
            "node": node_name,
            "message": NODE_LABELS.get(node_name, node_name),
        }
    ]

    if node_name == "cost_auditor":
        total = accumulated["total_cost_inr"]
        savings = accumulated["pantry_savings_inr"]
        net = accumulated["net_checkout_cost_inr"]
        delta = accumulated["budget_delta_inr"]
        retries = accumulated["retry_count"]
        within = delta <= 0
        audit_msg = (
            f"Audit: Net ₹{net:.0f} to buy (₹{total:.0f} recipe value, ₹{savings:.0f} saved from pantry) vs ₹{budget_inr:.0f} budget "
            if savings > 0
            else f"Audit: ₹{total:.0f} vs ₹{budget_inr:.0f} budget "
        ) + ("(Within budget!)" if within else f"(Over by ₹{delta:.0f})")

        events.append(
            {
                "event": "budget_audit",
                "total_cost_inr": total,
                "pantry_savings_inr": savings,
                "net_checkout_cost_inr": net,
                "budget_inr": budget_inr,
                "budget_delta_inr": delta,
                "within_budget": within,
                "retry_count": retries,
                "message": audit_msg,
            }
        )
        if not within and retries < accumulated["max_retries"]:
            events.append(
                {
                    "event": "node_started",
                    "node": "budget_refiner",
                    "message": f"Refining costly meals (Attempt {retries + 1}/{accumulated['max_retries']})...",
                }
            )
        else:
            events.append(
                {
                    "event": "node_started",
                    "node": "batch_prep_strategist",
                    "message": NODE_LABELS["batch_prep_strategist"],
                }
            )
    elif node_name == "pantry_inspector":
        exp_count = len(accumulated.get("expiring_items_summary", []))
        pantry_count = len(accumulated.get("pantry_items", []))
        msg = (
            f"Found {pantry_count} pantry items ({exp_count} expiring soon) — designing menu..."
            if pantry_count > 0
            else NODE_LABELS["menu_architect"]
        )
        events.append({"event": "node_started", "node": "menu_architect", "message": msg})
    elif node_name == "budget_refiner":
        events.append(
            {
                "event": "node_started",
                "node": "cost_auditor",
                "message": "Re-auditing updated menu cost in INR...",
            }
        )
    elif node_name in _NEXT_NODE_START:
        next_node = _NEXT_NODE_START[node_name]
        events.append(
            {
                "event": "node_started",
                "node": next_node,
                "message": NODE_LABELS[next_node],
            }
        )

    return events


async def stream_meal_plan(
    request: MealPlanRequest,
    llm_factory: LLMFactory = default_llm_factory,
    pantry_loader: PantryLoader = default_pantry_loader,
) -> AsyncIterator[dict]:
    """Run the LangGraph workflow and yield live SSE-friendly progress events."""
    compiled = build_planner_graph(
        llm_factory=llm_factory,
        pantry_loader=pantry_loader,
    )
    initial_state = _initial_state(request)

    yield {
        "event": "node_started",
        "node": "pantry_inspector",
        "message": NODE_LABELS["pantry_inspector"],
    }

    accumulated = dict(initial_state)
    async for chunk in compiled.astream(initial_state, stream_mode="updates"):
        for node_name, update in chunk.items():
            accumulated.update(update)
            for ev in _events_after_node(node_name, accumulated, request.budget_inr):
                yield ev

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
        net_checkout_cost_inr=accumulated.get(
            "net_checkout_cost_inr", accumulated["total_cost_inr"]
        ),
    )
    yield {"event": "plan_completed", "plan": final_plan.model_dump()}


__all__ = [
    "BatchPrepOutput",
    "BudgetRefinementOutput",
    "DaysBatchOutput",
    "MealReplacement",
    "MenuOutlineOutput",
    "OutlineSlotSchema",
    "SingleMealOutput",
    "_invoke_structured",
    "build_planner_graph",
    "default_llm_factory",
    "default_pantry_loader",
    "stream_meal_plan",
    "swap_single_meal",
]
