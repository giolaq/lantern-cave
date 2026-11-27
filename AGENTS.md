# Agent-Orchestrated Development: Lantern Cave

This document defines how coding agents (Claude Code, Cursor, Codex, or similar) work on this repository. It is the operating manual for the manager-agent loop described in the trust stack assessment.

**Core principle:** Humans remain responsible for what ships. Agents are tools, not decision-makers.

## Operating Rule

**For anything more than a short question, don't write the code yourself.** Hand it to a coding agent with an acceptance test, check the proof, open a pull request, and report back.

When you correct an agent, move that correction up the stack:

1. **Code first** — fix the immediate issue
2. **Lint/test** — add a rule or test so it cannot happen again
3. **Rules file** — update this document if the pattern is repo-specific
4. **Review last** — human review scales the least; automate what you can

## Handoff Loop

Use this loop for every agent-driven change:

### 1. Intent

- Start with a GitHub issue, a message thread, or a clear written request
- If the project uses a tracker (GitHub Issues, Linear, etc.), log it there
- Otherwise, state acceptance criteria clearly in the PR

### 2. Reproduce in Isolation

- Agent gets its own environment (local checkout, cloud VM, or isolated branch)
- Agent reproduces the issue or verifies the current behavior on its machine
- No shared state, no shared credentials, no shared browser sessions

### 3. Fix and Fuzz

- Agent implements the fix with an **acceptance test** (unit test, integration test, or end-to-end check)
- Agent tries to break its own change:
  - Run existing tests
  - Add edge-case tests
  - For UI changes, test as a user would (different screen sizes, slow networks, missing data)
  - For API changes, test malformed requests, missing fields, boundary values
- If the repository has Playwright or similar end-to-end tests, run them
- If not, document manual verification steps

### 4. Open PR with Proof

- Agent opens a pull request (never merges)
- PR includes:
  - What changed and why
  - Acceptance test (commands to verify the fix)
  - Proof (what was run and what happened — exact commands and output summary)
  - Blast radius classification (see below)
  - Review level (see below)
- PR must pass CI before requesting review
- **CI must run acceptance tests with no manual setup** — tests start any servers or fixtures themselves; if a test requires manual intervention, it cannot prove the change works in CI
- **Proof must include GitHub check results** — show the actual CI status on the PR's latest commit, not only local runs
- **Review the final diff before reporting** — check for leftover scratch code, debug logs, or commented-out experiments

### 5. Report Back

- Ping the owner (reviewer or project lead) with the PR link
- Wait for feedback
- If changes are requested, the agent makes them and pushes to the same branch
- Owner merges when satisfied — agent does not merge

## Blast Radius Classification

Every change is classified by how much could break if it goes wrong:

### GREEN (Safe, Localized)

- Documentation updates
- Test additions (that do not change production code)
- Comments and code clarity improvements
- Internal tooling scripts
- Non-critical UI tweaks (cosmetic changes with no logic impact)

**Review requirement:** AI Level 1 or Human  
**Auto-merge:** Only if branch protection allows and no one requests changes

### YELLOW (Needs Stronger Testing)

- New API endpoints
- Client features (UI with logic changes)
- Game logic changes (movement, scoring, streaks, deeds)
- Database schema or Redis key changes
- Dependency updates (minor or patch versions)

**Review requirement:** AI Level 2 or Human  
**Auto-merge:** No — requires explicit approval

### RED (Highly Critical — Human Review Required)

- Payments or monetization logic
- Authentication or authorization
- Rate limiting or abuse prevention
- Data deletion or irreversible operations
- Score calculation (affects leaderboards and user rewards)
- Production configuration (environment variables, secrets, deploy scripts)
- Redis data integrity (keys that affect shared state)
- Dependency updates (major versions)

**Review requirement:** Human  
**Auto-merge:** **Never**

When in doubt, classify higher (YELLOW instead of GREEN, RED instead of YELLOW).

## Review Levels

### Human Review

- A person reads the code, tests the change, and approves or requests changes
- Required for all RED blast-radius changes
- Recommended for YELLOW changes when the agent is new or the domain is unfamiliar

### AI Level 1 (Light Verification)

- Agent runs existing unit tests
- Agent checks that types and lint pass
- Agent verifies the change matches the acceptance criteria
- Suitable for GREEN changes only

### AI Level 2 (Moderate Verification)

- AI Level 1 checks, plus:
- Agent adds edge-case tests
- Agent tests API endpoints with malformed requests
- Agent checks for common security issues (XSS, injection, missing validation)
- For UI changes, agent tests on multiple screen sizes or with missing data
- Suitable for YELLOW changes

### AI Level 3 (Deep Verification)

- AI Level 2 checks, plus:
- Agent runs end-to-end tests (Playwright or equivalent)
- Agent tests with production-like data volumes
- Agent reviews related code for side effects
- Agent checks for race conditions or concurrency issues
- Suitable only for YELLOW changes in well-tested codebases

**Note:** AI Level 3 is aspirational for this repository until end-to-end tests are added.

## Lock-the-Doors Constraints

These are hard rules enforced by the environment, not by trust:

### 1. Sandboxes

- Each coding agent runs in its own isolated environment (local machine, cloud VM, or isolated branch)
- No shared filesystem, no shared browser sessions, no shared terminals

### 2. Scoped Credentials

- Agents have read-only access to production systems where possible
- GitHub: agents can open PRs but cannot merge (lack of write access or branch protection)
- Devvit: production secrets are managed by Reddit's platform, not exposed to agents
- Local development: agents use local in-memory storage or a local Redis instance

### 3. No Merge Rights

- Agents open pull requests
- Humans merge them (or, for GREEN changes in mature repositories, branch protection + time-delayed auto-merge after CI and no requests for changes)
- This repository requires human approval before merge until the trust stack is proven

### 4. No Shared Secrets

- API keys, tokens, and credentials are not stored on shared machines
- Secrets are injected via environment variables (GitHub Actions secrets, Devvit platform secrets, local `.env` files)
- Never commit secrets to the repository
- Never paste secrets in chat logs or PRs

### 5. Branch Protection

- `main` branch is protected (see `docs/trust-stack-assessment.md` for recommended settings)
- CI must pass before merge
- At least one approving review required for YELLOW/RED changes

## Stack Climbing: Learning from Corrections

Every time a human corrects an agent's work, ask: can this mistake be caught earlier?

1. **Code** — If the fix is immediate (wrong logic, typo), fix it and document why
2. **Lint/test** — If the mistake could happen again, add a lint rule or a failing test
3. **Rules file** — If the pattern is repo-specific (e.g., "always validate user input on `/api/move`"), update this document
4. **Review last** — If nothing earlier can catch it, human review is the backstop

Example:

- Agent forgets to validate a required field on a new API endpoint
- Fix: Add validation to the endpoint (code layer)
- Add: Write a test that sends a request with the field missing (static analysis layer)
- Document: Update this file to say "All `/api/*` endpoints must validate required fields" (prose layer)
- Next time: The test catches it before review (human review layer is not needed)

## Repository-Specific Rules

### TypeScript

- Never use `any` — the codebase uses strict TypeScript
- Never use `as` casts unless unavoidable (and document why)
- Prefer `unknown` over `any` if the type is truly unknown
- Use `satisfies` to check types without widening

### Testing

- Unit tests go in `src/server/core/*.test.ts` alongside the code they test
- Use `createMemoryStore()` from `store.ts` to isolate tests from Redis
- Every game rule change requires a test demonstrating the behavior
- Run tests with `npm run test:unit` before opening a PR

### Redis Keys

- Key patterns are centralized in `src/server/core/game.ts` and `store.ts`
- Always use the existing key helpers (e.g., `d:${day}:p:${userId}`) rather than inventing new ones
- If adding a new key pattern, document it in `README.md` under "Data in Redis"

### API Contracts

- Request and response types are defined in `src/shared/api.ts`
- Both client and server import from `shared/` — changes affect both sides
- Never change an API shape without checking all callers (grep for the type name)

### Formatting

- Run `npx prettier --write .` before committing (or let the pre-commit hook catch it)
- Follow the existing style (single quotes, trailing commas)

### Dependencies

- Do not add new dependencies without owner approval
- If a new tool is needed (lint, test, validation library), propose it in a PR and wait for review
- Security vulnerabilities in existing dependencies should be reported (run `npm audit`)

## Examples

### GREEN Change: Add a Test

- Blast radius: GREEN (test-only change, no production code touched)
- Review level: AI Level 1 (run tests, check that types pass)
- Acceptance test: `npm run test:unit` passes with the new test included
- Proof: Copy the test output showing the new test passing

### YELLOW Change: Add a New API Endpoint

- Blast radius: YELLOW (new client-server interaction)
- Review level: AI Level 2 or Human
- Acceptance test: Write a test that calls the endpoint and checks the response shape
- Fuzz: Test with missing fields, malformed JSON, wrong user IDs
- Proof: Show test output + manual curl or browser test
- Wait for owner approval before merge

### RED Change: Modify Score Calculation

- Blast radius: RED (affects leaderboards and user rewards)
- Review level: Human required
- Acceptance test: Write a test showing the old and new scoring behavior
- Fuzz: Test edge cases (ties, zero scores, wraparound, concurrent updates)
- Proof: Show test output + explain the scoring change in the PR
- Owner must review and approve — no auto-merge

## When to Escalate

Stop and ask the owner if:

- You are unsure of the blast radius
- The change touches production config or secrets
- The change affects score, payments, or data integrity
- Tests fail and you do not know why
- CI is broken and you cannot fix it
- You need a new dependency or tool

Better to ask than to guess.

## Resources

- Trust stack assessment: `docs/trust-stack-assessment.md`
- PR template: `.github/pull_request_template.md`
- CI configuration: `.github/workflows/ci.yml`
- Pre-commit hook: `.githooks/pre-commit`
- Unit tests: `src/server/core/game.test.ts`

---

**Last updated:** 2026-11-18 (trust stack install)  
**Owner:** Giovanni Laquidara (@giolaq)
