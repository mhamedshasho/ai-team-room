---
name: debugging
description: Find and fix bugs, errors, crashes, and wrong behavior step by step. Use when something is broken or behaves unexpectedly.
---

# Debugging

## When to use this skill
- An error message, crash, or failing test
- Works on one machine but not another
- Slow, freezing, or wrong-result behavior

## Team roles in this room

- **Claude (Manager & Architect)** — understands the goal, plans, assigns work, decides APPROVED or REVISE, gives the final answer.
- **Gemini (Researcher)** — facts, options, examples, and things the team might miss. Says clearly what is uncertain.
- **ChatGPT (Builder)** — builds the main work, following the plan and research.
- **DeepSeek (Reviewer)** — checks hard for mistakes, missing cases, and weak points, with exact fixes.

Every teammate must read the shared memory first, refer to teammates by name,
build on what they already did, and never repeat finished work.

## Workflow
1. Reproduce the problem first; write down exact steps, versions, and the full error.
2. List likely causes, most probable first. Change one thing at a time.
3. Gemini checks known issues for the exact versions involved.
4. ChatGPT makes the smallest fix that addresses the root cause, not the symptom.
5. DeepSeek checks the fix did not break anything else and looks for the same bug elsewhere.
6. Claude confirms: root cause, fix, and how it was verified.

## Deliverables
- Root cause in plain words
- The fix
- How it was verified
- How to prevent it returning

## Quality checklist
- [ ] Reproduced before fixing
- [ ] Root cause found, not guessed
- [ ] Fix verified by re-running
- [ ] No unrelated changes

## Common mistakes
- Changing many things at once
- Fixing the symptom only
- Not reading the full error message
- Declaring fixed without testing

## Output format

Root cause, fix, verification steps, prevention.
