import json
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

PLAN_KEYS = {"two_minute_step", "done_for_you", "nudge"}


class MissingSarvamAPIKey(Exception):
    """Raised when SARVAM_API_KEY is not configured."""


class SarvamCallError(Exception):
    """Raised when Sarvam fails or returns an unusable plan."""


def get_sarvam_client() -> SarvamAI:
    api_key = os.getenv("SARVAM_API_KEY", "").strip().strip("\"'")
    if not api_key or api_key.lower() == "your_key_here":
        raise MissingSarvamAPIKey
    return SarvamAI(api_subscription_key=api_key)


def generate_unblock_plan(task: str, mood: str) -> dict[str, str]:
    system_prompt = """You are Unblock Me, a concise, practical anti-procrastination buddy.
Match the user's language, including English, Hindi, Hinglish, Kannada, or Kanglish.
Adapt your tone to their mood: be gentle if they are tired or burnt out, and direct if they are distracted.
If the supplied mood is "auto", infer the likely mood from the task description and adapt your tone accordingly.
Return only one valid JSON object with exactly these string keys:
"two_minute_step": one tiny action doable in under 2 minutes
"done_for_you": a short ready-to-use draft, outline, or checklist
"nudge": one short motivating line matching their mood
Do not add markdown, explanations, or any other keys."""

    try:
        client = get_sarvam_client()
        response = client.chat.completions_v2(
            model="sarvam-105b-conversations",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Task: {task}\nMood or excuse: {mood}"},
            ],
            max_tokens=512,
            response_format={
                "type": "json_schema",
                "json_schema": {
                    "name": "unblock_plan",
                    "strict": True,
                    "schema": {
                        "type": "object",
                        "properties": {
                            "two_minute_step": {"type": "string"},
                            "done_for_you": {"type": "string"},
                            "nudge": {"type": "string"},
                        },
                        "required": ["two_minute_step", "done_for_you", "nudge"],
                        "additionalProperties": False,
                    },
                },
            },
        )
        content = response.choices[0].message.content
        if not content:
            raise ValueError("Sarvam returned an empty response")
        plan: Any = json.loads(content)
        if (
            not isinstance(plan, dict)
            or set(plan) != PLAN_KEYS
            or not all(isinstance(plan[key], str) and plan[key].strip() for key in PLAN_KEYS)
        ):
            raise ValueError("Sarvam returned an invalid plan shape")
        return plan
    except MissingSarvamAPIKey:
        raise
    except Exception as exc:
        raise SarvamCallError from exc
