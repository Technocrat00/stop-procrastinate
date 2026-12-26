from typing import Any

from services.sarvam_llm import MissingSarvamAPIKey, SarvamCallError, get_sarvam_client

MOODS = ("tired", "overwhelmed", "confused", "distracted")
PRIORITIES = ("do_now", "break_down", "defer")


def _fallback_analysis() -> dict[str, Any]:
    """Return a safe default without presenting it as a confident decision."""
    return {
        "detected_mood": "overwhelmed",
        "mood_probability": 0.0,
        "mood_probabilities": {},
        "priority": "break_down",
        "priority_probability": 0.0,
        "priority_probabilities": {},
        "used_fallback": True,
    }


def analyze_task_state(task: str) -> dict[str, Any]:
    try:
        response = get_sarvam_client().decisions.create(
            model="sarvam-prism",
            state=task,
            questions={
                "mood": {
                    "type": "choice",
                    "instructions": "Which emotional state best describes the person's mood or excuse while avoiding this task?",
                    "criteria": {
                        "tired": "Low energy, exhausted, burnt out, or needing rest.",
                        "overwhelmed": "The task feels too large, stressful, or hard to begin.",
                        "confused": "Unsure what the task means or what to do next.",
                        "distracted": "Attention is elsewhere, procrastinating, or having trouble focusing.",
                    },
                },
                "priority": {
                    "type": "choice",
                    "instructions": "What is the most useful urgency/action priority for this task?",
                    "criteria": {
                        "do_now": "Time-sensitive or urgent; start working on it now.",
                        "break_down": "Important or substantial; split it into a small first step.",
                        "defer": "Low urgency and reasonable to schedule for later.",
                    },
                },
            },
        )

        mood_answer = response.answers["mood"]
        priority_answer = response.answers["priority"]
        mood = mood_answer.choice
        priority = priority_answer.choice
        if mood not in MOODS or priority not in PRIORITIES:
            raise ValueError("Prism returned an unsupported choice")

        mood_probabilities = {key: float(value) for key, value in mood_answer.probabilities.items()}
        priority_probabilities = {key: float(value) for key, value in priority_answer.probabilities.items()}
        return {
            "detected_mood": mood,
            "mood_probability": mood_probabilities.get(mood, float(mood_answer.confidence)),
            "mood_probabilities": mood_probabilities,
            "priority": priority,
            "priority_probability": priority_probabilities.get(priority, float(priority_answer.confidence)),
            "priority_probabilities": priority_probabilities,
            "used_fallback": False,
        }
    except MissingSarvamAPIKey:
        return _fallback_analysis()
    except Exception:
        return _fallback_analysis()
