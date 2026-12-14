from dataclasses import dataclass
import re
from app.data.ingredient_prices import (
    CATEGORY_FALLBACK_PER_KG_OR_L,
    CATEGORY_FALLBACK_PER_PC,
    CURATED_PRICES,
    PriceEntry,
)
from app.models.schemas import (
    DayPlan,
    GroceryItem,
    IngredientCategory,
)


@dataclass
class AuditResult:
    days: list[DayPlan]
    grocery_list: list[GroceryItem]
    total_cost_inr: float
    budget_delta_inr: float
    is_within_budget: bool
    expensive_meals_summary: list[str]


def _clean_name(name: str) -> str:
    cleaned = re.sub(r"\([^)]*\)", "", name.lower())
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _build_alias_index() -> list[tuple[str, PriceEntry]]:
    pairs: list[tuple[str, PriceEntry]] = []
    for entry in CURATED_PRICES:
        pairs.append((entry.canonical_name, entry))
        for alias in entry.aliases:
            pairs.append((alias, entry))
    # Sort longest match first so "coconut oil" matches before "coconut"
    pairs.sort(key=lambda pair: len(pair[0]), reverse=True)
    return pairs


_ALIAS_INDEX = _build_alias_index()


def match_price_entry(ingredient_name: str) -> PriceEntry | None:
    """Find best matching PriceEntry using exact, substring, and token overlap."""
    cleaned = _clean_name(ingredient_name)
    if not cleaned:
        return None

    for key, entry in _ALIAS_INDEX:
        if cleaned == key:
            return entry

    for key, entry in _ALIAS_INDEX:
        if re.search(rf"\b{re.escape(key)}\b", cleaned):
            return entry

    cleaned_tokens = set(cleaned.split())
    best_entry: PriceEntry | None = None
    best_overlap = 0
    for key, entry in _ALIAS_INDEX:
        key_tokens = set(key.split())
        overlap = len(cleaned_tokens & key_tokens)
        if overlap > best_overlap and overlap >= len(key_tokens):
            best_overlap = overlap
            best_entry = entry
    return best_entry


def convert_quantity(quantity: float, from_unit: str, to_unit: str) -> float:
    """Convert culinary units to target pricing base unit."""
    u = from_unit.strip().lower()
    target = to_unit.strip().lower()

    if u == target:
        return quantity

    # Weight conversions -> kg
    weight_to_kg = {
        "kg": 1.0,
        "g": 0.001,
        "gm": 0.001,
        "gram": 0.001,
        "grams": 0.001,
    }
    # Volume conversions -> l
    vol_to_l = {
        "l": 1.0,
        "litre": 1.0,
        "litres": 1.0,
        "liter": 1.0,
        "ml": 0.001,
    }
    # Culinary approximations (in kg or l equivalently ~ water/spice density)
    culinary_to_kg_or_l = {
        "cup": 0.2,
        "cups": 0.2,
        "tbsp": 0.015,
        "tsp": 0.005,
        "pinch": 0.001,
    }
    count_units = {"pcs", "pc", "piece", "pieces", "nos", "no", "whole", "clove", "cloves", "sprig", "sprigs"}

    if target == "kg":
        if u in weight_to_kg:
            return quantity * weight_to_kg[u]
        if u in vol_to_l:
            return quantity * vol_to_l[u]
        if u in culinary_to_kg_or_l:
            return quantity * culinary_to_kg_or_l[u]
        if u in count_units:
            # Approximate medium whole produce/item weight (e.g. 1 onion/tomato ~ 100g, 1 clove garlic ~ 5g)
            return quantity * (0.005 if "clove" in u else 0.1)
        if u == "bunch":
            return quantity * 0.1

    if target == "l":
        if u in vol_to_l:
            return quantity * vol_to_l[u]
        if u in weight_to_kg:
            return quantity * weight_to_kg[u]
        if u in culinary_to_kg_or_l:
            return quantity * culinary_to_kg_or_l[u]

    if target == "pcs":
        if u in count_units:
            return quantity
        if u in weight_to_kg:
            # e.g. grated coconut in grams -> ~250g per coconut
            return max(0.25, (quantity * weight_to_kg[u]) / 0.25)
        if u in culinary_to_kg_or_l:
            return max(0.2, (quantity * culinary_to_kg_or_l[u]) / 0.25)

    if target == "bunch":
        if u == "bunch":
            return quantity
        if u in count_units:
            return max(0.15, quantity * 0.08)
        if u in weight_to_kg:
            return max(0.25, (quantity * weight_to_kg[u]) / 0.1)
        if u in culinary_to_kg_or_l:
            return max(0.2, (quantity * culinary_to_kg_or_l[u]) / 0.1)

    return quantity


def price_ingredient(
    name: str,
    quantity: float,
    unit: str,
    category: IngredientCategory,
) -> tuple[float, str, float, str, IngredientCategory, str]:
    """
    Price a single ingredient.
    Returns:
        (cost_inr, canonical_name, base_qty, base_unit, resolved_category, price_source)
    """
    entry = match_price_entry(name)
    if entry is not None:
        base_qty = convert_quantity(quantity, unit, entry.unit)
        cost = round(base_qty * entry.price_inr, 2)
        return (
            max(0.5, cost),
            entry.canonical_name,
            base_qty,
            entry.unit,
            entry.category,
            "curated",
        )

    u = unit.strip().lower()
    if u in {"pcs", "pc", "piece", "pieces", "nos", "whole", "bunch"}:
        rate = CATEGORY_FALLBACK_PER_PC.get(category, 20.0)
        base_qty = quantity
        base_unit = "bunch" if u == "bunch" else "pcs"
    else:
        rate = CATEGORY_FALLBACK_PER_KG_OR_L.get(category, 100.0)
        base_unit = "l" if u in {"l", "ml", "litre", "liter"} else "kg"
        base_qty = convert_quantity(quantity, unit, base_unit)

    cost = round(base_qty * rate, 2)
    return (
        max(0.5, cost),
        _clean_name(name) or name.lower(),
        base_qty,
        base_unit,
        category,
        "category_fallback",
    )


def _format_display_quantity(qty: float, unit: str) -> tuple[float, str]:
    """Convert tiny kg/l totals to g/ml for readable grocery shopping lists without rounding to 0."""
    if unit == "kg" and qty < 1.0:
        grams = qty * 1000.0
        return (round(grams, 1) if grams < 10 else round(grams, 0)), "g"
    if unit == "l" and qty < 1.0:
        mls = qty * 1000.0
        return (round(mls, 1) if mls < 10 else round(mls, 0)), "ml"
    if unit in {"pcs", "bunch"}:
        return max(0.5, round(qty, 1)), unit
    return max(0.01, round(qty, 2)), unit


def audit_and_aggregate_plan(days: list[DayPlan], budget_inr: float) -> AuditResult:
    """
    Deterministically price every ingredient and meal, aggregate the grocery list,
    and identify the costliest meals if over budget.
    """
    aggregated: dict[tuple[str, str], dict] = {}
    meal_costs: list[tuple[float, str]] = []
    updated_days: list[DayPlan] = []
    grand_total = 0.0

    for day in days:
        day_total = 0.0
        updated_meals = []
        for meal in day.meals:
            meal_total = 0.0
            updated_ingredients = []
            for ing in meal.ingredients:
                cost, canonical, base_qty, base_unit, cat, source = price_ingredient(
                    ing.name, ing.quantity, ing.unit, ing.category
                )
                updated_ing = ing.model_copy(
                    update={"estimated_cost_inr": cost, "category": cat}
                )
                updated_ingredients.append(updated_ing)
                meal_total += cost

                key = (canonical, base_unit)
                if key not in aggregated:
                    aggregated[key] = {
                        "name": canonical.title(),
                        "normalized_name": canonical,
                        "base_qty": 0.0,
                        "base_unit": base_unit,
                        "category": cat,
                        "cost": 0.0,
                        "price_source": source,
                    }
                aggregated[key]["base_qty"] += base_qty
                aggregated[key]["cost"] += cost

            meal_total = round(meal_total, 2)
            updated_meal = meal.model_copy(
                update={
                    "ingredients": updated_ingredients,
                    "estimated_cost_inr": meal_total,
                }
            )
            updated_meals.append(updated_meal)
            day_total += meal_total
            meal_costs.append(
                (
                    meal_total,
                    f"Day {day.day_number} {meal.slot} ({meal.meal_id}): {meal.dish_name} — ₹{meal_total:.0f}",
                )
            )

        day_total = round(day_total, 2)
        updated_days.append(
            day.model_copy(update={"meals": updated_meals, "day_total_inr": day_total})
        )
        grand_total += day_total

    grand_total = round(grand_total, 2)
    grocery_list: list[GroceryItem] = []
    for item in aggregated.values():
        disp_qty, disp_unit = _format_display_quantity(item["base_qty"], item["base_unit"])
        grocery_list.append(
            GroceryItem(
                name=item["name"],
                normalized_name=item["normalized_name"],
                total_quantity=disp_qty,
                unit=disp_unit,
                category=item["category"],
                estimated_cost_inr=round(item["cost"], 2),
                price_source=item["price_source"],
            )
        )

    grocery_list.sort(key=lambda g: (g.category, -g.estimated_cost_inr))
    meal_costs.sort(key=lambda m: m[0], reverse=True)
    top_expensive = [label for _, label in meal_costs[:5]]

    budget_delta = round(grand_total - budget_inr, 2)
    return AuditResult(
        days=updated_days,
        grocery_list=grocery_list,
        total_cost_inr=grand_total,
        budget_delta_inr=budget_delta,
        is_within_budget=grand_total <= budget_inr,
        expensive_meals_summary=top_expensive,
    )
