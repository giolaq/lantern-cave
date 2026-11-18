# Claude Code: Agent Rules

If you are a Claude Code agent working on this repository, read `AGENTS.md` for the complete operating manual.

This file exists to make the rules discoverable in standard locations. The canonical rules are in `AGENTS.md`.

## Quick Reference

- **Operating rule:** For anything beyond a short question, create an acceptance test, implement with proof, open a PR, and report back. Never merge.
- **Blast radius:** Classify every change as GREEN (safe), YELLOW (needs testing), or RED (human review required).
- **Stack climbing:** Move every correction upward — code, then lint/test, then rules file, review last.
- **Constraints:** Sandboxes, scoped credentials, no merge rights, no shared secrets, branch protection enforced.

See `AGENTS.md` for the full handoff loop, review levels, and repository-specific rules.

---

**Owner:** Giovanni Laquidara (@giolaq)  
**Source:** `AGENTS.md`
