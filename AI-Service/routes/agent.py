import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from routes.cache import verify_service_key
from services.agent_prompts import AGENT_SPECS
from services.agent_step_service import (
    MAX_MESSAGE_CHARS,
    AgentOutputError,
    AgentUnavailableError,
    run_step,
)


logger = logging.getLogger(__name__)

MAX_MESSAGES = 30
MAX_TOOLS = 12
MAX_TOOL_SCHEMA_CHARS = 2000

router = APIRouter(
    prefix="/internal/agent",
    tags=["Agents"],
)


class AgentMessage(BaseModel):
    role: Literal["user", "assistant", "tool"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


class AgentTool(BaseModel):
    type: Literal["function"]
    function: dict[str, Any]

    @field_validator("function")
    @classmethod
    def bound_function(cls, value: dict[str, Any]) -> dict[str, Any]:
        name = value.get("name")
        if not isinstance(name, str) or not name or len(name) > 64:
            raise ValueError("function.name must be a string of 1 to 64 characters")
        if len(str(value)) > MAX_TOOL_SCHEMA_CHARS:
            raise ValueError("tool schema is too large")
        return value


class AgentStepRequest(BaseModel):
    agent: Literal["escalation_triage"]
    messages: list[AgentMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    tools: list[AgentTool] = Field(default_factory=list, max_length=MAX_TOOLS)


@router.post("/step", dependencies=[Depends(verify_service_key)])
def post_agent_step(body: AgentStepRequest):
    if body.agent not in AGENT_SPECS:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown agent")

    try:
        return run_step(
            agent=body.agent,
            messages=[message.model_dump() for message in body.messages],
            tools=[tool.model_dump() for tool in body.tools],
        )
    except AgentUnavailableError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except AgentOutputError as error:
        logger.warning("agent step rejected model output: %s", error)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Agent step failed") from error
    except Exception as error:
        logger.exception("agent step failed")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Agent step failed") from error
