# AI Team Room

A free room where **Claude, ChatGPT, Gemini, and DeepSeek work together as one
team** — using your normal account logins. **No API keys.**

You give one task. The team talks to each other and finishes it together:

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
Every teammate sees the whole discussion before speaking, so they really
communicate — they do not just answer you separately.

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

## Connect once in Settings (the main way)

You do **not** open the four apps/sites one by one for every task.

1. Open the room (or the .exe) and go to **Settings / الإعدادات**.
2. Click **Log in** for Claude, ChatGPT, Gemini, and DeepSeek - once each.
   A browser window (Edge/Chrome already on your computer) opens that site
   and you sign in there yourself. This app never sees or stores passwords;
   the login cookies stay in `data/browser-profile/` on your computer.
3. Click **Check** - green means connected.
4. Choose **Connected accounts (automatic)**, write the task, and start.
   The room itself opens each teammate's tab in that saved browser, sends
   the message, reads the reply, and passes it to the next teammate -
   with shared memory and the chosen skill - until Claude's final answer.

Login lasts until a site expires the session or asks for a new check
(CAPTCHA, 2FA, free-plan limit). Then Settings shows that teammate needs
login again, and one click reopens the login page. There is no official
free API for this, so a site design change can break a selector in
`src/agents/adapters.js`; manual relay remains the always-works fallback.
On Android, Settings logins happen inside the app and persist; full
automatic mode is in the Windows .exe.

## Skills for all purposes

The room ships with skill files in [`skills/`](skills/README.md) - expert
playbooks the whole team follows for a task. Pick one in the page (website
making is the specialty and the default) and its workflow and checklist are
included in every teammate's message, together with the shared memory:

**Website Making** (detailed), Coding, Debugging, UI/UX Design, Research,
Writing & Content, Business & Marketing, Data Analysis, Security,
Testing & QA, Deployment & DevOps, and Project Management.

Add your own by creating `skills/<your-skill>/SKILL.md` - it appears in the
selector automatically. Skills are embedded in the .exe, and summarized in
the .apk.

## How it connects them without APIs

There is no official free connection for logged-in accounts, so this project
uses a real browser window on your own computer:

1. The app opens Claude, ChatGPT, Gemini, and DeepSeek in browser tabs.
2. **You log in yourself.** The app never asks for, sees, or stores your
   passwords. The local `.browser-profile/` folder (git-ignored — never share
   or commit it) only keeps the normal login cookies those sites set.
3. The room types each teammate's message into the right tab, reads the
   reply, and passes it to the next teammate.

### Honest limits

- A site can change its page design (then update the selectors in
  `src/agents/adapters.js`), show a login/CAPTCHA check, apply free-plan
  message limits, or block automation. This project stops with a clear error
  instead of trying to sneak around checks.
- Respect each site's terms of use and limits. This is for your own accounts
  and your own work.
- Replies can be slow, because real websites are doing the thinking.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

### 1. Demo mode (works immediately, no login)

```bash
npm start
# open http://localhost:4173
```

The team is simulated in demo mode, so you can see the room and the workflow.

Quick terminal demo:

```bash
npm run demo -- "Build a small to-do app for a shop"
```

### 2. Real team mode (your logins, still no APIs)

```bash
npm install
npx playwright install chromium
AGENT_MODE=browser npm start
# open http://localhost:4173, write a task, press "Start the team"
```

A browser window opens. Log in to each site when its tab appears, open a new
chat there, and let the room work. The first login is remembered in
`.browser-profile/`, so later runs are faster.

On Windows PowerShell, set the mode like this:

```powershell
$env:AGENT_MODE = "browser"; npm start
```

### 3. Manual relay (always works, no automation)

Choose **Manual relay** in the page. The room shows the exact message for
the next teammate; copy it into their website (where you are logged in),
then paste their reply back. The room keeps the discussion and the shared
memory, so the team still knows what each one did. Use this when a site
blocks automation or changes its design.

## Windows .exe and Android .apk

Download builds from the GitHub Actions artifacts, or build them yourself:

```bash
npm install
npm run build:exe   # dist/AI-Team-Room.exe (Windows x64)
npm run build:apk   # dist/AI-Team-Room.apk (needs JDK 17 + Android SDK)
```

- **.exe**: double-click it; the room opens in your browser and team memory
  is kept in a `data/` folder next to the .exe. Connected-accounts mode
  works in the .exe using Edge/Chrome already installed on Windows.
  Windows may warn about an unsigned app - choose
  "More info" then "Run anyway" only if you trust this build.
- **.apk**: install it on Android (allow installs from your browser/files
  app when asked). The room and its shared memory run inside the app;
  teammate websites open in your normal browser, where you are logged in.
  It is signed with a debug key for sideloading, not for the Play Store.

## Hosting

Demo and manual-relay modes can run on any Node host, or with Docker:

```bash
docker build -t ai-team-room .
docker run -p 4173:4173 ai-team-room
```

Browser-login mode should stay on your own computer: it needs a real desktop
browser and your logins. Team memory and results are local files, so on a
host without a persistent disk they reset when the host restarts.

## Test

```bash
npm test
```

## Project map

```text
public/index.html          the room you see in your browser (live messages + activity board)
src/team.js                the team, their roles, and the workflow
src/memory.js              shared team memory: who did what, across sessions
src/manual.js              manual relay: copy a prompt, paste a reply
src/output.js              save finished work as Markdown (data/results/)
src/server.js              small local server (no dependencies)
src/agents/mock.js         demo teammates
src/agents/browser.js      login mode: drives the real websites
src/agents/adapters.js     per-site page selectors (update here when a site changes)
test/                      workflow, memory, and manual-relay tests
```

## Roadmap

- [x] Live streaming of the room while the team talks
- [x] Shared team memory: each teammate knows what the others did
- [x] Manual relay fallback: copy a prompt / paste a reply when a site blocks automation
- [x] More rounds: the manager can send work back with REVISE
- [x] Save finished work to a Markdown file (ready to paste into a GitHub issue)
- [ ] Open a GitHub issue / pull request automatically from the room
- [ ] Optional API mode for people who do have keys
