# Unblock Me

**Live app:** [stop-procrastinate.vercel.app](https://stop-procrastinate.vercel.app/)   

**[Watch Demo](https://drive.google.com/file/d/1yObQ05aSMvaVP7hGQKY72ocJVifSRayv/view?usp=sharing)**

Unblock Me is a voice-first anti-procrastination buddy built with **6 Sarvam AI products** for the Sarvam Year-End Hackathon (*Resolution 05: Stop Procrastinating*). Tell **Eve** what you are putting off, speak to her, or upload a document you have been avoiding. Eve turns it into one small first step, a starter draft, and a nudge.

> **Note for reviewers:** If the Render backend is on the free plan, it can sleep after 15 minutes without traffic. Waking from idle can take about a minute; the frontend pings `/health` on launch and shows a status while it waits.

## How it connects

```text
Inputs
├── Voice ────────► Saaras (/transcribe)
├── PDF / Image ──► Document AI · Vision (/shred-doc)
└── Typed Task
         │
         ▼
Task / Document Text
├── Sarvam Prism (/analyze) ────► Mood & Priority
└── Sarvam 105B (/unblock, /regenerate-step, /sprint-reply)
         │
         ├──► 2-Min Step · Starter Draft · Nudge · Multi-Day Roadmap
         ├──► Mayura / Translate (/translate)
         └──► Bulbul (/speak) ──► Greetings, Spoken Plan & Sprint Cues
```

## Run it on your computer

You need Python, Node.js, and a Sarvam API key.

### 1. Set the backend API key

Create a `.env` file in the project root:

```env
SARVAM_API_KEY=your_key_here
```

Add your real key locally. Do not commit `.env`; it is ignored by Git.

### 2. Start the backend

From the project root, run these commands in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

The API runs at `http://127.0.0.1:8000`. You can check it at `http://127.0.0.1:8000/health`. Keep this terminal open.

### 3. Start the frontend

Open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`. The frontend uses `http://127.0.0.1:8000` by default. It checks `/health` on launch to warm the backend. If a hosted backend has been idle, its first response can take longer; Eve shows a brief status while it wakes. To use a different backend, set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` and restart the frontend. Do not commit `.env.local`.

On macOS or Linux, use `python3 -m venv .venv`, `source .venv/bin/activate`, `cp .env.local.example .env.local`, and `python3 -m uvicorn main:app --reload`.

## Use Unblock Me

1. Choose Eve's voice and language.
2. Tell Eve what you are avoiding by speaking or typing. Pick a mood, or leave **Auto (Prism)** on.
3. Select **Unblock Me**. Eve returns a two-minute first step, a draft, and a quick nudge. With **Auto-speak my plan** enabled, Eve reads the step and nudge aloud.
4. To shred a document, drop a PDF or image onto Eve or use the attachment control. PDF, PNG, JPG, and JPEG files up to 20 MB are supported.
5. Edit or regenerate the first step, check it off to reveal a follow-on task, copy or translate the draft, or use the roadmap for a longer task.
6. Start a five-minute sprint for a full-screen focus timer, a halfway check-in, the push-to-talk **Tell Eve** buddy, and optional Rain or Lo-Fi ambience. You can pause, mute audio, adjust ambience volume, or finish early.

Use **How it works?** in the header or welcome screen for a quick six-step overview. Plan history is stored in your browser. Multi-day plans can use browser reminders and calendar `.ics` export.

## API routes

The backend runs at `http://127.0.0.1:8000` locally.

| Method and route | What it does |
| --- | --- |
| `GET /health` | Reports whether the API is running. |
| `POST /unblock` | Creates a first step, draft, nudge, and optional roadmap. |
| `POST /analyze` | Detects mood and urgency with Sarvam Prism. |
| `POST /translate` | Translates text between supported languages. |
| `POST /transcribe` | Converts an uploaded recording to text. |
| `POST /speak` | Creates spoken audio with the selected voice. |
| `POST /shred-doc` | Reads an uploaded PDF or image and makes a plan. |
| `POST /regenerate-step` | Rewrites or simplifies a first step. |
| `POST /sprint-reply` | Provides a short coaching response during a sprint. |

Example `POST /unblock` request:

```json
{
  "task": "I need to start my project report but keep putting it off",
  "mood": "auto",
  "language_code": "en-IN"
}
```

Audio and document uploads use multipart form fields named `file` and `language_code`. `/speak` accepts `text`, `language_code`, and an optional `speaker` in a JSON request.

## Languages and Sarvam products

The main language picker offers English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, and Punjabi. Draft translation also offers Odia. Speech-to-text supports English, Hindi, Kannada, and code-mixed speech.

The app uses these **six Sarvam AI products**:

- **Sarvam 105B** for plans, drafts, nudges, roadmaps, and sprint coaching.
- **Saaras** for speech-to-text.
- **Bulbul** for Eve's greetings, spoken plans, and sprint cues. Voice presets are Calm (Eve), Energetic, and Warm (Male).
- **Sarvam Prism** for mood and priority analysis.
- **Mayura / Sarvam Translate** for draft translation.
- **Document AI / Sarvam Vision** for reading files in The Dread Shredder.

The frontend also includes Eve's animated avatar, a mood-reactive aurora, plan history, focus tools, reminders, and calendar export.

## Deployment

- **Render backend:** Set the repository root as the service root. Build command: `pip install -r requirements.txt`. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`. Add `SARVAM_API_KEY` in the Render environment settings.
- **Vercel frontend:** Set `frontend` as the project root. Set `NEXT_PUBLIC_API_URL` to the deployed Render backend URL, without a trailing slash.

Never commit `.env`, `frontend/.env.local`, or API keys.
