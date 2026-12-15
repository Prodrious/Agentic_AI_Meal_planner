from dataclasses import dataclass

from app.agents.state import PlannerState
from app.models.schemas import (
    DayPlan,
    GroceryItem,
    IngredientMatchInput,
    MealPlanRequest,
    PantryItem,
)
from app.tools.pantry_ledger import compute_pantry_diff
from app.tools.pricing_tools import audit_and_aggregate_plan


@dataclass
class PantryAuditSummary:
    days: list[DayPlan]
    grocery_list: list[GroceryItem]
    total_cost_inr: float
    pantry_savings_inr: float
    net_checkout_cost_inr: float
    pantry_rescued_items: list[str]
    budget_delta_inr: float
    expensive_meals_summary: list[str]


def audit_plan_with_pantry(
    days: list[DayPlan],
    request: MealPlanRequest,
    pantry_items: list[PantryItem],
) -> PantryAuditSummary:
    """Price a meal plan deterministically and apply home pantry deductions if enabled."""
    audit = audit_and_aggregate_plan(days, request.budget_inr)
    pantry_savings = 0.0
    net_checkout = audit.total_cost_inr
    rescued: list[str] = []

    if request.use_pantry and pantry_items:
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
        pantry_savings = round(
            min(audit.total_cost_inr, diff.total_estimated_savings_inr), 2
        )
        net_checkout = round(max(0.0, audit.total_cost_inr - pantry_savings), 2)
        display_by_canon = {p.canonical_ingredient: p.display_name for p in pantry_items}
        rescued = [
            display_by_canon.get(line.normalized_name, line.normalized_name.title())
            for line in diff.lines
            if line.covered_qty > 0
        ]

    return PantryAuditSummary(
        days=audit.days,
        grocery_list=audit.grocery_list,
        total_cost_inr=audit.total_cost_inr,
        pantry_savings_inr=pantry_savings,
        net_checkout_cost_inr=net_checkout,
        pantry_rescued_items=rescued,
        budget_delta_inr=round(net_checkout - request.budget_inr, 2),
        expensive_meals_summary=audit.expensive_meals_summary,
    )


async def cost_auditor_node(state: PlannerState) -> dict:
    """LangGraph node that audits total INR spend and deducts available pantry items."""
    summary = audit_plan_with_pantry(
        days=state["days"],
        request=state["request"],
        pantry_items=state.get("pantry_items", []),
    )
    return {
        "days": summary.days,
        "grocery_list": summary.grocery_list,
        "total_cost_inr": summary.total_cost_inr,
        "pantry_savings_inr": summary.pantry_savings_inr,
        "net_checkout_cost_inr": summary.net_checkout_cost_inr,
        "pantry_rescued_items": summary.pantry_rescued_items,
        "budget_delta_inr": summary.budget_delta_inr,
        "expensive_meals_summary": summary.expensive_meals_summary,
    }
