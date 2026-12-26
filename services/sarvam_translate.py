from services.sarvam_llm import MissingSarvamAPIKey, SarvamCallError, get_sarvam_client

SUPPORTED_LANGUAGES = {
    "en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN", "ml-IN",
    "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN",
}


def translate_text(
    text: str,
    source_language_code: str = "auto",
    target_language_code: str = "en-IN",
) -> dict[str, str]:
    if not text.strip():
        raise ValueError("Text must not be empty.")
    if len(text) > 1000:
        raise ValueError("Mayura supports up to 1,000 characters per request.")
    if source_language_code != "auto" and source_language_code not in SUPPORTED_LANGUAGES:
        raise ValueError("Unsupported source language code.")
    if target_language_code not in SUPPORTED_LANGUAGES:
        raise ValueError("Unsupported target language code.")

    try:
        response = get_sarvam_client().text.translate(
            input=text,
            source_language_code=source_language_code,
            target_language_code=target_language_code,
            model="mayura:v1",
            mode="formal",
        )
        translated_text = response.translated_text
        if not isinstance(translated_text, str) or not translated_text.strip():
            raise ValueError("Sarvam returned empty translated text.")
        return {
            "translated_text": translated_text,
            "source_language_code": response.source_language_code or source_language_code,
            "target_language_code": target_language_code,
        }
    except MissingSarvamAPIKey:
        raise
    except Exception as exc:
        raise SarvamCallError from exc
