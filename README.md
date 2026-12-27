# AI Team Room

A room where **Claude, ChatGPT, Gemini, and DeepSeek work together as one
team**. You give one task. They discuss it, build it, review it, and hand you
one finished result — every teammate sees what the others said and did.

The room can connect the four teammates in two automatic ways:

- **API mode (most reliable):** use your own API keys for Anthropic, OpenAI,
  Google Gemini, and DeepSeek. No browser, no copy/paste, no page selectors.
- **Connected accounts (free, no API keys):** log in once in each site inside
  the room's saved browser; the room drives the four sites for you.

There is also a **Demo** mode that works immediately, and a **Manual relay**
fallback that always works when a site blocks automation.

| Teammate | Role | Job |
| --- | --- | --- |
| **Claude** | Manager & Full-Stack Developer | Plans the work, assigns it, designs frontend/backend/database/APIs, makes the final decision |
| **Gemini** | Researcher & Photo Generator | Facts, alternatives, and ideas the team might miss |
| **ChatGPT** | Builder & Full-Stack Developer | Builds the complete solution: frontend, backend, database, APIs, with runnable code |
| **DeepSeek** | Reviewer | Finds mistakes and weak points, suggests exact fixes |

One round is: **plan → research → build → review → manager decision → final answer**.
If Claude says **REVISE**, ChatGPT fixes the work and DeepSeek reviews it again
(up to the revision rounds you choose in the page), so weak work does not reach
you unchecked. Finished work is saved as a Markdown file in `data/results/`,
ready to share or paste into a GitHub issue.

## بالعربي — بسرعة

- **وضع API (الأفضل والموثوق):** حط مفاتيح Anthropic وOpenAI وGoogle وDeepSeek
  إما بمتغيرات البيئة أو من لوحة **🔑 API mode keys** بالإعدادات، وبعدها شغّل
  الفريق من الصفحة أو من الـ API الخارجي. بدون متصفح وبدون نسخ ولصق.
- **وضع الحسابات (مجاني، بدون مفاتيح):** سجّل دخولك مرة وحدة لكل موقع من
  الإعدادات، والفريق يفتح التبويبات ويرسل ويقرأ الردود لحاله.
- **Demo:** تجربة فورية بدون أي شيء.
- **Manual relay:** إذا موقع منع الأتمتة، انسخ الرسالة والصق الجواب يدوياً.

```bash
npm install
AGENT_MODE=api npm start        # API mode
# أو AGENT_MODE=browser npm start  # تسجيل الدخول بالمتصفح
# أو npm start                    # Demo
```

## They know what each one did

The room has a **shared team memory**:

- Every finished session is saved locally in `data/room-memory.json`
  (git-ignored, because it can contain your private tasks and answers).
- Every message sent to a teammate includes **what each teammate did in
  earlier sessions** and **who did what in this session so far**, plus the
  full discussion. Teammates are told to build on each other's work, refer
  to each other by name, and not repeat finished work.
- The page shows an **activity board**: each teammate, how many things they
  did, and the last thing they did.
- Messages appear **live**, one teammate at a time, while the team talks.

## API mode — direct official APIs

API mode calls each provider's official HTTP API directly. It is the most
reliable way to connect the four teammates because it does not depend on a
website's page design, browser logins, or CAPTCHA checks.

### 1. Get one key per provider

| Teammate | Provider | Environment variable | Default model |
| --- | --- | --- | --- |
| Claude | Anthropic | `ANTHROPIC_API_KEY` | `claude-sonnet-4-5` |
| Gemini | Google Gemini | `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | `gemini-2.5-flash` |
| ChatGPT | OpenAI | `OPENAI_API_KEY` | `gpt-4.1` |
| DeepSeek | DeepSeek | `DEEPSEEK_API_KEY` | `deepseek-chat` |

Model names can be changed with `ANTHROPIC_MODEL`, `GEMINI_MODEL`,
`OPENAI_MODEL` (or `CHATGPT_MODEL`), and `DEEPSEEK_MODEL`. Base URLs can be
changed with `ANTHROPIC_BASE_URL`, `GEMINI_BASE_URL`, `OPENAI_BASE_URL`
(`OPENAI_API_BASE` also works), and `DEEPSEEK_BASE_URL`
(`DEEPSEEK_API_BASE` also works) — useful for proxies or compatible
endpoints. Optional output limits use `ANTHROPIC_MAX_TOKENS`,
`GEMINI_MAX_TOKENS`, `OPENAI_MAX_TOKENS`, and `DEEPSEEK_MAX_TOKENS`.

### 2. Start the room

```bash
npm install
AGENT_MODE=api npm start
# open http://127.0.0.1:4173
```

On Windows PowerShell:

```powershell
$env:AGENT_MODE = "api"
$env:ANTHROPIC_API_KEY = "sk-ant-..."
$env:OPENAI_API_KEY = "sk-..."
$env:GEMINI_API_KEY = "..."
$env:DEEPSEEK_API_KEY = "sk-..."
npm start
```

The page opens with **API mode** selected. Write the task and press start.
The room checks that all four keys exist, then runs the whole team
automatically and shows every message live.

### 3. Or save keys once from the Settings page

Open **⚙️ الإعدادات → 🔑 API mode keys (optional)** in the page. Paste each
key and (optionally) change its model, then press **حفظ مفاتيح API**. Keys are
saved locally in `data/settings.json` with owner-only permissions (`0600` on
Linux/macOS). They are **never returned to the browser** after saving — the
status API only reports whether a key exists and which model is used.

- An environment variable takes priority over a saved key for the same
  teammate.
- Leave a key field empty to keep the saved key unchanged.
- To clear a saved key, delete `data/settings.json`, or send
  `POST /api/settings/api` with `{"clear":["claude"]}` (teammate ids:
  `claude`, `gemini`, `chatgpt`, `deepseek`).
- Never commit `data/settings.json`; `data/` is already git-ignored.

### Retries and timeouts

- `API_TIMEOUT_MS` — timeout per provider request (default `180000`).
- `API_MAX_RETRIES` — retries for temporary failures such as 429/5xx/network
  errors (default `1`, maximum `3`).
- `API_RETRY_DELAY_MS` — base delay between retries (default `1000`).

Authentication errors and empty answers are reported clearly and are not
retried forever. A missing key produces an explicit message naming the
missing teammate and environment variable instead of failing silently.

> Model names and provider APIs change over time. If a provider retires a
> default model, set the newer name with the matching `*_MODEL` variable or
> from the Settings panel.

## Connected accounts mode — free, no API keys

You do **not** open the four apps/sites one by one for every task.

1. Start with `AGENT_MODE=browser npm start` (or the Windows .exe).
2. Open **Settings / الإعدادات** and click **Log in** for Claude, ChatGPT,
   Gemini, and DeepSeek — once each. A browser window (Edge/Chrome already on
   your computer, or Chromium on Linux/macOS) opens that site and you sign in
   yourself. This app never sees or stores passwords; login cookies stay in
   `data/browser-profile/` on your computer.
3. Click **Check** — green means connected.
4. Choose **Connected accounts (automatic)**, write the task, and start. The
   room opens each teammate's tab in that saved browser, sends the message,
   reads the reply, and passes it to the next teammate — with shared memory
   and the chosen skill — until Claude's final answer.

Login lasts until a site expires the session or asks for a new check
(CAPTCHA, 2FA, free-plan limit). Then Settings shows that teammate needs
login again, and one click reopens the login page. There is no official free
API for this, so a site design change can break a selector in
`src/agents/adapters.js`; update the selectors there if that happens. Manual
relay remains the always-works fallback.

Browser mode needs a real desktop browser and your own logins, so run it on
your own computer, not on a public server.

## Demo and Manual relay

**Demo** is simulated and works immediately with no login or keys:

```bash
npm start
# open http://127.0.0.1:4173
```

```bash
npm run demo -- "Build a small to-do app for a shop"
```

**Manual relay** is available in the page in every mode. The room shows the
exact message for the next teammate; copy it into their website (where you
are logged in), then paste their reply back. The room keeps the discussion
and the shared memory, so the team still knows what each one did.

## External task API (connect the room to other apps)

The room exposes a small HTTP API so another program can give the team a task
and stream the work without using the page. Start the server in any mode
(`demo`, `api`, or `connected`), then call it.

### Authentication

Set `ROOM_API_KEY` to protect the task API:

```bash
ROOM_API_KEY=change-me AGENT_MODE=api npm start
```

Send it as `Authorization: Bearer <key>` or `x-api-key: <key>`. If
`ROOM_API_KEY` is not set, the task API is open — fine on the default
loopback address, not fine on a public host.

### Create a task

`POST /api/v1/tasks` returns `202` immediately and runs the team in the
background.

```bash
curl -sS -X POST http://127.0.0.1:4173/api/v1/tasks \
  -H 'content-type: application/json' \
  -H "Authorization: Bearer $ROOM_API_KEY" \
  -d '{
    "task": "Design a landing page for a coffee shop",
    "mode": "api",
    "skillId": "website-making",
    "maxExtraRounds": 1
  }'
```

Body fields:

| Field | Required | Meaning |
| --- | --- | --- |
| `task` | yes | What the team should do (up to 50,000 characters) |
| `mode` | no | `demo`, `api`, or `connected`; defaults to the server's default mode |
| `skillId` | no | A skill id from `/api/skills`, or `none` |
| `maxExtraRounds` | no | Revision rounds, `0`–`3` (default `1`) |

Response:

```json
{
  "id": "7063407c-9627-414d-acc9-fc105dbc0c40",
  "status": "queued",
  "task": "Design a landing page for a coffee shop",
  "options": { "maxExtraRounds": 1, "skillId": "website-making", "mode": "api" },
  "createdAt": "2026-12-27T22:22:43.000Z",
  "startedAt": null,
  "finishedAt": null,
  "savedFile": null,
  "error": null,
  "missing": null,
  "eventsCount": 0,
  "statusUrl": "/api/v1/tasks/7063407c-9627-414d-acc9-fc105dbc0c40",
  "eventsUrl": "/api/v1/tasks/7063407c-9627-414d-acc9-fc105dbc0c40/events"
}
```

### Watch it live

`GET /api/v1/tasks/:id/events` returns **NDJSON** (`application/x-ndjson`),
one JSON object per line. Existing events are replayed first, then new events
stream as they happen, ending with `done` or `error`.

```bash
curl -N http://127.0.0.1:4173/api/v1/tasks/<id>/events \
  -H "Authorization: Bearer $ROOM_API_KEY"
```

Event types include `checking`, `ack`, `working`, `message`, `done`, and
`error`. A `message` event contains the teammate name, role, kind, and text.
A `done` event contains `result` (`task`, `transcript`, `final`, `decision`,
`extraRounds`), `savedFile`, `activity`, and `sessions`.

### Check status or list tasks

```bash
curl -sS http://127.0.0.1:4173/api/v1/tasks/<id> -H "Authorization: Bearer $ROOM_API_KEY"
curl -sS http://127.0.0.1:4173/api/v1/tasks -H "Authorization: Bearer $ROOM_API_KEY"
```

`GET /api/v1/tasks/:id` returns the task status, events, and — once completed
— the final result. The 100 most recent jobs are kept in memory; completed
results are also saved on disk in `data/results/` and in `data/room-memory.json`.
Runs are serialized so two tasks cannot fight over the same browser or
discussion state.

### Example client

A ready-to-run client is in `examples/api-client.mjs`:

```bash
ROOM_URL=http://127.0.0.1:4173 TEAM_MODE=demo \
  npm run api:client -- "Build a tiny landing page for a coffee shop"
```

Set `ROOM_API_KEY` in the environment if the server uses it. The client
creates the task, prints every teammate message as it streams, and exits
non-zero if the task fails.

### Other endpoints

- `GET /api/health` — server mode, default mode, API readiness, job counts.
- `GET /api/team` — the team and roles.
- `GET /api/skills` — available skills.
- `GET /api/api-status` or `GET /api/settings/api` — masked API key/model
  status (never returns keys).
- `POST /api/settings/api` — save or clear local API keys/models.
- `POST /api/run` and `POST /api/run/stream` — used by the page.
- `POST /api/manual/start` and `POST /api/manual/reply` — manual relay.

## Security and privacy

- The server listens on **`127.0.0.1` by default**. Set `HOST=0.0.0.0` only
  when you deliberately want to expose it (for example inside Docker).
- `ROOM_API_KEY` protects the `/api/v1/tasks` endpoints. The local UI,
  settings, and run endpoints are meant for a trusted local machine; if you
  expose the server to a network, put it behind HTTPS and a reverse proxy
  that protects the whole app. Do not expose the Settings/API-key endpoints
  to untrusted users.
- API keys are read from environment variables or `data/settings.json`. They
  are never returned by any API response. `data/` is git-ignored.
- The browser profile `data/browser-profile/` contains login cookies. Treat
  it like a password and never share or commit it.
- Don't bake keys into a Docker image or commit `.env` files.

## Skills for all purposes

The room ships with skill files in [`skills/`](skills/README.md) — expert
playbooks the whole team follows for a task. Pick one in the page (website
making is the specialty and the default) and its workflow and checklist are
included in every teammate's message, together with the shared memory:

**Website Making** (detailed), Coding, Debugging, UI/UX Design, Research,
Writing & Content, Business & Marketing, Data Analysis, Security,
Testing & QA, Deployment & DevOps, and Project Management.

Add your own by creating `skills/<your-skill>/SKILL.md` — it appears in the
selector automatically. Skills are embedded in the .exe and copied into the
Docker image.

## Run it locally

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start                 # Demo mode (default)
AGENT_MODE=api npm start     # API mode, keys from env or Settings
AGENT_MODE=browser npm start # Connected accounts (real browser logins)
```

Open `http://127.0.0.1:4173`. The page's default mode follows the server mode;
you can still switch modes in the page's options.

For connected accounts, install a browser if needed:

```bash
npx playwright install chromium
```

(On Windows, Edge or Chrome already installed is used. On Linux/macOS the
server also looks for system Chromium/Chrome/Edge before trying Playwright's
bundled browser.)

## Windows .exe and Android .apk

Download builds from the GitHub Actions artifacts, or build them yourself:

```bash
npm install
npm run build:exe   # dist/AI-Team-Room.exe (Windows x64)
npm run build:apk   # dist/AI-Team-Room.apk (needs JDK 17 + Android SDK)
```

- **.exe**: double-click it; the room opens in your browser and team memory
  is kept in a `data/` folder next to the .exe. It includes Demo, API mode
  (keys from environment or the Settings panel), and Connected-accounts mode
  using Edge/Chrome already installed on Windows. Windows may warn about an
  unsigned app — choose "More info" then "Run anyway" only if you trust this
  build.
- **.apk**: a lightweight offline room with Demo and Manual relay, plus
  settings login links. It does not run the desktop server or API mode; use
  the web app or .exe for API mode. It is signed with a debug key for
  sideloading, not for the Play Store.

## Hosting and Docker

Demo, API, and manual-relay modes can run on any Node host, or with Docker:

```bash
docker build -t ai-team-room .
docker run --rm -p 4173:4173 \
  -e AGENT_MODE=api \
  -e ANTHROPIC_API_KEY=... \
  -e OPENAI_API_KEY=... \
  -e GEMINI_API_KEY=... \
  -e DEEPSEEK_API_KEY=... \
  -v ai-team-room-data:/app/data \
  ai-team-room
```

The image installs production dependencies with `npm ci --omit=dev` and
includes `skills/`. Team memory and results live in `/app/data`; mount a
volume there to keep them across restarts. Prefer passing keys as environment
variables or a secrets manager rather than saving them inside the container.

Browser-login mode should stay on your own computer: it needs a real desktop
browser and your logins.

## Test

```bash
npm test
```

The test suite covers the team workflow and memory, manual relay, Markdown
output, all four API provider request shapes and error handling, retries,
saved settings, server health/streaming, the external task API (including
`ROOM_API_KEY` auth, validation, event replay, and saved results), and API
settings masking/clearing.

## Project map

```text
public/index.html          the room you see in your browser (live messages, activity board, API settings)
src/server.js              local server, UI API, external task API, settings routes, run lock
src/team.js                the team, their roles, and the workflow
src/agents/api.js          direct API adapters for Anthropic, OpenAI, Gemini, DeepSeek
src/agents/mock.js         demo teammates
src/agents/browser.js      login mode: drives the real websites
src/agents/adapters.js     per-site page selectors (update here when a site changes)
src/settings.js            local API key/model storage in data/settings.json
src/jobs.js                background task store and event subscriptions
src/memory.js              shared team memory: who did what, across sessions
src/manual.js              manual relay: copy a prompt, paste a reply
src/output.js              save finished work as Markdown (data/results/)
src/skills.js              load and format skill playbooks
examples/api-client.mjs    example client for the external task API
test/                      workflow, API adapter, server/API, memory, and relay tests
```

## Roadmap

- [x] Live streaming of the room while the team talks
- [x] Shared team memory: each teammate knows what the others did
- [x] Manual relay fallback: copy a prompt / paste a reply when a site blocks automation
- [x] More rounds: the manager can send work back with REVISE
- [x] Save finished work to a Markdown file (ready to paste into a GitHub issue)
- [x] Optional API mode with official provider APIs and retries
- [x] API keys/models saved locally from the Settings page (never returned to the browser)
- [x] External task API with background jobs and live NDJSON event streaming
- [ ] Open a GitHub issue / pull request automatically from the room
