import aiosqlite
from app.config import settings
from app.data.catalog_seed import build_seed_catalog


def get_db_path() -> str:
    url = settings.database_url
    if url.startswith("sqlite+aiosqlite:///"):
        return url.replace("sqlite+aiosqlite:///", "", 1)
    if url.startswith("sqlite:///"):
        return url.replace("sqlite:///", "", 1)
    return url


async def init_db(db_path: str | None = None) -> None:
    path = db_path or get_db_path()
    async with aiosqlite.connect(path) as db:
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS meal_plans (
                plan_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                cuisine_style TEXT NOT NULL,
                diet_type TEXT NOT NULL,
                days INTEGER NOT NULL,
                people INTEGER NOT NULL,
                meals_per_day INTEGER NOT NULL,
                budget_inr REAL NOT NULL,
                total_estimated_cost_inr REAL NOT NULL,
                budget_status TEXT NOT NULL,
                plan_json TEXT NOT NULL
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS products (
                sku_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                canonical_ingredient TEXT NOT NULL,
                category TEXT NOT NULL,
                pack_size REAL NOT NULL,
                pack_unit TEXT NOT NULL,
                pack_label TEXT NOT NULL,
                mrp_inr REAL NOT NULL,
                price_inr REAL NOT NULL,
                discount_pct INTEGER NOT NULL,
                brand TEXT NOT NULL,
                in_stock INTEGER NOT NULL,
                delivery_mins INTEGER NOT NULL,
                image_emoji TEXT NOT NULL,
                image_url TEXT NOT NULL DEFAULT '/images/products/pantry.jpg'
            )
            """
        )
        # Ensure existing databases gain image_url column cleanly
        async with db.execute("PRAGMA table_info(products)") as cursor:
            cols = {row[1] for row in await cursor.fetchall()}
        if "image_url" not in cols:
            await db.execute(
                "ALTER TABLE products ADD COLUMN image_url TEXT NOT NULL DEFAULT '/images/products/pantry.jpg'"
            )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS cart_items (
                sku_id TEXT PRIMARY KEY,
                quantity INTEGER NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (sku_id) REFERENCES products (sku_id)
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                order_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                total_inr REAL NOT NULL,
                total_savings_inr REAL NOT NULL,
                eta_mins INTEGER NOT NULL,
                status TEXT NOT NULL,
                order_json TEXT NOT NULL
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS pantry_inventory (
                canonical_ingredient TEXT PRIMARY KEY,
                display_name TEXT NOT NULL,
                category TEXT NOT NULL,
                remaining_qty REAL NOT NULL,
                unit TEXT NOT NULL,
                source TEXT NOT NULL,
                last_order_id TEXT,
                updated_at TEXT NOT NULL,
                estimated_expiry_at TEXT NOT NULL,
                confidence TEXT NOT NULL,
                image_url TEXT NOT NULL DEFAULT '/images/products/pantry.jpg'
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS cooked_meals (
                plan_id TEXT NOT NULL,
                meal_id TEXT NOT NULL,
                cooked_at TEXT NOT NULL,
                PRIMARY KEY (plan_id, meal_id)
            )
            """
        )

        # Upsert SKU catalog metadata (names, images, prices) preserving cart foreign keys
        for sku in build_seed_catalog():
            await db.execute(
                """
                INSERT INTO products (
                    sku_id, name, canonical_ingredient, category,
                    pack_size, pack_unit, pack_label, mrp_inr, price_inr,
                    discount_pct, brand, in_stock, delivery_mins, image_emoji, image_url
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(sku_id) DO UPDATE SET
                    name = excluded.name,
                    canonical_ingredient = excluded.canonical_ingredient,
                    category = excluded.category,
                    pack_size = excluded.pack_size,
                    pack_unit = excluded.pack_unit,
                    pack_label = excluded.pack_label,
                    mrp_inr = excluded.mrp_inr,
                    price_inr = excluded.price_inr,
                    discount_pct = excluded.discount_pct,
                    brand = excluded.brand,
                    in_stock = excluded.in_stock,
                    delivery_mins = excluded.delivery_mins,
                    image_emoji = excluded.image_emoji,
                    image_url = excluded.image_url
                """,
                (
                    sku.sku_id,
                    sku.name,
                    sku.canonical_ingredient,
                    sku.category,
                    sku.pack_size,
                    sku.pack_unit,
                    sku.pack_label,
                    sku.mrp_inr,
                    sku.price_inr,
                    sku.discount_pct,
                    sku.brand,
                    1 if sku.in_stock else 0,
                    sku.delivery_mins,
                    sku.image_emoji,
                    sku.image_url,
                ),
            )
        await db.commit()
