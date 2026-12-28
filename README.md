# Unblock Me

**Live app:** https://stop-procrastinate.vercel.app/

**Demo video:** [Watch the demo](https://drive.google.com/file/d/1qjhDmXEUzLkA2BQEVk3e5OVnuROxNvST/view?usp=sharing)

**Hackathon track:** Resolution 05 — Stop Procrastinating

Unblock Me is a voice-first anti-procrastination buddy powered by six Sarvam AI products. Tell Eve what you are putting off—or give her a scary PDF or screenshot—and she makes one small first step, a starter draft, and a short nudge.

## Run locally

You need Python, Node.js, and a Sarvam API key.

### 1. Add your Sarvam API key

Create `.env` in the project root:

```env
SARVAM_API_KEY=your_key_here
```

Replace the example with your key. Keep `.env` private; Git ignores it.

### 2. Start the backend

In PowerShell, from the project folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

The API runs at `http://127.0.0.1:8000`. Check `http://127.0.0.1:8000/health`, then leave this terminal open.

### 3. Start the frontend

Open a second PowerShell window in the project folder:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`. The frontend connects to `http://127.0.0.1:8000` by default. To use another backend address, change `NEXT_PUBLIC_API_URL` in `frontend/.env.local`, then restart the frontend. Keep `.env.local` private; Git ignores it.

For macOS or Linux, activate the virtual environment with `source .venv/bin/activate`, copy the frontend example with `cp .env.local.example .env.local`, and run `python3 -m uvicorn main:app --reload`.

## Use Eve

1. Pick a language and voice on the welcome screen.
2. Speak or type what you are avoiding. Choose a mood, or leave **Auto (Prism)** selected.
3. Press **Unblock Me** for a 2-minute first step, a ready-to-use draft, and a nudge. With **Auto-speak my plan** enabled, Eve reads the step and nudge aloud.
4. In the task box, press **Shred a document** or drop a PDF or screenshot onto Eve's card. Eve reads it and makes a starter plan. PDF, PNG, JPG, and JPEG files up to 20 MB are accepted.
5. Copy or translate the draft, then start the 5-minute focus sprint. The sprint includes spoken cues, pause and mute controls, an optional 2-minute break, and an extra 5-minute round.

Plans are saved in browser history. Longer tasks can include a multi-day roadmap with checkable steps. Daily browser reminders work while the app tab is open; use the `.ics` calendar export for reminders managed by your calendar app.

## Backend API

The backend runs at `http://127.0.0.1:8000` during local development.

| Route | Purpose |
| --- | --- |
| `GET /health` | Check that the backend is running. |
| `POST /unblock` | Generate a first step, draft, nudge, and optional roadmap. |
| `POST /analyze` | Detect mood and task priority with Prism. |
| `POST /translate` | Translate text between supported languages. |
| `POST /transcribe` | Transcribe an uploaded recording. |
| `POST /speak` | Generate spoken audio with an optional voice `speaker`. |
| `POST /shred-doc` | Read a PDF or image and generate a plan from it. |

Example `POST /unblock` body:

```json
{
  "task": "I need to start my project report but keep putting it off",
  "mood": "auto",
  "language_code": "en-IN"
}
```

Document and audio uploads use multipart form fields named `file` and `language_code`. `/speak` accepts JSON with `text`, `language_code`, and an optional `speaker`.

## Languages and Sarvam products

The language picker offers English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, and Punjabi. Plan generation and translation also support Odia. Saaras supports English, Hindi, Kannada, and code-mixed speech.

The app uses six Sarvam products:

- **Sarvam 105B** — action plans, starter drafts, nudges, and roadmap steps.
- **Saaras** — speech-to-text.
- **Bulbul** — Eve's greetings, plan audio, and sprint cues. Voice choices are Calm (Eve), Energetic, and Warm (Male).
- **Sarvam Prism** — mood and priority analysis.
- **Mayura / Sarvam Translate** — draft and text translation.
- **Sarvam Document AI / Sarvam Vision** — document reading for The Dread Shredder.

The interface also includes Eve's animated avatar, mood-reactive drifting aurora, plan history, draft translation, document shredding, and focus tools.

## Deploy

- **Render backend:** Use the repository root as the service root. Build command: `pip install -r requirements.txt`. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`. Add `SARVAM_API_KEY` in Render's environment settings.
- **Vercel frontend:** Use `frontend` as the project root. Set `NEXT_PUBLIC_API_URL` to the deployed Render backend URL, without a trailing slash.

Never commit `.env`, `frontend/.env.local`, or API keys.
