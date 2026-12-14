import math
from app.models.schemas import (
    IngredientMatchInput,
    MatchedCartLine,
    ProductSKU,
)
from app.tools.pricing_tools import convert_quantity, match_price_entry


def match_ingredients_to_skus(
    ingredients: list[IngredientMatchInput],
    catalog: list[ProductSKU],
) -> tuple[list[MatchedCartLine], list[str]]:
    """
    Map meal-planner or recipe ingredients onto retail Quick Commerce SKUs
    and calculate the exact number of retail packs needed.
    """
    by_canonical: dict[str, ProductSKU] = {
        sku.canonical_ingredient: sku for sku in catalog if sku.in_stock
    }

    # Aggregate requested quantities in each SKU's pack_unit before rounding up to whole packs
    grouped: dict[str, dict] = {}
    unmatched: list[str] = []

    for ing in ingredients:
        entry = match_price_entry(ing.name)
        if entry is None or entry.canonical_name not in by_canonical:
            unmatched.append(ing.name)
            continue

        sku = by_canonical[entry.canonical_name]
        converted = convert_quantity(ing.quantity, ing.unit, sku.pack_unit)
        if sku.sku_id not in grouped:
            grouped[sku.sku_id] = {
                "sku": sku,
                "needed_in_pack_unit": 0.0,
                "requested_names": [],
                "requested_quantity": 0.0,
                "requested_unit": sku.pack_unit,
            }
        grouped[sku.sku_id]["needed_in_pack_unit"] += max(0.0, converted)
        grouped[sku.sku_id]["requested_names"].append(ing.name)
        grouped[sku.sku_id]["requested_quantity"] += max(0.0, converted)

    matched_lines: list[MatchedCartLine] = []
    for data in grouped.values():
        sku: ProductSKU = data["sku"]
        needed = data["needed_in_pack_unit"]
        packs = max(1, math.ceil(needed / max(0.001, sku.pack_size)))
        matched_lines.append(
            MatchedCartLine(
                requested_name=", ".join(dict.fromkeys(data["requested_names"])),
                requested_quantity=round(data["requested_quantity"], 2),
                requested_unit=data["requested_unit"],
                sku=sku,
                packs_needed=packs,
                line_total_inr=round(packs * sku.price_inr, 2),
            )
        )

    matched_lines.sort(key=lambda line: (line.sku.category, line.sku.name))
    return matched_lines, unmatched
