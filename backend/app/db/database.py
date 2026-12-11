import aiosqlite
from app.config import settings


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
        await db.commit()
