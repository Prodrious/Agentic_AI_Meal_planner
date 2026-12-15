from datetime import datetime, timedelta, timezone
import pytest

from app.models.schemas import IngredientMatchInput, PantryDeduction, PantryItem
from app.tools.pantry_ledger import (
    compute_pantry_diff,
    estimate_shelf_life_days,
    get_pantry_base_unit,
    inspect_pantry_for_planning,
    summarize_consumption,
    to_pantry_quantity,
)


def test_pantry_unit_conversion_and_shelf_life():
    assert get_pantry_base_unit("matta rice") == "g"
    assert get_pantry_base_unit("coconut oil") == "ml"
    assert get_pantry_base_unit("eggs") == "pcs"
    assert to_pantry_quantity(1.0, "kg", "g") == pytest.approx(1000.0)
    assert to_pantry_quantity(2.0, "tbsp", "ml") == pytest.approx(30.0)
    assert estimate_shelf_life_days("protein", "chicken") == 3
    assert estimate_shelf_life_days("produce", "curry leaves") == 5
    assert estimate_shelf_life_days("grains", "matta rice") == 180


def test_compute_pantry_diff_and_consumption_summary():
    soon = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
    later = (datetime.now(timezone.utc) + timedelta(days=90)).isoformat()

    pantry = [
        PantryItem(
            canonical_ingredient="matta rice",
            display_name="Matta Rice",
            category="grains",
            remaining_qty=750.0,
            unit="g",
            source="order",
            last_order_id="ord_123",
            updated_at=soon,
            estimated_expiry_at=later,
            confidence="high",
        ),
        PantryItem(
            canonical_ingredient="curd",
            display_name="Curd",
            category="dairy",
            remaining_qty=200.0,
            unit="g",
            source="order",
            last_order_id="ord_123",
            updated_at=soon,
            estimated_expiry_at=soon,
            confidence="high",
        ),
    ]

    diff = compute_pantry_diff(
        [
            IngredientMatchInput(name="matta rice", quantity=500, unit="g", category="grains"),
            IngredientMatchInput(name="curd", quantity=400, unit="g", category="dairy"),
            IngredientMatchInput(name="onion", quantity=300, unit="g", category="produce"),
        ],
        pantry,
    )
    assert diff.covered_count == 1  # matta rice fully covered
    assert diff.partial_count == 1  # curd partially covered (200/400)
    assert diff.total_estimated_savings_inr > 0

    by_name = {line.normalized_name: line for line in diff.lines}
    assert by_name["matta rice"].fully_covered is True
    assert by_name["matta rice"].net_to_buy_qty == 0.0
    assert by_name["curd"].fully_covered is False
    assert by_name["curd"].net_to_buy_qty == pytest.approx(200.0)
    assert by_name["onion"].pantry_available_qty == 0.0

    summary = summarize_consumption(
        "Matta Rice & Curd",
        [
            PantryDeduction(
                canonical_ingredient="matta rice",
                display_name="Matta Rice",
                deducted_qty=250.0,
                unit="g",
                remaining_qty=500.0,
            )
        ],
        pantry,
    )
    assert "Deducted 1 ingredients" in summary
    assert "Use soon: Curd" in summary


def test_inspect_pantry_for_planning_separates_expiring_and_surplus():
    now = datetime(2026, 12, 15, 9, 0, tzinfo=timezone.utc)
    pantry = [
        PantryItem(
            canonical_ingredient="spinach",
            display_name="Spinach",
            category="produce",
            remaining_qty=1.0,
            unit="bunch",
            source="order",
            last_order_id="ord_1",
            updated_at=now.isoformat(),
            estimated_expiry_at=(now + timedelta(hours=20)).isoformat(),
            confidence="high",
        ),
        PantryItem(
            canonical_ingredient="matta rice",
            display_name="Matta Rice",
            category="grains",
            remaining_qty=900.0,
            unit="g",
            source="order",
            last_order_id="ord_1",
            updated_at=now.isoformat(),
            estimated_expiry_at=(now + timedelta(days=120)).isoformat(),
            confidence="high",
        ),
    ]

    inspection = inspect_pantry_for_planning(pantry, now=now)
    assert len(inspection.expiring_summary) == 1
    assert "Spinach (1 bunch)" in inspection.expiring_summary[0]
    assert len(inspection.surplus_summary) == 1
    assert "Matta Rice (900 g)" in inspection.surplus_summary[0]

