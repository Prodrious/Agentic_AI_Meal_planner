import pytest
from app.models.schemas import DayPlan, IngredientItem, MealItem
from app.tools.pricing_tools import (
    audit_and_aggregate_plan,
    convert_quantity,
    match_price_entry,
    price_ingredient,
)


def test_alias_matching_and_longest_match_priority():
    oil = match_price_entry("Pure Coconut Oil")
    assert oil is not None
    assert oil.canonical_name == "coconut oil"

    coconut = match_price_entry("Fresh grated coconut")
    assert coconut is not None
    assert coconut.canonical_name == "coconut"

    shallots = match_price_entry("Small onion (cheriya ulli)")
    assert shallots is not None
    assert shallots.canonical_name == "shallots"


def test_unit_conversions():
    assert convert_quantity(500, "g", "kg") == pytest.approx(0.5)
    assert convert_quantity(250, "ml", "l") == pytest.approx(0.25)
    assert convert_quantity(2, "tbsp", "l") == pytest.approx(0.03)


def test_price_ingredient_fallback():
    cost, name, _, unit, cat, source = price_ingredient("Exotic Dragonfruit", 500, "g", "produce")
    assert source == "category_fallback"
    assert unit == "kg"
    assert cat == "produce"
    assert cost > 0


def test_audit_and_aggregate_over_budget_detection():
    days = [
        DayPlan(
            day_number=1,
            meals=[
                MealItem(
                    meal_id="d1_m1",
                    slot="Breakfast",
                    dish_name="Puttu and Kadala Curry",
                    short_description="Steamed rice cake with spiced black chickpeas",
                    prep_time_mins=15,
                    cook_time_mins=20,
                    servings=2,
                    ingredients=[
                        IngredientItem(name="rice flour", quantity=200, unit="g", category="grains"),
                        IngredientItem(name="black chickpeas", quantity=150, unit="g", category="protein"),
                        IngredientItem(name="onion", quantity=100, unit="g", category="produce"),
                    ],
                    preparation_steps=["Soak kadala", "Pressure cook", "Steam puttu"],
                    storage_tip="Refrigerate kadala up to 3 days",
                    is_veg=True,
                ),
                MealItem(
                    meal_id="d1_m2",
                    slot="Dinner",
                    dish_name="Malabar Prawns Roast",
                    short_description="Spicy roasted prawns",
                    prep_time_mins=20,
                    cook_time_mins=25,
                    servings=2,
                    ingredients=[
                        IngredientItem(name="prawns", quantity=600, unit="g", category="protein"),
                        IngredientItem(name="onion", quantity=200, unit="g", category="produce"),
                        IngredientItem(name="coconut oil", quantity=30, unit="ml", category="spices_oils"),
                    ],
                    preparation_steps=["Clean prawns", "Roast masala", "Simmer"],
                    storage_tip="Consume within 1 day",
                    is_veg=False,
                ),
            ],
        )
    ]

    result = audit_and_aggregate_plan(days, budget_inr=150.0)
    assert result.total_cost_inr > 150.0
    assert not result.is_within_budget
    assert result.budget_delta_inr > 0
    # Onions from both meals should aggregate into one grocery item (300g)
    onion_items = [g for g in result.grocery_list if g.normalized_name == "onion"]
    assert len(onion_items) == 1
    assert onion_items[0].total_quantity == pytest.approx(300.0)
    assert onion_items[0].unit == "g"
    # Expensive meal summary should rank prawns roast first
    assert "Malabar Prawns Roast" in result.expensive_meals_summary[0]
