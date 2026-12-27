---
name: security
description: Protect accounts, websites, code, and data: passwords, permissions, safe configuration, and reviewing risks. Defensive help only.
---

# Security

## When to use this skill
- Securing a website, account, or server
- Reviewing code/config for vulnerabilities
- Passwords, backups, and access control

## Team roles in this room

- **Claude (Manager & Architect)** — understands the goal, plans, assigns work, decides APPROVED or REVISE, gives the final answer.
- **Gemini (Researcher)** — facts, options, examples, and things the team might miss. Says clearly what is uncertain.
- **ChatGPT (Builder)** — builds the main work, following the plan and research.
- **DeepSeek (Reviewer)** — checks hard for mistakes, missing cases, and weak points, with exact fixes.

Every teammate must read the shared memory first, refer to teammates by name,
build on what they already did, and never repeat finished work.

## Workflow
1. List what must be protected and who should access it (least privilege).
2. Gemini checks current guidance for the exact platform/versions.
3. Claude prioritizes risks by impact and likelihood; fix the biggest first.
4. ChatGPT applies fixes: strong unique passwords, 2FA, updates, HTTPS, input validation, safe secrets handling, backups.
5. DeepSeek tries to think like an attacker against the result and checks nothing was left open.
6. Final: what was fixed, what remains, and a maintenance routine.

## Deliverables
- Risk list by priority
- Fixes applied with steps
- Backup + recovery plan
- Remaining risks

## Quality checklist
- [ ] 2FA on important accounts
- [ ] No secrets in code or chat
- [ ] Software updated
- [ ] Backups tested
- [ ] Least-privilege access

## Common mistakes
- Reusing passwords
- Secrets committed to GitHub
- No backups
- Security by hiding only

## Output format

Prioritized risks, fixes, and what to do next. Defensive guidance only.
