from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from services.sarvam_llm import (
    MissingSarvamAPIKey,
    SarvamCallError,
    generate_unblock_plan,
)
from services.sarvam_voice import text_to_speech, transcribe_audio

app = FastAPI(title="Unblock Me", description="A small anti-procrastination buddy.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(Path(__file__).parent / "static" / "index.html")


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


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1)
    language_code: str = "en-IN"

    @field_validator("text", "language_code")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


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


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language_code: str = Form(default="unknown"),
) -> dict[str, str]:
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    try:
        return transcribe_audio(file_bytes, file.filename or "audio.wav", language_code)
    except MissingSarvamAPIKey:
        raise HTTPException(
            status_code=500,
            detail="SARVAM_API_KEY is missing. Set it in the project .env file.",
        ) from None
    except SarvamCallError:
        raise HTTPException(
            status_code=500,
            detail="Sarvam could not transcribe this audio. Please try again.",
        ) from None


@app.post("/speak")
def speak(request: SpeakRequest) -> Response:
    try:
        audio_bytes = text_to_speech(request.text, request.language_code)
        return Response(
            content=audio_bytes,
            media_type="audio/wav",
            headers={"Content-Disposition": "inline; filename=unblock-me.wav"},
        )
    except MissingSarvamAPIKey:
        raise HTTPException(
            status_code=500,
            detail="SARVAM_API_KEY is missing. Set it in the project .env file.",
        ) from None
    except SarvamCallError:
        raise HTTPException(
            status_code=500,
            detail="Sarvam could not generate speech. Please try again.",
        ) from None
