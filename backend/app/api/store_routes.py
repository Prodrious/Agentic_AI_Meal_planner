from fastapi import APIRouter, HTTPException, Query

from app.db.repository import StoreRepository
from app.models.schemas import (
    CartItemInput,
    CartResponse,
    MatchIngredientsRequest,
    MatchIngredientsResponse,
    OrderResponse,
    ProductSKU,
)
from app.tools.cart_matcher import match_ingredients_to_skus

store_router = APIRouter(prefix="/api/store", tags=["quick-commerce"])


def get_store_repo() -> StoreRepository:
    return StoreRepository()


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
