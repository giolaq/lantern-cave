## Description

<!-- What changed and why? Link to the issue or thread that requested this. -->

## Acceptance Test

<!-- How can someone verify this works? Include commands to run. -->

**Commands:**

```bash
# Example: npm run test:unit
```

**Expected outcome:**

<!-- What should happen when the commands run? -->

## Proof

<!-- What did you actually run, and what happened? Paste real output. -->

<details>
<summary>Test output</summary>

```
# Paste actual command output here
```

</details>

### CI & Final Review Checklist

- [ ] Acceptance tests run in CI with no manual setup (tests start any needed servers/fixtures themselves)
- [ ] GitHub checks passed on the latest commit (include CI status link or screenshot)
- [ ] Reviewed final diff for leftover scratch code, debug logs, or commented-out experiments

## Blast Radius

<!-- How much could break if this goes wrong? Check one: -->

- [ ] **GREEN** (Safe, localized: docs, tests, comments, internal tooling, non-critical UI tweaks)
- [ ] **YELLOW** (Needs stronger testing: new APIs, client features, game logic, schema changes)
- [ ] **RED** (Highly critical — human review required)

### RED Blast-Radius Checklist (if applicable)

If you checked RED, confirm none of these apply, or explain why they are safe:

- [ ] Payments or monetization logic
- [ ] Authentication or authorization
- [ ] Rate limiting or abuse prevention
- [ ] Data deletion or irreversible operations
- [ ] Score calculation (affects leaderboards and user rewards)
- [ ] Production configuration (environment variables, secrets, deploy scripts)
- [ ] Redis data integrity (keys that affect shared state)
- [ ] Dependency major version updates

## Review Level

<!-- How was this verified? Check one: -->

- [ ] **Human** (A person reviewed the code and tested the change)
- [ ] **AI Level 1** (Agent ran existing tests, types, and lint)
- [ ] **AI Level 2** (Level 1 + edge-case tests, security checks, multi-scenario testing)
- [ ] **AI Level 3** (Level 2 + end-to-end tests, production-like data volumes, concurrency checks)

**Note:** RED blast-radius changes require Human review. YELLOW changes should use AI Level 2 or Human. GREEN changes may use AI Level 1.

## Dependencies

<!-- Did you add or update any dependencies? If yes, list them and explain why. -->

- [ ] No new dependencies
- [ ] Added dependencies (list below and wait for owner approval):

## Related

<!-- Link to related PRs, issues, or documentation. -->

---

**See `AGENTS.md` for the complete agent workflow and blast-radius classification guide.**
