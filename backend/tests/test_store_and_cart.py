from pathlib import Path
import pytest
from httpx import ASGITransport, AsyncClient

from app.agents.graph import build_planner_graph
from app.agents.state import PlannerState
from app.api import store_routes
from app.data.catalog_seed import build_seed_catalog
from app.db.database import init_db
from app.db.repository import StoreRepository
from app.main import app
from app.models.schemas import IngredientMatchInput, MealPlanRequest
from app.tools.cart_matcher import match_ingredients_to_skus


def test_catalog_seed_and_pack_size_rounding():
    catalog = build_seed_catalog()
    assert len(catalog) >= 70
    chicken_sku = next(s for s in catalog if s.canonical_ingredient == "chicken")
    assert chicken_sku.pack_size == 500.0
    assert chicken_sku.pack_unit == "g"

    matched, unmatched = match_ingredients_to_skus(
        [
            IngredientMatchInput(name="chicken curry cut", quantity=650, unit="g", category="protein"),
            IngredientMatchInput(name="red onion", quantity=200, unit="g", category="produce"),
            IngredientMatchInput(name="eggs", quantity=4, unit="pcs", category="protein"),
            IngredientMatchInput(name="Unknown Alien Spice", quantity=10, unit="g", category="pantry"),
        ],
        catalog,
    )
    assert "Unknown Alien Spice" in unmatched
    by_canonical = {m.sku.canonical_ingredient: m for m in matched}
    # 650g chicken in 500g packs -> needs 2 packs
    assert by_canonical["chicken"].packs_needed == 2
    # 200g onion in 500g pack -> needs 1 pack
    assert by_canonical["onion"].packs_needed == 1
    # 4 eggs in 6 pcs pack -> needs 1 pack
    assert by_canonical["eggs"].packs_needed == 1


@pytest.mark.asyncio
async def test_store_endpoints_cart_match_and_checkout(tmp_path: Path, monkeypatch):
    db_file = str(tmp_path / "test_store.db")
    await init_db(db_file)
    monkeypatch.setattr(store_routes, "get_store_repo", lambda: StoreRepository(db_file))

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. List products and search
        prods = await client.get("/api/store/products?category=grains&search=matta")
        assert prods.status_code == 200
        items = prods.json()
        assert len(items) == 1
        assert items[0]["canonical_ingredient"] == "matta rice"

        # 2. Add item manually to cart
        sku_id = items[0]["sku_id"]
        cart_res = await client.post("/api/store/cart/items", json={"sku_id": sku_id, "quantity": 2})
        assert cart_res.status_code == 200
        assert cart_res.json()["total_items"] == 2

        # 3. Match ingredients from meal planner & add packs to cart
        match_res = await client.post(
            "/api/store/cart/match-ingredients",
            json={
                "ingredients": [
                    {"name": "paneer", "quantity": 300, "unit": "g", "category": "protein"},
                    {"name": "tomato", "quantity": 500, "unit": "g", "category": "produce"},
                ],
                "add_to_cart": True,
            },
        )
        assert match_res.status_code == 200
        mdata = match_res.json()
        # 300g paneer -> 2 x 200g packs, 500g tomato -> 1 x 500g pack => 3 added packs
        assert mdata["added_packs"] == 3
        assert mdata["cart"]["total_items"] == 5

        # 4. 1-click checkout clears cart & creates confirmed order
        checkout_res = await client.post("/api/store/checkout")
        assert checkout_res.status_code == 200
        order = checkout_res.json()
        assert order["status"] == "confirmed"
        assert order["eta_mins"] == 10
        assert order["total_inr"] > 0

        empty_cart = await client.get("/api/store/cart")
        assert empty_cart.json()["total_items"] == 0

        orders_res = await client.get("/api/store/orders")
        assert len(orders_res.json()) == 1
        assert orders_res.json()[0]["order_id"] == order["order_id"]


@pytest.mark.asyncio
async def test_menu_architect_receives_cart_preferred_ingredients():
    captured_prompts: list[str] = []

    class _MockStructured:
        def __init__(self, schema):
            self.schema = schema

        async def ainvoke(self, messages):
            captured_prompts.append(messages[-1].content)
            from app.agents.graph import MenuOutlineOutput, OutlineSlotSchema

            return MenuOutlineOutput(
                slots=[
                    OutlineSlotSchema(
                        day_number=1,
                        slot="Main Meal",
                        dish_name="Kerala Kadala Curry & Puttu",
                        is_veg=True,
                        key_ingredients_hint="black chickpeas, rice flour, coconut",
                    )
                ]
            )

    class _MockLLM:
        def with_structured_output(self, schema):
            return _MockStructured(schema)

    graph = build_planner_graph(llm_factory=lambda: _MockLLM())
    req = MealPlanRequest(
        budget_inr=400,
        days=1,
        people=2,
        meals_per_day=1,
        diet_type="veg",
        cuisine_style="south_indian",
        preferred_ingredients=["black chickpeas", "coconut"],
    )
    # Invoke just the menu_architect node directly via compiled graph node lookup
    state: PlannerState = {
        "request": req,
        "menu_outline": [],
        "days": [],
        "grocery_list": [],
        "batch_prep_guide": [],
        "total_cost_inr": 0.0,
        "budget_delta_inr": 0.0,
        "expensive_meals_summary": [],
        "retry_count": 0,
        "max_retries": 1,
        "agent_notes": "",
    }
    await graph.nodes["menu_architect"].ainvoke(state)
    assert captured_prompts
    assert "black chickpeas, coconut" in captured_prompts[0]
