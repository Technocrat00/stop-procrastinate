import base64

from services.sarvam_llm import (
    MissingSarvamAPIKey,
    SarvamCallError,
    get_sarvam_client,
)

BULBUL_MODEL = "bulbul:v4-flash"
DEFAULT_BULBUL_SPEAKER = "ishita_enhi_companion"
SUPPORTED_BULBUL_SPEAKERS = {
    "ishita_enhi_companion",
    "sanchita_en_companion",
    "shubh_enhi_companion",
}


def transcribe_audio(
    file_bytes: bytes,
    filename: str,
    language_code: str = "unknown",
) -> dict[str, str]:
    if not file_bytes:
        raise ValueError("Audio file is empty.")

    try:
        response = get_sarvam_client().speech_to_text.transcribe(
            file=(filename or "audio.wav", file_bytes),
            model="saaras:v4",
            mode="codemix",
            language_code=language_code,
        )
        return {
            "transcript": response.transcript,
            "language_code": response.language_code or language_code,
        }
    except MissingSarvamAPIKey:
        raise
    except Exception as exc:
        raise SarvamCallError from exc


def text_to_speech(
    text: str,
    language_code: str = "en-IN",
    speaker: str = DEFAULT_BULBUL_SPEAKER,
) -> bytes:
    if not text.strip():
        raise ValueError("Text must not be empty.")
    if speaker not in SUPPORTED_BULBUL_SPEAKERS:
        raise ValueError("Unsupported Bulbul speaker.")

    try:
        response = get_sarvam_client().text_to_speech.convert(
            text=text,
            language_code=language_code,
            model=BULBUL_MODEL,
            speaker=speaker,
            output_audio_codec="wav",
        )
        if not response.audios or not response.audios[0]:
            raise ValueError("Sarvam returned empty audio.")
        return base64.b64decode(response.audios[0], validate=True)
    except MissingSarvamAPIKey:
        raise
    except Exception as exc:
        raise SarvamCallError from exc
