import aiosqlite
from app.db.database import get_db_path
from app.models.schemas import MealPlanResponse, SavedPlanSummary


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
