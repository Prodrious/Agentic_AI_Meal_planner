from datetime import datetime, timezone
import uuid
import aiosqlite
from app.db.database import get_db_path
from app.models.schemas import (
    CartItemView,
    CartResponse,
    MealPlanResponse,
    OrderItem,
    OrderResponse,
    ProductSKU,
    SavedPlanSummary,
)


class PlanRepository:
    """Async SQLite repository for storing and retrieving meal plans."""

    def __init__(self, db_path: str | None = None):
        self.db_path = db_path or get_db_path()

    async def save_plan(self, plan: MealPlanResponse) -> None:
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                """
                INSERT OR REPLACE INTO meal_plans (
                    plan_id, created_at, cuisine_style, diet_type,
                    days, people, meals_per_day, budget_inr,
                    total_estimated_cost_inr, budget_status, plan_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    plan.plan_id,
                    plan.created_at,
                    plan.request.cuisine_style,
                    plan.request.diet_type,
                    plan.request.days,
                    plan.request.people,
                    plan.request.meals_per_day,
                    plan.request.budget_inr,
                    plan.total_estimated_cost_inr,
                    plan.budget_status,
                    plan.model_dump_json(),
                ),
            )
            await db.commit()

    async def list_plans(self, limit: int = 25) -> list[SavedPlanSummary]:
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(
                """
                SELECT plan_id, created_at, cuisine_style, diet_type,
                       days, people, meals_per_day, budget_inr,
                       total_estimated_cost_inr, budget_status
                FROM meal_plans
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ) as cursor:
                rows = await cursor.fetchall()
        return [SavedPlanSummary(**dict(row)) for row in rows]

    async def get_plan(self, plan_id: str) -> MealPlanResponse | None:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT plan_json FROM meal_plans WHERE plan_id = ?",
                (plan_id,),
            ) as cursor:
                row = await cursor.fetchone()
        if not row:
            return None
        return MealPlanResponse.model_validate_json(row[0])

    async def delete_plan(self, plan_id: str) -> bool:
        async with aiosqlite.connect(self.db_path) as db:
            cursor = await db.execute(
                "DELETE FROM meal_plans WHERE plan_id = ?",
                (plan_id,),
            )
            await db.commit()
            return cursor.rowcount > 0


class StoreRepository:
    """Async SQLite repository for Quick Commerce products, cart, and orders."""

    def __init__(self, db_path: str | None = None):
        self.db_path = db_path or get_db_path()

    @staticmethod
    def _row_to_sku(row: aiosqlite.Row) -> ProductSKU:
        data = dict(row)
        data["in_stock"] = bool(data["in_stock"])
        return ProductSKU(**data)

    async def list_products(
        self,
        category: str | None = None,
        search: str | None = None,
    ) -> list[ProductSKU]:
        query = "SELECT * FROM products WHERE 1=1"
        params: list = []
        if category and category != "all":
            query += " AND category = ?"
            params.append(category)
        if search and search.strip():
            like = f"%{search.strip().lower()}%"
            query += " AND (LOWER(name) LIKE ? OR LOWER(canonical_ingredient) LIKE ? OR LOWER(brand) LIKE ?)"
            params.extend([like, like, like])
        query += " ORDER BY category, name"

        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(query, params) as cursor:
                rows = await cursor.fetchall()
        return [self._row_to_sku(row) for row in rows]

    async def get_product(self, sku_id: str) -> ProductSKU | None:
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(
                "SELECT * FROM products WHERE sku_id = ?",
                (sku_id,),
            ) as cursor:
                row = await cursor.fetchone()
        return self._row_to_sku(row) if row else None

    async def get_cart(self) -> CartResponse:
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(
                """
                SELECT p.*, c.quantity AS cart_qty
                FROM cart_items c
                JOIN products p ON p.sku_id = c.sku_id
                WHERE c.quantity > 0
                ORDER BY c.updated_at DESC
                """
            ) as cursor:
                rows = await cursor.fetchall()

        items: list[CartItemView] = []
        total_items = 0
        subtotal = 0.0
        total_mrp = 0.0
        for row in rows:
            row_dict = dict(row)
            qty = int(row_dict.pop("cart_qty"))
            row_dict["in_stock"] = bool(row_dict["in_stock"])
            sku = ProductSKU(**row_dict)
            line_total = round(qty * sku.price_inr, 2)
            line_mrp = round(qty * sku.mrp_inr, 2)
            items.append(
                CartItemView(
                    sku=sku,
                    quantity=qty,
                    line_total_inr=line_total,
                    line_mrp_inr=line_mrp,
                )
            )
            total_items += qty
            subtotal += line_total
            total_mrp += line_mrp

        subtotal = round(subtotal, 2)
        total_mrp = round(total_mrp, 2)
        return CartResponse(
            items=items,
            total_items=total_items,
            subtotal_inr=subtotal,
            total_mrp_inr=total_mrp,
            total_savings_inr=round(max(0.0, total_mrp - subtotal), 2),
        )

    async def set_cart_item(self, sku_id: str, quantity: int) -> CartResponse:
        product = await self.get_product(sku_id)
        if product is None:
            raise ValueError(f"Product '{sku_id}' not found.")

        now = datetime.now(timezone.utc).isoformat()
        async with aiosqlite.connect(self.db_path) as db:
            if quantity <= 0:
                await db.execute("DELETE FROM cart_items WHERE sku_id = ?", (sku_id,))
            else:
                await db.execute(
                    """
                    INSERT OR REPLACE INTO cart_items (sku_id, quantity, updated_at)
                    VALUES (?, ?, ?)
                    """,
                    (sku_id, quantity, now),
                )
            await db.commit()
        return await self.get_cart()

    async def add_cart_quantities(self, additions: dict[str, int]) -> CartResponse:
        now = datetime.now(timezone.utc).isoformat()
        async with aiosqlite.connect(self.db_path) as db:
            for sku_id, add_qty in additions.items():
                if add_qty <= 0:
                    continue
                async with db.execute(
                    "SELECT quantity FROM cart_items WHERE sku_id = ?",
                    (sku_id,),
                ) as cursor:
                    row = await cursor.fetchone()
                new_qty = min(50, (row[0] if row else 0) + add_qty)
                await db.execute(
                    """
                    INSERT OR REPLACE INTO cart_items (sku_id, quantity, updated_at)
                    VALUES (?, ?, ?)
                    """,
                    (sku_id, new_qty, now),
                )
            await db.commit()
        return await self.get_cart()

    async def clear_cart(self) -> CartResponse:
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("DELETE FROM cart_items")
            await db.commit()
        return await self.get_cart()

    async def checkout_cart(self) -> OrderResponse:
        cart = await self.get_cart()
        if not cart.items:
            raise ValueError("Cart is empty. Add items before checking out.")

        order = OrderResponse(
            order_id=f"ord_{uuid.uuid4().hex[:8]}",
            created_at=datetime.now(timezone.utc).isoformat(),
            items=[
                OrderItem(
                    sku_id=item.sku.sku_id,
                    name=item.sku.name,
                    pack_label=item.sku.pack_label,
                    quantity=item.quantity,
                    unit_price_inr=item.sku.price_inr,
                    line_total_inr=item.line_total_inr,
                )
                for item in cart.items
            ],
            total_inr=cart.subtotal_inr,
            total_savings_inr=cart.total_savings_inr,
            eta_mins=10,
            status="confirmed",
        )

        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                """
                INSERT INTO orders (
                    order_id, created_at, total_inr, total_savings_inr,
                    eta_mins, status, order_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order.order_id,
                    order.created_at,
                    order.total_inr,
                    order.total_savings_inr,
                    order.eta_mins,
                    order.status,
                    order.model_dump_json(),
                ),
            )
            await db.execute("DELETE FROM cart_items")
            await db.commit()
        return order

    async def list_orders(self, limit: int = 10) -> list[OrderResponse]:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT order_json FROM orders ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ) as cursor:
                rows = await cursor.fetchall()
        return [OrderResponse.model_validate_json(row[0]) for row in rows]
