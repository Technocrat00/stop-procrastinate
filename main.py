from concurrent.futures import ThreadPoolExecutor
from typing import Any, Literal, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from starlette.concurrency import run_in_threadpool

from services.sarvam_llm import (
    MissingSarvamAPIKey,
    SarvamCallError,
    generate_sprint_reply,
    generate_unblock_plan,
    regenerate_step,
)
from services.sarvam_voice import DEFAULT_BULBUL_SPEAKER, text_to_speech, transcribe_audio
from services.sarvam_prism import analyze_task_state
from services.sarvam_translate import SUPPORTED_LANGUAGES, translate_text
from services.sarvam_document import SarvamDocumentError, SarvamDocumentTimeout, parse_document

app = FastAPI(title="Unblock Me", description="A small anti-procrastination buddy.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def sarvam_http_error(action: str, error: SarvamCallError) -> HTTPException:
    provider_status = getattr(error.__cause__, "status_code", None)
    if provider_status == 402:
        return HTTPException(status_code=503, detail="Sarvam reports that no API credits are available. Check the account balance and try again.")
    if provider_status == 429:
        return HTTPException(status_code=503, detail="Sarvam is rate limiting requests. Wait a moment and try again.")
    if provider_status in (401, 403):
        return HTTPException(status_code=503, detail="Sarvam rejected the API credentials or product access. Check the backend key and account permissions.")
    if provider_status is not None:
        return HTTPException(status_code=502, detail=f"Sarvam {action} failed (HTTP {provider_status}). Please try again.")
    return HTTPException(status_code=502, detail=f"Sarvam {action} failed. Please try again.")


@app.get("/", include_in_schema=False)
def home() -> dict[str, str]:
    return {
        "service": "Unblock Me API",
        "status": "running",
        "frontend": "http://localhost:3000/",
        "docs": "/docs",
    }


class UnblockRequest(BaseModel):
    task: str = Field(min_length=1)
    mood: Literal["auto", "tired", "overwhelmed", "confused", "distracted"] = "auto"
    language_code: Literal["en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN"] = "en-IN"

    @field_validator("task", "mood")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class MultiDayPlan(BaseModel):
    day: int = Field(ge=1, le=7)
    label: str
    focus_title: str
    two_minute_step: str
    tip: str


class SprintCues(BaseModel):
    start: str
    midpoint: str
    complete: str


class OptionalFollowOn(BaseModel):
    label: str
    time_estimate: str
    items: list[str] = Field(default_factory=list)


class UnblockPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    two_minute_step: str
    done_for_you: str
    nudge: str
    prism_analysis: Optional[dict] = None
    multi_day_plan: list[MultiDayPlan] = Field(default_factory=list)
    sprint_cues: SprintCues = Field(default_factory=lambda: SprintCues(
        start="Take a breath, then give one small step five minutes.",
        midpoint="You are halfway there; keep going gently, one moment at a time.",
        complete="You did it. Take a short break and drink some water.",
    ))
    optional_follow_on: OptionalFollowOn = Field(default_factory=lambda: OptionalFollowOn(
        label="Add one more small piece", time_estimate="~3 min", items=["Add one useful detail", "Check the order", "Save a rough version"]
    ))


class RegenerateStepRequest(BaseModel):
    task: str = Field(min_length=1)
    current_step: str = Field(min_length=1)
    language_code: str = "en-IN"
    mood: str = "auto"
    mode: Literal["alternate", "smaller"] = "alternate"


class SprintReplyRequest(BaseModel):
    message: str = ""
    task: str = Field(min_length=1)
    current_step: str = Field(min_length=1)
    elapsed_seconds: int = Field(ge=0, le=3600)
    state: Literal["moving", "stuck", "distracted", "voice"]
    language_code: str = "en-IN"


class ShredDocResponse(UnblockPlan):
    file_name: str
    extracted_preview: str
    analysis: dict[str, Any]


class AnalyzeRequest(BaseModel):
    task: str = Field(min_length=1)

    @field_validator("task")
    @classmethod
    def task_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    source_language_code: str = "auto"
    target_language_code: str = "en-IN"

    @field_validator("text", "source_language_code", "target_language_code")
    @classmethod
    def values_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1)
    language_code: str = "en-IN"
    speaker: Literal["ishita_enhi_companion", "sanchita_en_companion", "shubh_enhi_companion"] = DEFAULT_BULBUL_SPEAKER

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
        if request.mood == "auto":
            # These independent Sarvam calls run together; wait for both rather
            # than making the user pay the sum of their network round trips.
            with ThreadPoolExecutor(max_workers=2) as executor:
                prism_future = executor.submit(analyze_task_state, request.task)
                plan_future = executor.submit(generate_unblock_plan, request.task, "auto", request.language_code)
                prism_analysis = prism_future.result()
                plan = plan_future.result()
        else:
            prism_analysis = None
            plan = generate_unblock_plan(request.task, request.mood, request.language_code)
        return UnblockPlan(**plan, prism_analysis=prism_analysis)
    except MissingSarvamAPIKey:
        raise HTTPException(
            status_code=503,
            detail="SARVAM_API_KEY is missing. Set it in the project .env file.",
        ) from None
    except SarvamCallError as exc:
        raise sarvam_http_error("plan generation", exc) from None


@app.post("/regenerate-step")
def regenerate(request: RegenerateStepRequest) -> dict[str, str]:
    try:
        return regenerate_step(request.task, request.current_step, request.language_code, request.mood, request.mode)
    except MissingSarvamAPIKey:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is missing. Set it in the project .env file.") from None
    except SarvamCallError as exc:
        raise sarvam_http_error("step regeneration", exc) from None


@app.post("/sprint-reply")
def sprint_reply(request: SprintReplyRequest) -> dict[str, Any]:
    try:
        return generate_sprint_reply(request.message, request.task, request.current_step, request.elapsed_seconds, request.state, request.language_code)
    except MissingSarvamAPIKey:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is missing. Set it in the project .env file.") from None
    except SarvamCallError as exc:
        raise sarvam_http_error("sprint coaching", exc) from None


@app.post("/shred-doc", response_model=ShredDocResponse)
async def shred_doc(
    file: UploadFile = File(...),
    language_code: str = Form(default="en-IN"),
) -> ShredDocResponse:
    if language_code not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported language code.")

    file_name = (file.filename or "document").replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not file_name or "." not in file_name:
        raise HTTPException(status_code=400, detail="Upload a PDF, PNG, or JPG file.")
    if file_name.rsplit(".", 1)[-1].lower() not in {"pdf", "png", "jpg", "jpeg"}:
        raise HTTPException(status_code=400, detail="Upload a PDF, PNG, or JPG file.")

    max_upload_bytes = 20 * 1024 * 1024
    file_bytes = await file.read(max_upload_bytes + 1)
    await file.close()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")
    if len(file_bytes) > max_upload_bytes:
        raise HTTPException(status_code=413, detail="This file is over 20 MB. Please upload a smaller document.")

    try:
        extracted_text = await run_in_threadpool(parse_document, file_bytes, file_name, language_code)
        analysis = await run_in_threadpool(analyze_task_state, extracted_text)
        document_task = f"Document name: {file_name}\n\nExtracted document text:\n{extracted_text}"
        plan = await run_in_threadpool(
            generate_unblock_plan,
            document_task,
            analysis["detected_mood"],
            language_code,
            document_mode=True,
        )
        return ShredDocResponse(
            **plan,
            prism_analysis=analysis,
            analysis=analysis,
            extracted_preview=extracted_text[:160],
            file_name=file_name,
        )
    except MissingSarvamAPIKey:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is missing. Set it in the project .env file.") from None
    except SarvamDocumentTimeout:
        raise HTTPException(status_code=504, detail="Sarvam Vision is taking too long to read this document. Please try again.") from None
    except SarvamDocumentError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except SarvamCallError as exc:
        raise sarvam_http_error("document processing", exc) from None


@app.post("/analyze")
def analyze(request: AnalyzeRequest) -> dict:
    return analyze_task_state(request.task)


@app.post("/translate")
def translate(request: TranslateRequest) -> dict[str, str]:
    if request.source_language_code != "auto" and request.source_language_code not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported source language code.")
    if request.target_language_code not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported target language code.")
    try:
        return translate_text(
            request.text,
            request.source_language_code,
            request.target_language_code,
        )
    except MissingSarvamAPIKey:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is missing. Set it in the project .env file.") from None
    except SarvamCallError as exc:
        raise sarvam_http_error("translation", exc) from None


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
    except SarvamCallError as exc:
        status_code = getattr(exc.__cause__, "status_code", None)
        if status_code in (400, 422):
            detail = "Sarvam rejected the audio. Record less than 30 seconds, use a supported format, and select the spoken language."
        elif status_code in (401, 403):
            detail = "Sarvam rejected the API credentials or speech-to-text access (HTTP 401/403). Check the key and account access."
        elif status_code == 429:
            detail = "Sarvam speech-to-text is rate limited. Wait a moment and try again."
        elif status_code is not None:
            detail = f"Sarvam speech-to-text returned HTTP {status_code}. Please try again shortly."
        else:
            detail = "Could not reach Sarvam speech-to-text. Check the connection and try a short recording again."
        raise HTTPException(
            status_code=502,
            detail=detail,
        ) from None


@app.post("/speak")
def speak(request: SpeakRequest) -> Response:
    try:
        audio_bytes = text_to_speech(request.text, request.language_code, request.speaker)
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
    except SarvamCallError as exc:
        raise sarvam_http_error("speech generation", exc) from None
