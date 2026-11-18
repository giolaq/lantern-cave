# Trust Stack Assessment: Lantern Cave

This document assesses the trust stack for agent-orchestrated development in the Lantern Cave repository, following the inverse pyramid model (codebase → static analysis → prose → human review).

## Executive Summary

Lantern Cave is a daily multiplayer Reddit game built on Devvit with TypeScript. The repository exhibits **strong foundations** in codebase quality and static analysis, with clear opportunities to install prose-level operating rules and human review workflows for agent-driven development.

**Key strengths:**

- Strict TypeScript configuration with comprehensive safety flags
- Well-architected code with clear module boundaries
- Existing unit tests and CI pipeline
- Pre-commit hooks enforcing quality checks

**Key additions made:**

- Operating rules for agent orchestration (AGENTS.md)
- Blast-radius classification system
- PR template requiring acceptance tests and proof
- Cursor rules integration
- Enhanced CI with lint workflow
- Proposed branch protection settings

## Trust Stack Analysis

### 1. Codebase Layer (STRONG)

**Architecture and boundaries:**

- Clean separation between client (`src/client/`), server (`src/server/`), and shared (`src/shared/`) code
- Server logic isolated in `core/` with clear separation: game rules, storage abstraction, and post creation
- TypeScript project references maintain build-time boundaries between client/server/shared
- Isometric rendering and game state properly decoupled

**Type safety:**

- Exceptionally strict TypeScript configuration in `tools/tsconfig.base.json`:
  - `strict: true` with all strict family flags enabled
  - `noUncheckedIndexedAccess: true` — catches array access bugs
  - `exactOptionalPropertyTypes: true` — prevents `undefined` vs missing confusion
  - `noUnusedLocals` and `noUnusedParameters: true` — prevents dead code accumulation
  - `allowUnreachableCode: false` — catches control flow bugs
  - `forceConsistentCasingInFileNames: true` — prevents cross-platform issues
- Shared API contracts defined in `src/shared/api.ts` ensure client/server alignment
- No use of `any` or type escape hatches in surveyed code

**Copyable patterns are safe:**

- Game logic in `src/server/core/game.ts` exports single-purpose functions with clear contracts
- Storage abstraction (`Store` type) makes mocking straightforward
- Test file (`game.test.ts`) demonstrates proper testing patterns with `createMemoryStore()`
- Canvas rendering code is self-contained and doesn't expose global state

**Potential pitfalls for agents:**

- Redis key patterns are string-interpolated throughout — an agent might create typos. Mitigation: centralize key generation (deferred).
- No explicit validation layer for client requests — server assumes API shapes match. Current code is careful, but an agent might skip validation in new endpoints. Mitigation: consider adding runtime validation for RED blast-radius endpoints.

### 2. Static Analysis Layer (STRONG → ENHANCED)

**Existing:**

- Type checking via `tsc --build` in CI and pre-commit hook
- Unit tests via Node's native test runner (12 tests covering core game rules)
- Build check in CI ensures the Vite bundle succeeds
- Pre-commit hook (`.githooks/pre-commit`) runs types and tests before every commit
- Prettier configuration for consistent formatting

**What was missing (now added):**

- Dedicated lint workflow in CI for non-blocking style checks
- Explicit documentation of what must pass before merge
- No enforcement of test coverage thresholds (accepted as engineering judgment)

**Test coverage:**

- Core game rules have comprehensive unit tests (movement, light, relics, deeds, streaks, signs, kindling)
- Tests use an in-memory store, properly isolating game logic from Redis
- Client rendering code is untested (acceptable for this scope — visual correctness is hard to automate)
- No end-to-end tests (Playwright or similar) — deferred as a future enhancement

**Changes made:**

- Added lint workflow to CI (runs after type/test checks, non-blocking)
- Documented test requirements in AGENTS.md and PR template

### 3. Prose Layer (MISSING → INSTALLED)

**Before:**

- No agent-specific rules or operating procedures
- No guidance on how to classify changes by blast radius
- No documented review levels or merge policies

**Added:**

1. **AGENTS.md**: Operating manual for agent-orchestrated development

   - The core rule: for anything beyond a short question, hand work to a coding agent with an acceptance test, check proof, open PR, report back
   - Handoff loop: intent → ticket → reproduce in isolation → fix-and-fuzz PR with exploratory testing → ping owner with proof
   - Blast-radius classification: GREEN (safe, localized) / YELLOW (needs stronger testing) / RED (payments, security, data loss, production-breaking — requires human review)
   - Review levels: Human, or AI Level 1/2/3 with corresponding test depth
   - Lock-the-doors constraints: sandboxes, scoped credentials, agents open PRs but never merge, no secrets on shared machines
   - Stack-climbing rule: move every correction upward (code → lint/test → rules file → review last)

2. **CLAUDE.md**: Points Claude Code users to AGENTS.md

3. **.cursor/rules/agents.mdc**: Cursor rule pointing to AGENTS.md

4. **.github/pull_request_template.md**: Enforces structure
   - Requires description of what changed and why
   - Requires acceptance test and proof (commands + results)
   - Requires blast radius classification (GREEN/YELLOW/RED)
   - Requires review level (Human / AI Level 1/2/3)
   - Includes common RED blast-radius checklist

### 4. Human Review Layer (DEFINED)

**Blast-radius-driven review policy:**

| Blast Radius | Examples                                                                         | Review Requirement         | Auto-merge?                                                  |
| ------------ | -------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------ |
| **GREEN**    | Docs, tests, comments, internal tooling, non-critical UI tweaks                  | AI Level 1 or Human review | Only if branch protection allows and no one requests changes |
| **YELLOW**   | New API endpoints, client features, game logic changes, DB schema                | AI Level 2 or Human review | No — requires explicit approval                              |
| **RED**      | Payments, auth, rate limits, data deletion, score calculation, production config | Human review required      | **Never**                                                    |

**Changes this PR (trust stack install):**

- Blast radius: **YELLOW** (changes CI, adds prose rules, installs PR template)
- Review level: **Human** (owner must review before merge)
- Rationale: Installing the trust stack itself is a policy change affecting all future work

**Branch protection recommendations (documented, not enforced):**

- Require CI checks to pass before merge
- Require at least one approving review for YELLOW/RED changes
- Prevent force-push to `main`
- For RED changes, consider requiring CODEOWNERS approval

## What Changed in This PR

1. **Created documentation:**

   - `docs/trust-stack-assessment.md` (this file)
   - `AGENTS.md` — operating manual for agent-orchestrated development
   - `CLAUDE.md` — points Claude Code users to AGENTS.md

2. **Added Cursor integration:**

   - `.cursor/rules/agents.mdc` — makes AGENTS.md visible to Cursor agents

3. **Installed PR template:**

   - `.github/pull_request_template.md` — requires acceptance test, proof, blast radius, review level

4. **Enhanced CI:**

   - Added separate lint workflow (non-blocking, runs existing checks)

5. **Documented branch protection recommendations:**
   - See "Recommended Settings" section below

## Deferred Items

These would strengthen the stack further but are **not included in this PR** per the guardrail against adding new dependencies without approval:

1. **Runtime validation library** (e.g., Zod or Valibot) — would catch malformed API requests for RED endpoints
2. **End-to-end testing framework** (Playwright or similar) — would enable AI Level 2/3 review with UI testing
3. **Coverage reporting** (c8, nyc, or similar) — would enforce test coverage thresholds
4. **Lint rules engine** (ESLint or Biome) — would catch common patterns beyond TypeScript's scope
5. **Pre-push hook** — could run fuller test suite before pushing (currently only pre-commit)
6. **Dependabot or Renovate** — would automate dependency updates with automated testing

Each of these has value but requires either new dependencies or configuration changes outside this PR's scope. Owner should evaluate based on the team's risk tolerance and development velocity.

## Recommended Settings (Owner Action Required)

### Branch Protection for `main`

Configure these in GitHub repository settings → Branches → Add rule for `main`:

1. **Require status checks to pass before merging:**

   - Enable "Require branches to be up to date before merging"
   - Required checks: `check` (the CI job)

2. **Require pull request reviews before merging:**

   - Required approving reviews: 1
   - Dismiss stale reviews when new commits are pushed

3. **Require conversation resolution before merging:**

   - Ensures comments are addressed

4. **Do not allow force pushes**

5. **Do not allow deletions**

### For RED blast-radius changes (payments, auth, data integrity):

Consider adding a CODEOWNERS file and requiring owner approval:

```
# .github/CODEOWNERS
# Payment, auth, and scoring require owner review
src/server/routes/api.ts @giolaq
src/server/core/game.ts @giolaq
```

### Secrets Management

- Never commit API keys, tokens, or credentials
- Use GitHub Secrets for CI
- Use Devvit secrets for production (Reddit platform's secret store)
- Use environment variables for local development
- Document required secrets in README.md

### Agent Sandboxing

When using coding agents (Claude Code, Cursor, Codex):

- Agents run in isolated environments (local dev machines or cloud VMs)
- Agents have read-only access to production Reddit (via Devvit platform restrictions)
- Agents can open PRs but cannot merge (enforced by lack of write access if using bot accounts, or by policy if using personal accounts)
- No shared credentials on multi-agent machines

## Verification Proof

### Tests (Baseline)

```bash
$ npm run test:unit
# tests 12
# pass 12
# fail 0
```

### Type Check (Baseline)

```bash
$ npm run test:types
# (no output = success)
```

### Build (Baseline)

```bash
$ npm run build
✔ Build complete (506ms)
```

All checks pass. The trust stack installation is non-breaking.

## Conclusion

Lantern Cave's existing foundations (strict types, clean architecture, unit tests, CI) place it in the **top quartile** of codebases for agent readiness. The additions in this PR complete the trust stack by installing:

1. An **operating rule** that keeps humans in the decision loop
2. A **blast-radius classification system** that scales review depth to risk
3. **PR structure** that requires proof before merge
4. **Lock-the-doors constraints** preventing agents from merging or exposing secrets

The trust stack is now ready for a single manager-agent loop. Scaling to multiple agents requires only enforcing the existing rules, not inventing new ones.

**Next steps after merge:**

1. Owner reviews and merges this PR
2. Owner configures branch protection per recommendations above
3. Team runs one handoff loop on a real issue (intent → agent → proof → PR) to calibrate the system
4. If lint rules or runtime validation are needed, open follow-up PRs for specific tools
