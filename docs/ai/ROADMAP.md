# ROADMAP / Backlog — Maqwad Frontend

> Ordered by priority. The product owner re-orders; agents add items they
> discover (with a one-line reason) and tick items in the PR that finishes them.
> Item IDs are stable so threads and PRs can refer to them.

## Now — Tow Truck (سطحة) stabilisation

| ID    | Task                                                                                                                            | Type                             | Depends on |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---------- |
| TOW-1 | Confirm order-status enum with backend (1..4 guide vs 1..5 Swagger/source) and record it                                        | backend question + read-only GET | —          |
| TOW-2 | Get a written eligibility matrix (status × payment × IntraCity/InterCity × assign/reassign/remove/cancel) from the backend team | backend question                 | —          |
| TOW-3 | Diagnose InterCity "missing agreed price" guard (known issue T-2); fix code or test                                             | fix                              | TOW-2      |
| TOW-4 | Resync the 6 failing `scripts/check-tow*.cjs` with intended behaviour; one command runs them all                                | chore                            | TOW-1..3   |
| TOW-5 | Mark superseded tow docs (R2 safety, driver operations) as historical; keep KNOWN_ISSUES current                                | docs                             | TOW-4      |
| TOW-6 | Rendered QA of the ops center (ar/en, 390/768/1280) on the owner's machine; log defects as T-items                              | QA                               | —          |
| TOW-7 | Consolidate the three sessionStorage journals into one pending-operation helper with one recovery rule                          | refactor                         | TOW-4      |

## Next

| ID     | Task                                                                                                      | Notes                                       |
| ------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| TOW-8  | Realtime admin queue: subscribe to `NewOrder` / `OrderPaid` on `/notificationHub`, invalidate tow queries | backend events documented, not yet verified |
| TOW-9  | Server-side IntraCity/InterCity filter once backend ships `TowTruckServiceType` on `GET /api/Orders`      | backend dependency (T-6)                    |
| UX-1   | Remaining designer UI/UX notes on provider dashboards (Scrap, Workshop, Dealer)                           | collect list from designer                  |
| ADM-1  | Admin shell mobile behaviour (fixed 260px sidebar)                                                        | noted in PROJECT_STATE                      |
| ADM-2  | Admin Coupons / Dealer Balances: controlled live mutation verification                                    | needs approval + test data                  |
| CHAT-1 | Chat voice/attachments: browser QA (mic permission, playback, mobile)                                     | pending since 2026-10-07                    |

## Later

- TOW-10 Simplify the tow module (2.2k-line CSS → tokens/Tailwind, merge near-duplicate IntraCity/InterCity components).
- REPO-1 Archive root-level historical handover/audit files into `docs/archive/` (needs owner OK).
- REPO-2 Add a minimal CI workflow (typecheck + build + tow scripts) on PRs; currently only a Discord notifier exists.
- REPO-3 Lint/format baseline burn-down (106 errors, UTF-16 `swagger.json`).
- Backend-blocked: subscription plan `billingCycle` meaning; per-user persisted notifications; provider subscriptions stage 3; driver availability/GPS.

## Done recently (for context)

Tow ops center + assignment/removal/reassignment/cancellation (Oct–Dec 2026) ·
provider dashboard live data + add-part/product redesign with SAR symbol ·
admin reference data (cities, roads, brands/models) · conversations multimedia ·
coupons, invoices, dealer balances, advertisements, subscriptions live.
