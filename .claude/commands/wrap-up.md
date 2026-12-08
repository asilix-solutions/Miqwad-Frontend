---
description: Finish a task — validate, update project docs, review, and open the PR
---

1. Run validation (CLAUDE.md §3): typecheck, build, focused eslint + prettier on
   changed files, relevant `scripts/check-*.cjs`. Keep the real output.
2. Update `docs/ai/PROJECT_STATE.md` → "Current snapshot" section: what changed,
   branch, what is verified and what isn't. Update `ROADMAP.md` item status,
   `BACKEND_VERIFIED_FACTS.md` (only proven facts, with evidence level) and, for
   tow work, `TOW_TRUCK_KNOWN_ISSUES.md`.
3. Run the `maqwad-reviewer` agent on the branch and fix blockers.
4. Commit with a focused conventional message (`feat(scope): …`, `fix(scope): …`).
5. Push the feature branch and open a PR against `main` whose body is the
   AGENTS.md §28 report (what, why, files, backend assumptions, validation,
   visual/runtime verification, risks, next action). Never merge.
6. Tell the owner in Arabic, in 3–5 lines: PR link, what to check visually, and
   anything that needs their decision.
