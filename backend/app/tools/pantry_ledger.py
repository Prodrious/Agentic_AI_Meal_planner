from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from app.models.schemas import (
    IngredientCategory,
    IngredientMatchInput,
    PantryDeduction,
    PantryDiffLine,
    PantryDiffResponse,
    PantryItem,
)
from app.tools.pricing_tools import (
    convert_quantity,
    match_price_entry,
    price_ingredient,
)

_SHORT_LIFE_PRODUCE = {
    "curry leaves",
    "coriander leaves",
    "mint leaves",
    "spinach",
    "okra",
    "mushroom",
    "green chilli",
    "tomato",
    "french beans",
    "green peas",
    "cauliflower",
    "brinjal",
    "cucumber",
    "capsicum",
    "bitter gourd",
    "snake gourd",
    "bottle gourd",
    "drumstick",
    "raw banana",
}


def estimate_shelf_life_days(category: IngredientCategory, canonical_name: str) -> int:
    name = canonical_name.lower()
    if name in {"chicken", "fish", "prawns", "mutton"}:
        return 3
    if name in {"milk", "curd", "buttermilk", "fresh cream", "idli dosa batter", "bread"}:
        return 5
    if name in {"paneer", "tofu"}:
        return 7
    if name == "eggs":
        return 14
    if name in _SHORT_LIFE_PRODUCE:
        return 5
    if category == "produce":
        return 14
    if category == "dairy":
        return 30
    return 180


def get_pantry_base_unit(canonical_name: str, fallback_unit: str = "g") -> str:
    entry = match_price_entry(canonical_name)
    if entry is not None:
        if entry.unit == "kg":
            return "g"
        if entry.unit == "l":
            return "ml"
        return entry.unit
    u = fallback_unit.strip().lower()
    if u in {"l", "ml", "litre", "liter"}:
        return "ml"
    if u in {"pcs", "pc", "piece", "pieces", "nos"}:
        return "pcs"
    if u == "bunch":
        return "bunch"
    return "g"


def to_pantry_quantity(quantity: float, from_unit: str, target_pantry_unit: str) -> float:
    """Convert any recipe/pack unit into clean pantry storage unit (g, ml, pcs, bunch)."""
    if target_pantry_unit == "g":
        return round(convert_quantity(quantity, from_unit, "kg") * 1000.0, 2)
    if target_pantry_unit == "ml":
        return round(convert_quantity(quantity, from_unit, "l") * 1000.0, 2)
    return round(convert_quantity(quantity, from_unit, target_pantry_unit), 2)


def from_pantry_quantity(pantry_qty: float, pantry_unit: str, target_unit: str) -> float:
    tu = target_unit.strip().lower()
    if tu == pantry_unit:
        return round(pantry_qty, 2)
    if pantry_unit == "g":
        if tu in {"g", "gm", "gram", "grams"}:
            return round(pantry_qty, 2)
        if tu == "kg":
            return round(pantry_qty / 1000.0, 3)
        return round(convert_quantity(pantry_qty / 1000.0, "kg", target_unit), 2)
    if pantry_unit == "ml":
        if tu == "ml":
            return round(pantry_qty, 2)
        if tu in {"l", "litre", "litres", "liter"}:
            return round(pantry_qty / 1000.0, 3)
        return round(convert_quantity(pantry_qty / 1000.0, "l", target_unit), 2)
    return round(convert_quantity(pantry_qty, pantry_unit, target_unit), 2)


def compute_pantry_diff(
    needed_items: list[IngredientMatchInput],
    pantry: list[PantryItem],
) -> PantryDiffResponse:
    """Compare meal-plan grocery needs against live home pantry inventory."""
    pantry_map = {item.canonical_ingredient: item for item in pantry if item.remaining_qty > 0}
    lines: list[PantryDiffLine] = []
    total_savings = 0.0
    covered_count = 0
    partial_count = 0

    for item in needed_items:
        entry = match_price_entry(item.name)
        canonical = entry.canonical_name if entry is not None else item.name.strip().lower()
        pantry_item = pantry_map.get(canonical)

        if pantry_item is None:
            lines.append(
                PantryDiffLine(
                    grocery_name=item.name,
                    normalized_name=canonical,
                    needed_qty=item.quantity,
                    needed_unit=item.unit,
                    pantry_available_qty=0.0,
                    pantry_unit=get_pantry_base_unit(canonical, item.unit),
                    covered_qty=0.0,
                    net_to_buy_qty=item.quantity,
                    estimated_savings_inr=0.0,
                    fully_covered=False,
                )
            )
            continue

        needed_in_pantry = max(
            0.0, to_pantry_quantity(item.quantity, item.unit, pantry_item.unit)
        )
        covered_in_pantry = min(needed_in_pantry, pantry_item.remaining_qty)
        net_in_pantry = max(0.0, needed_in_pantry - covered_in_pantry)
        fully_covered = needed_in_pantry > 0 and (
            covered_in_pantry >= needed_in_pantry * 0.9
        )

        # Estimate INR savings from covered quantity
        cost_covered, *_ = price_ingredient(
            canonical, covered_in_pantry, pantry_item.unit, pantry_item.category
        )
        savings = round(cost_covered if covered_in_pantry > 0 else 0.0, 2)
        total_savings += savings

        if fully_covered:
            covered_count += 1
        elif covered_in_pantry > 0:
            partial_count += 1

        net_in_needed_unit = (
            0.0
            if fully_covered
            else max(
                0.0,
                round(
                    from_pantry_quantity(net_in_pantry, pantry_item.unit, item.unit),
                    2,
                ),
            )
        )

        lines.append(
            PantryDiffLine(
                grocery_name=item.name,
                normalized_name=canonical,
                needed_qty=item.quantity,
                needed_unit=item.unit,
                pantry_available_qty=round(pantry_item.remaining_qty, 2),
                pantry_unit=pantry_item.unit,
                covered_qty=round(covered_in_pantry, 2),
                net_to_buy_qty=net_in_needed_unit,
                estimated_savings_inr=savings,
                fully_covered=fully_covered,
            )
        )

    return PantryDiffResponse(
        lines=lines,
        total_estimated_savings_inr=round(total_savings, 2),
        covered_count=covered_count,
        partial_count=partial_count,
    )


def summarize_consumption(
    dish_name: str,
    deductions: list[PantryDeduction],
    pantry: list[PantryItem],
) -> str:
    """Consumption Agent summary noting deducted quantities and expiring items."""
    now = datetime.now(timezone.utc)
    expiring_soon = []
    for p in pantry:
        if p.remaining_qty <= 0:
            continue
        try:
            exp = datetime.fromisoformat(p.estimated_expiry_at)
            if exp - now <= timedelta(hours=72):
                expiring_soon.append(p.display_name)
        except ValueError:
            continue

    if deductions:
        deducted_text = f"Deducted {len(deductions)} ingredients for {dish_name}."
    else:
        deducted_text = f"Marked {dish_name} as cooked."

    if expiring_soon:
        sample = ", ".join(expiring_soon[:3])
        return f"{deducted_text} Use soon: {sample}."
    return deducted_text


@dataclass
class PantryInspection:
    expiring_summary: list[str]
    surplus_summary: list[str]


def inspect_pantry_for_planning(
    pantry: list[PantryItem],
    now: datetime | None = None,
) -> PantryInspection:
    """Partition live pantry items into urgent (expiring <= 72h) and general staples."""
    ref = now or datetime.now(timezone.utc)
    expiring: list[tuple[float, str]] = []
    surplus: list[str] = []

    for item in pantry:
        if item.remaining_qty <= 0:
            continue
        hours_left = 9999.0
        try:
            exp = datetime.fromisoformat(item.estimated_expiry_at)
            hours_left = (exp - ref).total_seconds() / 3600.0
        except ValueError:
            pass

        label = f"{item.display_name} ({item.remaining_qty:g} {item.unit})"
        if hours_left <= 72.0:
            days_left = max(0, round(hours_left / 24.0))
            urgency = "use today" if days_left == 0 else f"~{days_left}d left"
            expiring.append((hours_left, f"{label} - {urgency}"))
        else:
            surplus.append(label)

    expiring.sort(key=lambda pair: pair[0])
    return PantryInspection(
        expiring_summary=[text for _, text in expiring],
        surplus_summary=surplus,
    )
