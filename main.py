from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from services.sarvam_llm import (
    MissingSarvamAPIKey,
    SarvamCallError,
    generate_unblock_plan,
)

app = FastAPI(title="Unblock Me", description="A small anti-procrastination buddy.")


class UnblockRequest(BaseModel):
    task: str = Field(min_length=1)
    mood: str = "overwhelmed"

    @field_validator("task", "mood")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class UnblockPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    two_minute_step: str
    done_for_you: str
    nudge: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/unblock", response_model=UnblockPlan)
def unblock(request: UnblockRequest) -> UnblockPlan:
    try:
        return UnblockPlan(**generate_unblock_plan(request.task, request.mood))
    except MissingSarvamAPIKey:
        raise HTTPException(
            status_code=503,
            detail="SARVAM_API_KEY is missing. Set it in the project .env file.",
        ) from None
    except SarvamCallError:
        raise HTTPException(
            status_code=502,
            detail="Sarvam could not generate a valid plan. Please try again.",
        ) from None
