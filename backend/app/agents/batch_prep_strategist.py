import json
from pydantic import BaseModel

from app.agents.llm import LLMFactory, invoke_structured
from app.agents.prompts import BATCH_PREP_SYSTEM
from app.agents.state import PlannerState
from app.models.schemas import BatchPrepTask


class BatchPrepOutput(BaseModel):
    tasks: list[BatchPrepTask]


def make_batch_prep_node(llm_factory: LLMFactory):
    """Create the LangGraph node that builds the make-ahead batch prep and storage guide."""

    async def batch_prep_strategist_node(state: PlannerState) -> dict:
        req = state["request"]
        menu_summary = [
            {
                "day": d.day_number,
                "dishes": [f"{m.slot}: {m.dish_name}" for m in d.meals],
            }
            for d in state["days"]
        ]
        user_prompt = (
            f"Design a batch-prep & storage guide for this {req.days}-day {req.cuisine_style} meal plan "
            f"for {req.people} people.\n"
            f"Finalized menu:\n{json.dumps(menu_summary, indent=2)}"
        )
        out: BatchPrepOutput = await invoke_structured(
            llm_factory(), BatchPrepOutput, BATCH_PREP_SYSTEM, user_prompt
        )
        return {"batch_prep_guide": out.tasks}

    return batch_prep_strategist_node
