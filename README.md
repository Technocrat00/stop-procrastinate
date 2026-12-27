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

4. Start the API in the first terminal:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn main:app --reload
   ```

   The API runs at `http://127.0.0.1:8000/`. If port 8000 is already in use, choose another port and set the matching frontend API URL below. The API root returns service information; the interactive app is served by Next.js below.

## Next.js Frontend

In a second terminal, install and start the App Router frontend:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`. By default, the frontend calls `http://127.0.0.1:8000`; change `NEXT_PUBLIC_API_URL` in `frontend/.env.local` if the backend uses another address. The file is ignored by Git.

The frontend offers a voice recorder, task and mood input, language selection, plan history saved in local storage, Bulbul playback, and a five-minute focus sprint. Mic capture uses the browser's `MediaRecorder` API and sends audio to `/transcribe`.

## Deploy to Render and Vercel

- **Render (backend):** Create a Web Service from this repository with the repository root as the root directory. Use `pip install -r requirements.txt` as the build command and `uvicorn main:app --host 0.0.0.0 --port $PORT` as the start command. Add `SARVAM_API_KEY` as a secret environment variable in the Render service settings; do not commit a `.env` file.
- **Vercel (frontend):** Import this repository and set the project root directory to `frontend`. Add `NEXT_PUBLIC_API_URL` in the Vercel project environment variables, set to the deployed Render service URL (for example, `https://your-service.onrender.com`, without a trailing slash), then deploy. The API allows cross-origin requests for local and deployed frontend use.

## API

Check the service:

```http
GET /health
```

Create a plan (Prism mood detection is the default; send a mood to choose it yourself):

```http
POST /unblock
Content-Type: application/json

{
  "task": "I need to start my project report but keep putting it off",
  "mood": "auto",
  "language_code": "en-IN"
}
```

`mood` may be `auto`, `tired`, `overwhelmed`, `confused`, or `distracted`; it defaults to `auto`. `language_code` selects the language for every generated plan field and defaults to `en-IN`. Supported codes are `en-IN`, `hi-IN`, `kn-IN`, `ta-IN`, `te-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`, and `od-IN`. In auto mode, Prism detects mood and priority before 105B writes the plan. The response includes the plan and `prism_analysis` with confidence probabilities. If Prism is unavailable, the API uses a clearly marked fallback and still generates the plan.

```json
{
  "two_minute_step": "Open a blank document and write the report title.",
  "done_for_you": "Outline: 1. Goal 2. Progress 3. Challenges 4. Next steps",
  "nudge": "Just start with the title; you can take the next step after that.",
  "prism_analysis": {
    "detected_mood": "overwhelmed",
    "mood_probability": 0.84,
    "priority": "do_now",
    "priority_probability": 0.79,
    "used_fallback": false
  }
}
```

Missing API keys return `503`; Sarvam errors or invalid model output return `502`. Plans use Sarvam's `sarvam-105b-conversations` model. Their plan fields are `two_minute_step`, `done_for_you`, and `nudge`; auto mood mode also returns `prism_analysis`.

Analyze a task directly with Prism:

```http
POST /analyze
Content-Type: application/json

{ "task": "I keep avoiding my assignment and it is due tomorrow" }
```

The response includes the detected mood, priority, each chosen option's probability, full probability maps, and `used_fallback`.

Translate text with Mayura (`mayura:v1`):

```http
POST /translate
Content-Type: application/json

{
  "text": "ನಾನು ಈ ಇಮೇಲ್ ಬರೆಯುವುದನ್ನು ಮುಂದೂಡುತ್ತಿದ್ದೇನೆ",
  "source_language_code": "auto",
  "target_language_code": "en-IN"
}
```

Mayura accepts up to 1,000 characters per request. The frontend's **Translate Draft** control can translate the current draft into English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, or Odia.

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
  "language_code": "en-IN",
  "speaker": "ishita_enhi_companion"
}
```

The backend uses `bulbul:v4-flash`; the response body is WAV audio (`audio/wav`). `language_code` defaults to `en-IN` and `speaker` defaults to the female `ishita_enhi_companion`. The frontend offers Calm (Eve), Energetic, and Warm (Male) voices using `ishita_enhi_companion`, `sanchita_en_companion`, and `shubh_enhi_companion` respectively.

## Sarvam Products Used

- **Sarvam 105B** for concise task plans.
- **Saaras v4** for speech-to-text, including code-mixed speech.
- **Bulbul v4 Flash** for text-to-speech.
- **Sarvam Prism** for mood and task-priority decisions.
- **Mayura / Sarvam Translate** for translating drafts between English and Indian languages.

Mayura supports these 10 Indian languages: Bengali (`bn-IN`), Gujarati (`gu-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Odia (`od-IN`), Punjabi (`pa-IN`), Tamil (`ta-IN`), and Telugu (`te-IN`), plus English (`en-IN`). Saaras transcription accepts English, Hindi, Kannada, and code-mixed speech.

## Architecture

- `main.py` defines the FastAPI request/response models and routes.
- `services/sarvam_llm.py` loads the environment key, calls Sarvam's V2 chat completions API with a strict plan schema, and validates the returned JSON shape.
- `services/sarvam_voice.py` keeps Saaras transcription and Bulbul speech generation separate from the API routes.
- `services/sarvam_prism.py` classifies task mood and urgency through the Decisions API, with a safe fallback.
- `services/sarvam_translate.py` translates short text with Mayura.
- `frontend/` contains the Next.js App Router, Tailwind CSS, and Framer Motion frontend.
