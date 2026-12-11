import pytest
from app.agents.graph import (
    BatchPrepOutput,
    BudgetRefinementOutput,
    DaysBatchOutput,
    MealReplacement,
    MenuOutlineOutput,
    OutlineSlotSchema,
    SingleMealOutput,
    stream_meal_plan,
    swap_single_meal,
)
from app.models.schemas import (
    BatchPrepTask,
    DayPlan,
    IngredientItem,
    MealItem,
    MealPlanRequest,
    SwapMealRequest,
)


class _FakeStructuredLLM:
    def __init__(self, schema, state_tracker):
        self.schema = schema
        self.state_tracker = state_tracker

    async def ainvoke(self, messages):
        if self.schema is MenuOutlineOutput:
            return MenuOutlineOutput(
                slots=[
                    OutlineSlotSchema(
                        day_number=1,
                        slot="Breakfast",
                        dish_name="Idli & Sambar",
                        is_veg=True,
                        key_ingredients_hint="idli batter, toor dal",
                    ),
                    OutlineSlotSchema(
                        day_number=1,
                        slot="Dinner",
                        dish_name="Paneer Butter Masala & Roti",
                        is_veg=True,
                        key_ingredients_hint="paneer, wheat flour, butter",
                    ),
                ],
                planning_note="Initial menu outline",
            )
        if self.schema is DaysBatchOutput:
            # Make Dinner intentionally expensive (> ₹200 budget) so BudgetRefiner triggers
            return DaysBatchOutput(
                days=[
                    DayPlan(
                        day_number=1,
                        meals=[
                            MealItem(
                                meal_id="d1_m1",
                                slot="Breakfast",
                                dish_name="Idli & Sambar",
                                short_description="Steamed rice cakes with lentil stew",
                                prep_time_mins=10,
                                cook_time_mins=15,
                                servings=2,
                                ingredients=[
                                    IngredientItem(name="idli dosa batter", quantity=300, unit="g", category="grains"),
                                    IngredientItem(name="toor dal", quantity=100, unit="g", category="protein"),
                                ],
                                preparation_steps=["Steam idlis", "Boil dal and temper"],
                                storage_tip="Store sambar in fridge",
                                is_veg=True,
                            ),
                            MealItem(
                                meal_id="d1_m2",
                                slot="Dinner",
                                dish_name="Royal Paneer & Cashew Curry",
                                short_description="Rich paneer curry",
                                prep_time_mins=15,
                                cook_time_mins=25,
                                servings=2,
                                ingredients=[
                                    IngredientItem(name="paneer", quantity=500, unit="g", category="protein"),
                                    IngredientItem(name="cashew nuts", quantity=150, unit="g", category="pantry"),
                                ],
                                preparation_steps=["Grind cashew", "Simmer paneer"],
                                storage_tip="Refrigerate 2 days",
                                is_veg=True,
                            ),
                        ],
                    )
                ]
            )
        if self.schema is BudgetRefinementOutput:
            self.state_tracker["refined"] += 1
            return BudgetRefinementOutput(
                replacements=[
                    MealReplacement(
                        day_number=1,
                        meal=MealItem(
                            meal_id="d1_m2",
                            slot="Dinner",
                            dish_name="Dal Tadka & Phulka",
                            short_description="Comforting yellow lentils with whole wheat rotis",
                            prep_time_mins=10,
                            cook_time_mins=20,
                            servings=2,
                            ingredients=[
                                IngredientItem(name="moong dal", quantity=150, unit="g", category="protein"),
                                IngredientItem(name="whole wheat flour", quantity=200, unit="g", category="grains"),
                                IngredientItem(name="onion", quantity=100, unit="g", category="produce"),
                            ],
                            preparation_steps=["Pressure cook dal", "Temper with cumin", "Roll and cook phulkas"],
                            storage_tip="Dal keeps 3 days in fridge",
                            is_veg=True,
                        ),
                    )
                ],
                refinement_note="Replaced pricey paneer cashew curry with Dal Tadka & Phulka",
            )
        if self.schema is BatchPrepOutput:
            return BatchPrepOutput(
                tasks=[
                    BatchPrepTask(
                        task_title="Prep Dal & Chopped Onions",
                        prep_day="Day 0 Evening",
                        duration_mins=25,
                        applies_to_meals=["Idli & Sambar", "Dal Tadka & Phulka"],
                        instructions=["Rinse and soak dals", "Dice onions into airtight box"],
                        storage_method="Airtight glass container in fridge",
                        shelf_life="3 days",
                    )
                ]
            )
        if self.schema is SingleMealOutput:
            return SingleMealOutput(
                meal=MealItem(
                    meal_id="d1_m2",
                    slot="Dinner",
                    dish_name="Vegetable Khichdi",
                    short_description="One-pot spiced rice and moong dal",
                    prep_time_mins=10,
                    cook_time_mins=20,
                    servings=2,
                    ingredients=[
                        IngredientItem(name="sona masoori rice", quantity=150, unit="g", category="grains"),
                        IngredientItem(name="moong dal", quantity=100, unit="g", category="protein"),
                    ],
                    preparation_steps=["Wash rice and dal", "Pressure cook with turmeric"],
                    storage_tip="Best fresh or refrigerated 2 days",
                    is_veg=True,
                )
            )
        raise AssertionError(f"Unexpected schema {self.schema}")


class _FakeLLM:
    def __init__(self):
        self.tracker = {"refined": 0}

    def with_structured_output(self, schema):
        return _FakeStructuredLLM(schema, self.tracker)


@pytest.mark.asyncio
async def test_langgraph_budget_refinement_loop_and_swap():
    fake_llm = _FakeLLM()
    req = MealPlanRequest(
        budget_inr=120.0,
        days=1,
        people=2,
        meals_per_day=2,
        diet_type="veg",
        cuisine_style="south_indian",
    )

    events = []
    async for ev in stream_meal_plan(req, llm_factory=lambda: fake_llm):
        events.append(ev)

    assert fake_llm.tracker["refined"] == 1
    completed = [e for e in events if e["event"] == "plan_completed"]
    assert len(completed) == 1

    plan_data = completed[0]["plan"]
    assert plan_data["budget_status"] == "within_budget"
    assert plan_data["refinement_iterations"] == 1
    assert plan_data["total_estimated_cost_inr"] <= 120.0
    assert plan_data["days"][0]["meals"][1]["dish_name"] == "Dal Tadka & Phulka"

    # Now test single meal swap
    from app.models.schemas import MealPlanResponse

    plan_obj = MealPlanResponse.model_validate(plan_data)
    swapped = await swap_single_meal(
        plan_obj,
        SwapMealRequest(day_number=1, meal_id="d1_m2", user_preference="One-pot meal"),
        llm_factory=lambda: fake_llm,
    )
    assert swapped.days[0].meals[1].dish_name == "Vegetable Khichdi"
    assert swapped.total_estimated_cost_inr > 0


@pytest.mark.asyncio
async def test_invoke_structured_recovers_from_malformed_json_retry():
    from app.agents.graph import _invoke_structured

    class _FlakyStructuredLLM:
        def __init__(self):
            self.calls = 0

        def with_structured_output(self, schema):
            return self

        async def ainvoke(self, messages):
            self.calls += 1
            if self.calls == 1:
                raise ValueError("Expecting ',' delimiter: line 412 column 14")
            return MenuOutlineOutput(
                slots=[
                    OutlineSlotSchema(
                        day_number=1,
                        slot="Breakfast",
                        dish_name="Puttu & Kadala",
                        is_veg=True,
                        key_ingredients_hint="rice flour, black chickpeas",
                    )
                ],
                planning_note="Recovered on retry",
            )

    flaky = _FlakyStructuredLLM()
    res = await _invoke_structured(flaky, MenuOutlineOutput, "sys", "user")
    assert isinstance(res, MenuOutlineOutput)
    assert res.slots[0].dish_name == "Puttu & Kadala"
    assert flaky.calls == 3  # 1 structured + 1 fallback + 1 retry structured

