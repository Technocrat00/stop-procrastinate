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
   uvicorn main:app --reload
   ```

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

Missing API keys return `503`; Sarvam errors or invalid model output return `502`.

## Architecture

- `main.py` defines the FastAPI request/response models and routes.
- `services/sarvam_llm.py` loads the environment key, calls Sarvam's V2 chat completions API, and validates the returned JSON shape.
- Future Saaras speech-to-text, Sarvam Prism scoring, and Bulbul text-to-speech integrations can live in separate service modules without changing the route contract.
