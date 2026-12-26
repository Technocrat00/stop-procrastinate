# Unblock Me

An anti-procrastination buddy for the Sarvam Year-End Hackathon, Resolution 05: Stop Procrastinating. Send a task and a mood or excuse; Sarvam 105B returns a tiny, actionable plan.

## Setup

1. Create and activate a virtual environment:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

2. Install dependencies:

   ```powershell
   pip install -r requirements.txt
   ```

3. Put your Sarvam key in the project-root `.env` file:

   ```env
   SARVAM_API_KEY="your_key_here"
   ```

   Replace the placeholder with your key. `.env` is ignored by Git.

4. Start the API:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn main:app --reload
   ```

   Open the app at `http://127.0.0.1:8000/`. If port 8000 is already in use, choose another port, for example `--port 8002`, and open that address instead.

The home page is the dark Unblock Me interface. Hold the mic button to capture a voice note, type the task as a fallback, choose a mood, and select **Unblock Me** to see a plan. The plan card includes a copyable draft, Bulbul playback, and a five-minute focus timer. Microphone capture uses the browser's speech recognition support and sends recognized text to `/unblock`.

## API

Check the service:

```http
GET /health
```

Create a plan:

```http
POST /unblock
Content-Type: application/json

{
  "task": "I need to start my project report but keep putting it off",
  "mood": "overwhelmed"
}
```

`mood` is optional and defaults to `overwhelmed`. The response has exactly these keys:

```json
{
  "two_minute_step": "Open a blank document and write the report title.",
  "done_for_you": "Outline: 1. Goal 2. Progress 3. Challenges 4. Next steps",
  "nudge": "Just start with the title; you can take the next step after that."
}
```

Missing API keys return `503`; Sarvam errors or invalid model output return `502`. Plans use Sarvam's `sarvam-105b-conversations` model and contain exactly `two_minute_step`, `done_for_you`, and `nudge`.

Transcribe a short audio file (Saaras v4; `language_code` is optional and defaults to automatic detection):

```powershell
curl.exe -X POST http://127.0.0.1:8000/transcribe `
  -F "file=@voice-note.wav" `
  -F "language_code=kn-IN"
```

Saaras v4 supports English, Hindi, Kannada, and code-mixed speech. The endpoint returns `transcript` and the detected or supplied `language_code`.

Generate WAV speech with Bulbul:

```http
POST /speak
Content-Type: application/json

{
  "text": "Let us start with one small step.",
  "language_code": "en-IN"
}
```

The response body is WAV audio (`audio/wav`). `language_code` defaults to `en-IN`.

## Sarvam Products Used

- **Sarvam 105B** for concise task plans.
- **Saaras v4** for speech-to-text, including code-mixed speech.
- **Bulbul v4 Flash** for text-to-speech.

## Architecture

- `main.py` defines the FastAPI request/response models and routes.
- `services/sarvam_llm.py` loads the environment key, calls Sarvam's V2 chat completions API with a strict plan schema, and validates the returned JSON shape.
- `services/sarvam_voice.py` keeps Saaras transcription and Bulbul speech generation separate from the API routes.
- `static/index.html` contains the frontend.
