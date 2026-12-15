from collections.abc import Callable
import json
import re
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from pydantic import BaseModel

from app.config import settings

LLMFactory = Callable[[], Any]


def default_llm_factory() -> ChatGroq:
    """Create the default ChatGroq client from environment settings."""
    if not settings.groq_api_key:
        raise ValueError(
            "GROQ_API_KEY is not configured. Set it in backend/.env before generating a live plan."
        )
    return ChatGroq(
        model=settings.groq_model,
        api_key=settings.groq_api_key,
        temperature=0.3,
        max_tokens=8192,
    )


def extract_json_block(text: str) -> str:
    """Extract a JSON object from raw LLM output, stripping optional markdown fences."""
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fenced:
        return fenced.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return text[start : end + 1]
    return text.strip()


async def invoke_structured(
    llm: Any,
    schema: type[BaseModel],
    system_prompt: str,
    user_prompt: str,
    max_attempts: int = 2,
) -> BaseModel:
    """Invoke an LLM with structured output, using Groq json_mode and retry on parse failure."""
    schema_json = json.dumps(schema.model_json_schema())
    json_instruction = (
        f"\n\nRespond ONLY with a valid JSON object matching this JSON schema "
        f"(no markdown, no extra text):\n{schema_json}"
    )

    last_error: Exception | None = None
    for attempt in range(max_attempts):
        retry_hint = (
            f"\n\nPrevious attempt failed validation with error: {last_error}. "
            f"Fix the JSON formatting/fields and return ONLY valid JSON."
            if last_error is not None
            else ""
        )
        try:
            if isinstance(llm, ChatGroq):
                structured = llm.with_structured_output(schema, method="json_mode")
                result = await structured.ainvoke(
                    [
                        SystemMessage(content=system_prompt + json_instruction),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )
            else:
                structured = llm.with_structured_output(schema)
                result = await structured.ainvoke(
                    [
                        SystemMessage(content=system_prompt),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )

            if isinstance(result, schema):
                return result
            return schema.model_validate(result)
        except Exception as exc:
            last_error = exc
            try:
                bound = (
                    llm.bind(response_format={"type": "json_object"})
                    if hasattr(llm, "bind")
                    else llm
                )
                raw_msg = await bound.ainvoke(
                    [
                        SystemMessage(content=system_prompt + json_instruction),
                        HumanMessage(content=user_prompt + retry_hint),
                    ]
                )
                content = raw_msg.content if hasattr(raw_msg, "content") else str(raw_msg)
                payload = json.loads(extract_json_block(content))
                return schema.model_validate(payload)
            except Exception as inner_exc:
                last_error = inner_exc
                if attempt + 1 >= max_attempts:
                    raise inner_exc from exc

    raise RuntimeError(f"Failed structured invocation: {last_error}")
