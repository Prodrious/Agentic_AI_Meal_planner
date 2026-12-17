import json
from datetime import datetime, timedelta, timezone
import uuid
import aiosqlite
from app.db.database import get_db_path
from app.models.schemas import (
    CartItemView,
    CartResponse,
    IngredientCategory,
    MealItem,
    MealPlanResponse,
    OrderItem,
    OrderResponse,
    PantryDeduction,
    PantryItem,
    ProductSKU,
    SavedPlanSummary,
)
from app.tools.pantry_ledger import (
    estimate_shelf_life_days,
    get_pantry_base_unit,
    summarize_consumption,
    to_pantry_quantity,
)
from app.tools.pricing_tools import match_price_entry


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
        summaries: list[SavedPlanSummary] = []
        for row in rows:
            data = dict(row)
            if data.get("cuisine_style") == "kerala":
                data["cuisine_style"] = "south_indian"
            summaries.append(SavedPlanSummary(**data))
        return summaries

    async def get_plan(self, plan_id: str) -> MealPlanResponse | None:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT plan_json FROM meal_plans WHERE plan_id = ?",
                (plan_id,),
            ) as cursor:
                row = await cursor.fetchone()
        if not row:
            return None
        payload = json.loads(row[0])
        if isinstance(payload.get("request"), dict) and payload["request"].get("cuisine_style") == "kerala":
            payload["request"]["cuisine_style"] = "south_indian"
        return MealPlanResponse.model_validate(payload)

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

        # Credit purchased packs directly into the Order-to-Pantry Ledger
        pantry_repo = PantryRepository(self.db_path)
        await pantry_repo.credit_order_items(cart.items, order.order_id)
        return order

    async def list_orders(self, limit: int = 10) -> list[OrderResponse]:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT order_json FROM orders ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ) as cursor:
                rows = await cursor.fetchall()
        return [OrderResponse.model_validate_json(row[0]) for row in rows]


class PantryRepository:
    """Async SQLite repository for the Order-to-Pantry Ledger & Consumption Agent."""

    def __init__(self, db_path: str | None = None):
        self.db_path = db_path or get_db_path()

    async def _lookup_image(
        self, db: aiosqlite.Connection, canonical_name: str
    ) -> str:
        async with db.execute(
            "SELECT image_url FROM products WHERE canonical_ingredient = ? LIMIT 1",
            (canonical_name,),
        ) as cursor:
            row = await cursor.fetchone()
        return row[0] if row else "/images/products/pantry.jpg"

    async def list_pantry(self) -> list[PantryItem]:
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(
                """
                SELECT * FROM pantry_inventory
                WHERE remaining_qty > 0
                ORDER BY estimated_expiry_at ASC, display_name ASC
                """
            ) as cursor:
                rows = await cursor.fetchall()
        return [PantryItem(**dict(row)) for row in rows]

    async def credit_order_items(
        self, cart_items: list[CartItemView], order_id: str
    ) -> list[PantryItem]:
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()
        async with aiosqlite.connect(self.db_path) as db:
            for cart_item in cart_items:
                sku = cart_item.sku
                canonical = sku.canonical_ingredient
                base_unit = get_pantry_base_unit(canonical, sku.pack_unit)
                added_qty = to_pantry_quantity(
                    sku.pack_size * cart_item.quantity, sku.pack_unit, base_unit
                )
                shelf_days = estimate_shelf_life_days(sku.category, canonical)
                expiry_iso = (now + timedelta(days=shelf_days)).isoformat()

                async with db.execute(
                    "SELECT remaining_qty, unit FROM pantry_inventory WHERE canonical_ingredient = ?",
                    (canonical,),
                ) as cursor:
                    existing = await cursor.fetchone()

                if existing:
                    prev_qty, prev_unit = float(existing[0]), str(existing[1])
                    if prev_unit != base_unit:
                        prev_qty = to_pantry_quantity(prev_qty, prev_unit, base_unit)
                    new_qty = round(prev_qty + added_qty, 2)
                else:
                    new_qty = round(added_qty, 2)

                await db.execute(
                    """
                    INSERT OR REPLACE INTO pantry_inventory (
                        canonical_ingredient, display_name, category,
                        remaining_qty, unit, source, last_order_id,
                        updated_at, estimated_expiry_at, confidence, image_url
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        canonical,
                        canonical.title(),
                        sku.category,
                        new_qty,
                        base_unit,
                        "order",
                        order_id,
                        now_iso,
                        expiry_iso,
                        "high",
                        sku.image_url,
                    ),
                )
            await db.commit()
        return await self.list_pantry()

    async def upsert_pantry_item(
        self,
        name: str,
        quantity: float,
        unit: str,
        category: IngredientCategory = "pantry",
    ) -> list[PantryItem]:
        entry = match_price_entry(name)
        canonical = entry.canonical_name if entry is not None else name.strip().lower()
        resolved_cat = entry.category if entry is not None else category
        base_unit = get_pantry_base_unit(canonical, unit)
        converted_qty = to_pantry_quantity(quantity, unit, base_unit)

        now = datetime.now(timezone.utc)
        expiry_iso = (
            now + timedelta(days=estimate_shelf_life_days(resolved_cat, canonical))
        ).isoformat()

        async with aiosqlite.connect(self.db_path) as db:
            if converted_qty <= 0:
                await db.execute(
                    "DELETE FROM pantry_inventory WHERE canonical_ingredient = ?",
                    (canonical,),
                )
            else:
                img = await self._lookup_image(db, canonical)
                await db.execute(
                    """
                    INSERT OR REPLACE INTO pantry_inventory (
                        canonical_ingredient, display_name, category,
                        remaining_qty, unit, source, last_order_id,
                        updated_at, estimated_expiry_at, confidence, image_url
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        canonical,
                        canonical.title(),
                        resolved_cat,
                        round(converted_qty, 2),
                        base_unit,
                        "manual",
                        None,
                        now.isoformat(),
                        expiry_iso,
                        "high",
                        img,
                    ),
                )
            await db.commit()
        return await self.list_pantry()

    async def delete_pantry_item(self, canonical_ingredient: str) -> list[PantryItem]:
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                "DELETE FROM pantry_inventory WHERE canonical_ingredient = ?",
                (canonical_ingredient.strip().lower(),),
            )
            await db.commit()
        return await self.list_pantry()

    async def get_cooked_meal_ids(self, plan_id: str) -> list[str]:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT meal_id FROM cooked_meals WHERE plan_id = ?",
                (plan_id,),
            ) as cursor:
                rows = await cursor.fetchall()
        return [row[0] for row in rows]

    async def consume_meal(
        self, plan_id: str, meal: MealItem
    ) -> tuple[bool, list[PantryDeduction], list[PantryItem], list[str], str]:
        """Mark a meal cooked and deduct its scaled ingredients from pantry_inventory."""
        now_iso = datetime.now(timezone.utc).isoformat()
        deductions: list[PantryDeduction] = []

        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT 1 FROM cooked_meals WHERE plan_id = ? AND meal_id = ?",
                (plan_id, meal.meal_id),
            ) as cursor:
                exists = await cursor.fetchone()

            if exists:
                pantry = await self.list_pantry()
                cooked_ids = await self.get_cooked_meal_ids(plan_id)
                return (
                    True,
                    [],
                    pantry,
                    cooked_ids,
                    f"{meal.dish_name} was already marked cooked.",
                )

            for ing in meal.ingredients:
                entry = match_price_entry(ing.name)
                canonical = (
                    entry.canonical_name if entry is not None else ing.name.strip().lower()
                )
                async with db.execute(
                    "SELECT display_name, remaining_qty, unit FROM pantry_inventory WHERE canonical_ingredient = ?",
                    (canonical,),
                ) as cursor:
                    row = await cursor.fetchone()

                if not row:
                    continue

                disp_name, current_qty, pantry_unit = row[0], float(row[1]), str(row[2])
                used_qty = to_pantry_quantity(ing.quantity, ing.unit, pantry_unit)
                actual_deducted = round(min(current_qty, max(0.0, used_qty)), 2)
                remaining = round(max(0.0, current_qty - actual_deducted), 2)

                if remaining <= 0.5 and pantry_unit in {"g", "ml"}:
                    remaining = 0.0
                elif remaining <= 0.05:
                    remaining = 0.0

                if remaining <= 0.0:
                    await db.execute(
                        "DELETE FROM pantry_inventory WHERE canonical_ingredient = ?",
                        (canonical,),
                    )
                else:
                    await db.execute(
                        """
                        UPDATE pantry_inventory
                        SET remaining_qty = ?, updated_at = ?, confidence = 'medium'
                        WHERE canonical_ingredient = ?
                        """,
                        (remaining, now_iso, canonical),
                    )

                if actual_deducted > 0:
                    deductions.append(
                        PantryDeduction(
                            canonical_ingredient=canonical,
                            display_name=disp_name,
                            deducted_qty=actual_deducted,
                            unit=pantry_unit,
                            remaining_qty=remaining,
                        )
                    )

            await db.execute(
                "INSERT INTO cooked_meals (plan_id, meal_id, cooked_at) VALUES (?, ?, ?)",
                (plan_id, meal.meal_id, now_iso),
            )
            await db.commit()

        pantry = await self.list_pantry()
        cooked_ids = await self.get_cooked_meal_ids(plan_id)
        summary = summarize_consumption(meal.dish_name, deductions, pantry)
        return False, deductions, pantry, cooked_ids, summary
