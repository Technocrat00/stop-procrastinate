from html import unescape
from io import BytesIO
import re
import time
from typing import Any

from services.sarvam_llm import MissingSarvamAPIKey, SarvamCallError, get_sarvam_client

TERMINAL_STATUSES = {"completed", "partially_completed", "failed", "rejected"}
DOCUMENT_TIMEOUT_SECONDS = 120
DOCUMENT_POLL_SECONDS = 2
MAX_EXTRACTED_CHARS = 4000


class SarvamDocumentError(Exception):
    """Document AI rejected the file or failed to return readable text."""


class SarvamDocumentTimeout(Exception):
    """Document AI did not finish before the request deadline."""


def _field(value: Any, name: str, default: Any = None) -> Any:
    if isinstance(value, dict):
        return value.get(name, default)
    return getattr(value, name, default)


def _clean_block_text(value: str) -> str:
    # Tables in Parse JSON blocks are HTML. Keep their words while discarding
    # presentation tags and normalizing whitespace for the planning prompt.
    value = unescape(re.sub(r"</?(?:table|thead|tbody|tr|th|td)[^>]*>", " ", value, flags=re.IGNORECASE))
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"[\t\r\n ]+", " ", value).strip()


def _text_from_results(results: Any) -> str:
    chunks: list[str] = []
    documents = _field(results, "documents", []) or []
    for document in documents:
        pages = _field(document, "pages", []) or []
        for page in pages:
            blocks = _field(page, "blocks", []) or []
            ordered_blocks = sorted(
                blocks,
                key=lambda block: _field(block, "reading_order", 0) or 0,
            )
            for block in ordered_blocks:
                text = _field(block, "text", "")
                if isinstance(text, str) and text.strip():
                    cleaned = _clean_block_text(text)
                    if cleaned:
                        chunks.append(cleaned)

    return "\n".join(chunks).strip()[:MAX_EXTRACTED_CHARS]


def parse_document(file_bytes: bytes, filename: str, language_code: str = "en-IN") -> str:
    if not file_bytes:
        raise ValueError("Document file is empty.")

    extension = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    media_types = {
        "pdf": "application/pdf",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
    }
    media_type = media_types.get(extension)
    if not media_type:
        raise ValueError("Upload a PDF, PNG, or JPG file.")

    try:
        client = get_sarvam_client()
        file_stream = BytesIO(file_bytes)
        job = client.doc_ai.parse(
            file=[(filename, file_stream, media_type)],
            language=language_code,
            output_format="md",
        )

        deadline = time.monotonic() + DOCUMENT_TIMEOUT_SECONDS
        status = _field(job, "status", "pending")
        while status not in TERMINAL_STATUSES:
            if time.monotonic() >= deadline:
                raise SarvamDocumentTimeout
            time.sleep(DOCUMENT_POLL_SECONDS)
            status_response = client.doc_ai.get_status(job_id=job.job_id)
            status = _field(status_response, "status", "")

        if status not in {"completed", "partially_completed"}:
            raise SarvamDocumentError("Sarvam Document AI could not parse this file.")

        results = client.doc_ai.get_results(job_id=job.job_id)
        extracted_text = _text_from_results(results)
        if not extracted_text:
            raise SarvamDocumentError("Sarvam Vision did not find readable text in this file.")
        return extracted_text
    except (MissingSarvamAPIKey, SarvamDocumentError, SarvamDocumentTimeout):
        raise
    except Exception as exc:
        raise SarvamCallError from exc
