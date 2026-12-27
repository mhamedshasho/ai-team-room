# AI Team Room

A free room where **Claude, ChatGPT, Gemini, and DeepSeek work together as one
team** — using your normal account logins. **No API keys.**

You give one task. The team talks to each other and finishes it together:

| Teammate | Role | Job |
| --- | --- | --- |
| **Claude** | Manager & Architect | Plans the work, assigns it, makes the final decision |
| **Gemini** | Researcher | Facts, alternatives, and ideas the team might miss |
| **ChatGPT** | Builder | Builds the main solution or code |
| **DeepSeek** | Reviewer | Finds mistakes and weak points, suggests exact fixes |

One round is: **plan → research → build → review → final answer**.
Every teammate sees the whole discussion before speaking, so they really
communicate — they do not just answer you separately.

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

## Test

```bash
npm test
```

## Project map

```text
public/index.html          the room you see in your browser
src/team.js                the team, their roles, and the workflow
src/server.js              small local server (no dependencies)
src/agents/mock.js         demo teammates
src/agents/browser.js      login mode: drives the real websites
src/agents/adapters.js     per-site page selectors (update here when a site changes)
test/team.test.js          workflow tests
```

## Roadmap

- [ ] Live streaming of the room while the team talks
- [ ] Manual relay fallback: copy a prompt / paste a reply when a site blocks automation
- [ ] More rounds, and letting the manager call a teammate again
- [ ] Save finished work to a file, and open a GitHub issue / pull request with it
- [ ] Optional API mode for people who do have keys
