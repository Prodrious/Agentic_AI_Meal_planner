import json
from pathlib import Path
import pytest
from httpx import ASGITransport, AsyncClient

from app.api import routes
from app.db.database import init_db
from app.db.repository import PlanRepository
from app.main import app


@pytest.mark.asyncio
async def test_api_health_and_crud_flow(tmp_path: Path, monkeypatch):
    db_file = str(tmp_path / "test_planner.db")
    await init_db(db_file)
    monkeypatch.setattr(routes, "get_repo", lambda: PlanRepository(db_file))

    async def fake_stream(request):
        yield {"event": "node_started", "node": "menu_architect", "message": "Planning..."}
        yield {
            "event": "plan_completed",
            "plan": {
                "plan_id": "plan_test_123",
                "created_at": "2026-12-11T10:00:00+00:00",
                "request": request.model_dump(),
                "days": [
                    {
                        "day_number": 1,
                        "meals": [
                            {
                                "meal_id": "d1_m1",
                                "slot": "Breakfast",
                                "dish_name": "Appam & Veg Stew",
                                "short_description": "Lacy rice hoppers with coconut stew",
                                "prep_time_mins": 15,
                                "cook_time_mins": 20,
                                "servings": 2,
                                "ingredients": [
                                    {
                                        "name": "rice flour",
                                        "quantity": 200,
                                        "unit": "g",
                                        "category": "grains",
                                        "estimated_cost_inr": 14.0,
                                    }
                                ],
                                "preparation_steps": ["Make batter", "Cook appam"],
                                "storage_tip": "Keep batter chilled",
                                "estimated_cost_inr": 14.0,
                                "is_veg": True,
                            }
                        ],
                        "day_total_inr": 14.0,
                    }
                ],
                "grocery_list": [
                    {
                        "name": "Rice Flour",
                        "normalized_name": "rice flour",
                        "total_quantity": 200.0,
                        "unit": "g",
                        "category": "grains",
                        "estimated_cost_inr": 14.0,
                        "price_source": "curated",
                    }
                ],
                "batch_prep_guide": [],
                "total_estimated_cost_inr": 14.0,
                "budget_status": "within_budget",
                "refinement_iterations": 0,
                "agent_notes": "Test plan",
            },
        }

    monkeypatch.setattr(routes, "stream_meal_plan", fake_stream)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        health = await client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        res = await client.post(
            "/api/plans/generate",
            json={
                "budget_inr": 800,
                "days": 1,
                "people": 2,
                "meals_per_day": 1,
                "diet_type": "veg",
                "cuisine_style": "south_indian",
            },
        )
        assert res.status_code == 200
        lines = [line for line in res.text.splitlines() if line.startswith("data: ")]
        assert len(lines) == 2
        final_ev = json.loads(lines[-1].replace("data: ", "", 1))
        assert final_ev["plan"]["plan_id"] == "plan_test_123"

        listed = await client.get("/api/plans")
        assert listed.status_code == 200
        assert len(listed.json()) == 1
        assert listed.json()[0]["plan_id"] == "plan_test_123"

        fetched = await client.get("/api/plans/plan_test_123")
        assert fetched.status_code == 200
        assert fetched.json()["days"][0]["meals"][0]["dish_name"] == "Appam & Veg Stew"

        deleted = await client.delete("/api/plans/plan_test_123")
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True

        missing = await client.get("/api/plans/plan_test_123")
        assert missing.status_code == 404

        invalid = await client.post(
            "/api/plans/generate",
            json={
                "budget_inr": 800,
                "days": 1,
                "people": 2,
                "meals_per_day": 1,
                "diet_type": "veg",
                "cuisine_style": "kerala",
            },
        )
        assert invalid.status_code == 422
