---
description: Read-only diagnosis of a Maqwad task before any edit (AGENTS.md §3 / §26)
argument-hint: <task description>
---

READ-ONLY. Do not edit files, create branches, commit, or call any backend write.

Task: $ARGUMENTS

1. `git fetch origin` and confirm you are looking at the latest `origin/main`
   (report the SHA). Note uncommitted changes if any.
2. Read CLAUDE.md §5–6 and the docs relevant to the area (`docs/ai/PROJECT_STATE.md`,
   `BACKEND_VERIFIED_FACTS.md`; for tow: `TOW_TRUCK_KNOWN_ISSUES.md` + `TOW_TRUCK_BACKEND_GUIDE.md`).
3. Locate the real files, data flow (API → adapter → hook → component) and the
   backend contract. Mark each claim as VERIFIED IN CODE / VERIFIED LIVE /
   DOCUMENTED ONLY / UNKNOWN.
4. Classify: focused fix · incremental change · structural redesign · cleanup ·
   backend-blocked.
5. For UI work include the Design Decision Gate (AGENTS.md §26).
6. Propose the smallest coherent plan: files to change, risks, tests/scripts to
   run or update, what can't be verified here.

Reply to the owner in Arabic, short: the finding, the plan, and the one decision
you need from them (if any). Then stop and wait for approval.
