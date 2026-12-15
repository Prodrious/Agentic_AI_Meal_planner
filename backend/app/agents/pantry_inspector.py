from collections.abc import Awaitable, Callable

from app.agents.state import PlannerState
from app.db.repository import PantryRepository
from app.models.schemas import PantryItem
from app.tools.pantry_ledger import inspect_pantry_for_planning

PantryLoader = Callable[[], Awaitable[list[PantryItem]]]


async def default_pantry_loader() -> list[PantryItem]:
    """Load current home pantry items from SQLite."""
    return await PantryRepository().list_pantry()


def make_pantry_inspector_node(pantry_loader: PantryLoader = default_pantry_loader):
    """Create the LangGraph node that inspects home pantry stock and expiring items."""

    async def pantry_inspector_node(state: PlannerState) -> dict:
        if not state["request"].use_pantry:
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

    return pantry_inspector_node
