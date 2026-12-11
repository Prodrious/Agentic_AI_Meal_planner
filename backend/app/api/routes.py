from collections.abc import AsyncIterator
import json
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.agents.graph import stream_meal_plan, swap_single_meal
from app.config import settings
from app.db.repository import PlanRepository
from app.models.schemas import (
    MealPlanRequest,
    MealPlanResponse,
    SavedPlanSummary,
    SwapMealRequest,
)

router = APIRouter(prefix="/api", tags=["meal-planner"])


def get_repo() -> PlanRepository:
    return PlanRepository()


@router.get("/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "groq_configured": bool(settings.groq_api_key),
        "model": settings.groq_model,
    }


@router.post("/plans/generate")
async def generate_plan(request: MealPlanRequest) -> StreamingResponse:
    repo = get_repo()

    async def event_stream() -> AsyncIterator[str]:
        try:
            async for event in stream_meal_plan(request):
                if event.get("event") == "plan_completed":
                    plan_obj = MealPlanResponse.model_validate(event["plan"])
                    await repo.save_plan(plan_obj)
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as exc:
            err_payload = {"event": "error", "message": str(exc)}
            yield f"data: {json.dumps(err_payload)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/plans", response_model=list[SavedPlanSummary])
async def list_saved_plans() -> list[SavedPlanSummary]:
    return await get_repo().list_plans()


@router.get("/plans/{plan_id}", response_model=MealPlanResponse)
async def get_saved_plan(plan_id: str) -> MealPlanResponse:
    plan = await get_repo().get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found.")
    return plan


@router.post("/plans/{plan_id}/swap-meal", response_model=MealPlanResponse)
async def swap_meal_endpoint(plan_id: str, swap_req: SwapMealRequest) -> MealPlanResponse:
    repo = get_repo()
    plan = await repo.get_plan(plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found.")
    try:
        updated = await swap_single_meal(plan, swap_req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await repo.save_plan(updated)
    return updated


@router.delete("/plans/{plan_id}")
async def delete_saved_plan(plan_id: str) -> dict:
    deleted = await get_repo().delete_plan(plan_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Meal plan not found.")
    return {"deleted": True, "plan_id": plan_id}
