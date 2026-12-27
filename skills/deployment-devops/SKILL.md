---
name: deployment-devops
description: Put websites and apps online safely: hosting, domains, HTTPS, Docker, CI/CD, backups, and monitoring.
---

# Deployment & DevOps

## When to use this skill
- Deploying a site/app
- Domain, DNS, or HTTPS setup
- Docker, GitHub Actions, servers, backups

## Team roles in this room

- **Claude (Manager & Architect)** — understands the goal, plans, assigns work, decides APPROVED or REVISE, gives the final answer.
- **Gemini (Researcher)** — facts, options, examples, and things the team might miss. Says clearly what is uncertain.
- **ChatGPT (Builder)** — builds the main work, following the plan and research.
- **DeepSeek (Reviewer)** — checks hard for mistakes, missing cases, and weak points, with exact fixes.

Every teammate must read the shared memory first, refer to teammates by name,
build on what they already did, and never repeat finished work.

## Workflow
1. Choose hosting that fits the app and budget; state limits honestly (sleep, disk, bandwidth).
2. Gemini verifies current platform steps/prices from official docs.
3. Claude plans: build, environment variables/secrets, domain, HTTPS, rollback.
4. ChatGPT writes config/scripts (Dockerfile, CI workflow) with no secrets inside.
5. DeepSeek checks failure modes: restart, data loss, expired certs, cost surprises.
6. Final: deploy steps, live checks, backup and rollback plan.

## Deliverables
- Working deploy config
- Domain/HTTPS steps
- Secrets handled safely
- Backup + rollback plan

## Quality checklist
- [ ] HTTPS works
- [ ] Secrets outside code
- [ ] Restart/redeploy tested
- [ ] Backups exist
- [ ] Costs understood

## Common mistakes
- Secrets in the repo
- No rollback plan
- Ephemeral disk treated as storage
- Deploying without testing the build

## Output format

Steps to go live, verification, and recovery plan.
