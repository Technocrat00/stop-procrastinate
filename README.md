# Unblock Me

Unblock Me is a small anti-procrastination buddy. Tell Eve what you are putting off, and she turns it into one small first step, a starter draft, and a short nudge.

## Run it on your computer

You need Python, Node.js, and a Sarvam API key.

### 1. Add your Sarvam API key

Create a file named `.env` in the project root and add:

```env
SARVAM_API_KEY=your_key_here
```

Replace `your_key_here` with your key. Keep this file private; Git ignores it.

### 2. Start the backend

Open PowerShell in the project folder and run:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

The API is now at `http://127.0.0.1:8000`. Keep this terminal open. You can check it at `http://127.0.0.1:8000/health`.

### 3. Start the frontend

Open a second PowerShell window in the project folder and run:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`. The frontend normally connects to the backend at `http://127.0.0.1:8000`. If you run the backend on another address, update `NEXT_PUBLIC_API_URL` in `frontend/.env.local`, then restart the frontend. Keep `.env.local` private; Git ignores it.

## Using Eve

- Choose a language and voice on the welcome screen.
- Tell Eve what you are avoiding by speaking or typing. Pick a mood, or leave **Auto (Prism)** selected.
- Select **Unblock Me** to get a 2-minute first step, a ready-to-use draft, and a nudge.
- Use **Play Audio** to hear the first step and nudge. **Copy Draft** copies the draft.
- To use **The Dread Shredder**, drop a PDF or screenshot onto Eve's card, or choose a file in the upload area. Eve reads the document, makes a starter plan, and speaks the first step and nudge. PDF, PNG, JPG, and JPEG files up to 20 MB are accepted.
- Start the 5-minute focus sprint when you are ready. Your plan history is saved in this browser.

## API routes

The backend runs at `http://127.0.0.1:8000` during local development.

| Route | What it does |
| --- | --- |
| `GET /health` | Checks that the backend is running. |
| `POST /unblock` | Makes a plan from a task, mood, and optional response language. Mood defaults to automatic Prism analysis. |
| `POST /analyze` | Detects a task's mood and priority with Prism. |
| `POST /translate` | Translates text between supported languages. |
| `POST /transcribe` | Transcribes an uploaded voice recording with Saaras. |
| `POST /speak` | Returns spoken audio with Bulbul. |
| `POST /shred-doc` | Reads an uploaded PDF or screenshot and returns a plan. |

Example plan request:

```json
{
  "task": "I need to start my project report but keep putting it off",
  "mood": "auto",
  "language_code": "en-IN"
}
```

The plan response contains `two_minute_step`, `done_for_you`, and `nudge`. It can also include `prism_analysis` with the detected mood and priority.

For document uploads, use multipart form fields named `file` and `language_code`. For speech, send JSON with `text`, `language_code`, and optionally `speaker`.

## Languages and Sarvam products

Plan generation, translation, and speech support English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and Odia. Speech-to-text supports English, Hindi, Kannada, and code-mixed speech.

This project uses six Sarvam products:

- **Sarvam 105B** — creates the small action plan and starter draft.
- **Saaras** — turns recorded speech into text.
- **Bulbul** — reads Eve's responses aloud. The UI offers Calm (Eve), Energetic, and Warm (Male) voices.
- **Sarvam Prism** — estimates mood and task priority.
- **Mayura / Sarvam Translate** — translates drafts and other text.
- **Sarvam Document AI / Sarvam Vision** — reads uploaded PDFs and screenshots for The Dread Shredder.

## Deploy

- **Backend on Render:** Set the project root as the service root. Build with `pip install -r requirements.txt`; start with `uvicorn main:app --host 0.0.0.0 --port $PORT`. Add `SARVAM_API_KEY` in Render's environment settings.
- **Frontend on Vercel:** Set `frontend` as the project root and set `NEXT_PUBLIC_API_URL` to your deployed Render URL (no trailing slash).

Do not commit `.env`, `frontend/.env.local`, or API keys.
