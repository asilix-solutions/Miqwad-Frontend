# CLAUDE.md — Maqwad (مقود) Frontend

Read this file fully at the start of every session. It is short on purpose; the
detailed engineering contract is `AGENTS.md` (imported below) and the live state
is in `docs/ai/`.

@AGENTS.md

---

## 1. What this project is

Maqwad (مقود / Miqwad) is a Saudi car-services platform. This repository is the
**web frontend** (dashboards only), Arabic-first / RTL with English support.
The backend is a separate .NET API (test service: `https://miqwad-test.runasp.net`,
Swagger at `/swagger/index.html`). Mobile apps (customer, tow-truck driver) are
Flutter and live elsewhere.

Dashboards in this repo:

| Area                                              | Route root                                    | Users (roleId)                     |
| ------------------------------------------------- | --------------------------------------------- | ---------------------------------- |
| Super Admin                                       | `/admin`                                      | Admin (1)                          |
| Tow Truck Operations Center (مركز عمليات السطحات) | `/admin/tow-truck` (`intracity`, `intercity`) | Admin (1), dispatching drivers (5) |
| Dealer (تاجر — new parts)                         | `/provider/dealer`                            | Dealer (2)                         |
| Workshop (ورشة)                                   | `/provider/workshop`                          | WorkshopOwner (3)                  |
| Scrap (تشليح — used parts)                        | `/provider/scrap`                             | SalvageSpecialist (4)              |
| Customer web (limited)                            | `/app`                                        | Customer (6)                       |

A separate repo `asilix-solutions/Miqwad_LandingPage` (Next.js, deployed on
Render) holds the marketing landing page and the `.well-known` app-link files.

## 2. Where the truth lives

Precedence (from AGENTS.md §2): repository → verified live backend →
`docs/ai/PROJECT_STATE.md` → `docs/ai/BACKEND_VERIFIED_FACTS.md` → other docs →
historical handovers → assumptions.

| Need                                | Read                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| Current state, open work, baselines | `docs/ai/PROJECT_STATE.md` (top section is current)                            |
| Backlog / what's next               | `docs/ai/ROADMAP.md`                                                           |
| Backend quirks already proven       | `docs/ai/BACKEND_VERIFIED_FACTS.md`                                            |
| Tow truck (سطحة) — start here       | `docs/ai/TOW_TRUCK_KNOWN_ISSUES.md`, then `docs/ai/TOW_TRUCK_BACKEND_GUIDE.md` |
| Tow truck history per phase         | `docs/ai/TOW_TRUCK_*.md` (historical records, may be superseded)               |
| Admin feature gating                | `docs/ai/ADMIN_FEATURE_AVAILABILITY.md`                                        |

Root-level `HandOver.md`, `Hand_over.md`, `HANDOVER_*.md`, `Fixed.md`,
`walkthrough.md`, `*_audit*.md`, `*_report.md` are **historical** (mock-era,
pre-September 2026). Never build on them without checking the code.

## 3. Commands

```bash
npm ci                    # install (Node 22)
npm run dev               # Vite dev server
npm run typecheck         # tsc -b --noEmit  — must pass
npm run build             # tsc -b && vite build — must pass (large-chunk warning is baseline)
npm run lint              # BASELINE FAILS: ~106 errors / 24 warnings. Compare, add zero new ones.
npm run format:check      # BASELINE FAILS (UTF-16 swagger.json etc). Check only touched files.
npx eslint <files>        # focused lint for changed files
npx prettier --check <files>
node scripts/check-<name>.cjs   # offline regression scripts (no test runner exists)
```

Run every tow-truck regression script: `for f in scripts/check-tow*.cjs; do node "$f" || echo "FAIL $f"; done`
Known baseline failures are listed in `docs/ai/TOW_TRUCK_KNOWN_ISSUES.md` — don't
report them as new, don't "fix" a test by deleting its assertion.

## 4. How we work with Claude (operating model)

- The human (product owner) **supervises and approves**; Claude diagnoses,
  implements, validates and opens PRs. No more patch files passed by hand.
- **One task = one branch = one PR**, branched from the latest `origin/main`
  (main is the integration baseline since 2026-09-29; `Develop/Test/Stage` are
  not the baseline). Names: `feat/…`, `fix/…`, `chore/…`, `refactor/…`.
- **Never merge, never push to `main`/`Develop`/`Test`/`Stage`.** The human merges.
- Flow for any non-trivial task:
  1. **Diagnose (read-only)** — files, data flow, backend contract, risks. Present
     the plan; for sensitive areas (§5) wait for approval before editing.
  2. **Implement** the smallest coherent change.
  3. **Validate** — typecheck, build, focused lint/format, relevant `scripts/check-*.cjs`;
     show real output. Say plainly what could not be verified (browser, live API).
  4. **Update docs** — `docs/ai/PROJECT_STATE.md` (current section) and, if a
     backend fact was proven, `BACKEND_VERIFIED_FACTS.md`. Tow work also updates
     `TOW_TRUCK_KNOWN_ISSUES.md`.
  5. **Open a PR** with the AGENTS.md §28 report as the description.
- Live backend: GET probes are fine with a token the human provides for the
  session. **Any live POST/PUT/PATCH/DELETE needs explicit human approval** and a
  test order. Never commit tokens; probe output goes in `./scratchpad/` (git-ignored).
- When a task is unclear, ask one focused question instead of guessing product
  behaviour. Reply to the human in Arabic; code, commits and docs in English.

## 5. Sensitive zones — explain before editing

- Auth, guards and routing: `src/modules/auth/**`, `*Guard*.tsx`, `src/app/router.tsx`,
  `src/shared/lib/axios.ts` (interceptors/refresh/replay), mock-mode config.
- `src/app/i18n.ts` — edit by hand only (no sed/regex scripts); keep `ar` and `en`
  trees in parity. Module i18n files (e.g. `src/modules/tow-truck/i18n.ts`) same rule.
- Shared Orders/Users transport and query keys: `src/modules/orders/api/**`,
  `src/modules/orders/hooks/**`, `src/modules/admin/api/adminApi.ts` — used by
  every order type; a change here can break Dealer/Scrap/Workshop/Admin.
- Tow-truck mutation flows (assign / reassign / remove / cancel / account
  activate-deactivate): `src/modules/tow-truck/lib/{initialAssignment,driverOperations,driverOperationGuards,dispatchModel,reassignment,cancellationModel,cancellationJournal}.ts`
  and their hooks. These handle money and real dispatch — see §6.
- `src/shared/lib/confirmedMutation.ts`, payment/financial display, invoices.
- `.env*` files: never print or commit values.
- `AuthLayout.tsx` brand visuals (MaqwadLogo SVG, radial overlay, `#043168` aside).

## 6. Tow truck (سطحة) rules of thumb

The tow module (`src/modules/tow-truck`, ~13k lines) was built in many
defensive increments. Before touching it read `docs/ai/TOW_TRUCK_KNOWN_ISSUES.md`.

- The backend is authoritative for eligibility. The frontend must not invent
  blocks that the backend contract does not require (this caused the IntraCity
  first-assignment and removal-by-status outages fixed on 2026-12-02), and must
  not show success before the server confirms (no optimistic money/driver state).
- Order status in source + Swagger: 1 InWaiting, 2 Ready, 3 Shipped, 4 Received,
  5 Canceled (`src/modules/orders/lib/orderEnums.ts`). The backend tow guide
  lists a different 1..4 set — unresolved, see known issue T-10; never hardcode
  a status number outside the shared enum helpers.
  Payment: 1 Pending, 2 Paid, 3 Failed, 4 Refunded. Service type: 1 IntraCity,
  2 InterCity. Driver role = 5. Account `isActive` ≠ online/available.
- One mutation at a time per order; no automatic retries of PUT/DELETE; reconcile
  uncertain outcomes by GET. Session journals (sessionStorage) are a UX guard, not
  a distributed lock — they must never permanently trap an order.
- When you relax or add a guard, update the matching `scripts/check-tow-*.cjs`
  assertions in the same PR and say why.

## 7. Code conventions (summary — AGENTS.md wins on conflict)

React 19 + TS strict + Vite + React Router 7. TanStack Query = server state;
Redux Toolkit = real global state only. RHF + Zod. Radix + CVA + Tailwind v4
(`@theme` tokens in `src/styles/globals.css`). lucide-react icons. i18next.

- Modules: `src/modules/<feature>/{api,components,hooks,lib,pages,schemas,store,types.ts}`;
  shared only when truly cross-domain (`src/shared/`, provider UI in `src/shared/provider-ui/`).
- Aliases `@/`, `@modules/`, `@shared/`, `@app/`. Named exports. No `any`.
- RTL logical utilities only (`ps/pe/ms/me/start/end`), never `pl/pr/ml/mr`.
- No hardcoded user-facing strings; ar + en together. Radix Select never `value=""`.
- Query hooks are silent; toasts live in components. Mutations invalidate the right keys.
- Raw API → adapter → domain shape → UI. Backend quirks stay in adapters.
- Admin = dense/administrative. Provider = airy, warm, polished. Brand orange
  `#F45E2B` is for actions, brand blue `#043168`. Fonts: IBM Plex Sans Arabic, Tajawal.
- SAR amounts: use `SaudiRiyalIcon` (`src/shared/components/icons/`) /
  `ProviderCurrencyInput`; never a dollar icon.

## 8. Definition of done (short)

Typecheck + build pass · no new lint diagnostics in touched files · relevant
check scripts pass (or baseline failures explained) · states (loading/empty/error)
handled · ar + en strings · RTL + mobile considered · docs updated · PR opened ·
anything unverified (browser, live API) stated explicitly.
