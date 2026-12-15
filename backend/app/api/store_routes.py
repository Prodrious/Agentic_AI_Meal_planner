from fastapi import APIRouter, HTTPException, Query

from app.db.repository import PlanRepository, StoreRepository
from app.models.schemas import (
    CartItemInput,
    CartResponse,
    MarkMealCookedRequest,
    MarkMealCookedResponse,
    MatchIngredientsRequest,
    MatchIngredientsResponse,
    OrderResponse,
    PantryDiffRequest,
    PantryDiffResponse,
    PantryItem,
    PantryItemUpsert,
    ProductSKU,
)
from app.tools.cart_matcher import match_ingredients_to_skus
from app.tools.pantry_ledger import compute_pantry_diff

store_router = APIRouter(prefix="/api/store", tags=["quick-commerce"])


def get_store_repo() -> StoreRepository:
    return StoreRepository()


def get_pantry_repo():
    from app.db.repository import PantryRepository

    return PantryRepository()


def get_plan_repo() -> PlanRepository:
    return PlanRepository()


@store_router.get("/products", response_model=list[ProductSKU])
async def list_products(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[ProductSKU]:
    return await get_store_repo().list_products(category=category, search=search)


@store_router.get("/cart", response_model=CartResponse)
async def get_cart() -> CartResponse:
    return await get_store_repo().get_cart()


@store_router.post("/cart/items", response_model=CartResponse)
async def upsert_cart_item(payload: CartItemInput) -> CartResponse:
    try:
        return await get_store_repo().set_cart_item(payload.sku_id, payload.quantity)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@store_router.delete("/cart/items/{sku_id}", response_model=CartResponse)
async def remove_cart_item(sku_id: str) -> CartResponse:
    try:
        return await get_store_repo().set_cart_item(sku_id, 0)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@store_router.delete("/cart", response_model=CartResponse)
async def clear_cart() -> CartResponse:
    return await get_store_repo().clear_cart()


@store_router.post("/cart/match-ingredients", response_model=MatchIngredientsResponse)
async def match_ingredients_endpoint(
    payload: MatchIngredientsRequest,
) -> MatchIngredientsResponse:
    repo = get_store_repo()
    catalog = await repo.list_products()
    matched, unmatched = match_ingredients_to_skus(payload.ingredients, catalog)

    added_packs = 0
    if payload.add_to_cart and matched:
        additions = {line.sku.sku_id: line.packs_needed for line in matched}
        added_packs = sum(additions.values())
        cart = await repo.add_cart_quantities(additions)
    else:
        cart = await repo.get_cart()

    return MatchIngredientsResponse(
        matched=matched,
        unmatched=unmatched,
        added_packs=added_packs,
        cart=cart,
    )


@store_router.post("/checkout", response_model=OrderResponse)
async def checkout_cart() -> OrderResponse:
    try:
        return await get_store_repo().checkout_cart()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@store_router.get("/orders", response_model=list[OrderResponse])
async def list_orders() -> list[OrderResponse]:
    return await get_store_repo().list_orders()


# --- Order-to-Pantry Ledger & Consumption Agent Endpoints ---


@store_router.get("/pantry", response_model=list[PantryItem])
async def list_pantry() -> list[PantryItem]:
    return await get_pantry_repo().list_pantry()


@store_router.post("/pantry/items", response_model=list[PantryItem])
async def upsert_pantry_item(payload: PantryItemUpsert) -> list[PantryItem]:
    return await get_pantry_repo().upsert_pantry_item(
        name=payload.name,
        quantity=payload.quantity,
        unit=payload.unit,
        category=payload.category,
    )


@store_router.delete("/pantry/items/{canonical_ingredient}", response_model=list[PantryItem])
async def delete_pantry_item(canonical_ingredient: str) -> list[PantryItem]:
    return await get_pantry_repo().delete_pantry_item(canonical_ingredient)


@store_router.post("/pantry/diff", response_model=PantryDiffResponse)
async def diff_pantry_against_groceries(payload: PantryDiffRequest) -> PantryDiffResponse:
    pantry = await get_pantry_repo().list_pantry()
    return compute_pantry_diff(payload.items, pantry)


@store_router.get("/pantry/cooked/{plan_id}", response_model=list[str])
async def get_cooked_meals(plan_id: str) -> list[str]:
    return await get_pantry_repo().get_cooked_meal_ids(plan_id)


@store_router.post("/pantry/consume-meal", response_model=MarkMealCookedResponse)
async def consume_meal_endpoint(payload: MarkMealCookedRequest) -> MarkMealCookedResponse:
    plan = await get_plan_repo().get_plan(payload.plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Meal plan not found.")

    day = next((d for d in plan.days if d.day_number == payload.day_number), None)
    if day is None:
        raise HTTPException(status_code=404, detail=f"Day {payload.day_number} not found.")

    meal = next((m for m in day.meals if m.meal_id == payload.meal_id), None)
    if meal is None:
        raise HTTPException(status_code=404, detail=f"Meal '{payload.meal_id}' not found.")

    already_cooked, deductions, pantry, cooked_ids, summary = await get_pantry_repo().consume_meal(
        payload.plan_id, meal
    )
    return MarkMealCookedResponse(
        plan_id=payload.plan_id,
        meal_id=payload.meal_id,
        already_cooked=already_cooked,
        deductions=deductions,
        pantry=pantry,
        cooked_meal_ids=cooked_ids,
        agent_summary=summary,
    )
