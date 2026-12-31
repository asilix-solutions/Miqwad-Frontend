# Tow Truck (سطحة) — Known Issues and Open Problems

> Start here before any tow-truck task. Living document: update it in the same PR
> whenever a tow issue is found, fixed or re-scoped.
> Last verified against `origin/main` `934d1d7` on 2026-12-08 (source + offline
> scripts only; no live backend calls, no browser).

## 1. Where things stand

Module: `src/modules/tow-truck/` (~13.3k lines incl. 2.2k CSS, 1.5k i18n).
Routes: `/admin/tow-truck` → `intracity` (local, admin quotes price) and
`intercity` (between cities, fixed road price). Merged history:

| Date       | Commit / PR                           | What                                                                        |
| ---------- | ------------------------------------- | --------------------------------------------------------------------------- |
| 2026-10-11 | `87335d6` PR #81                      | Phase 1 ops center, Phase 2 UX, initial assignment (PUT)                    |
| 2026-10-13 | `32962a5` PR #82                      | Driver removal (DELETE), driver account activate/deactivate, messaging      |
| 2026-10-31 | `8040ddf`                             | Ops center restructure, admin reference data (cities/roads), shared UI      |
| 2026-11-01 | `ba29819`                             | R1 cancellation recovery                                                    |
| 2026-11-02 | `b9dd0d5`                             | F1/F2 operation conflicts                                                   |
| 2026-11-03 | `84af6b2`, `6a87baf` PR #83           | R2 driver reassignment + H1/H2 "safety gaps" (blocked local assignment)     |
| 2026-11-10 | `a62354b` PR #84                      | P4-R decision-first operational UX                                          |
| 2026-12-02 | `d93b7fe` (direct to main)            | Re-allow IntraCity first assignment                                         |
| 2026-12-02 | `cab9290` (direct to main)            | Allow driver removal in every assigned status (was Shipped-only)            |
| 2026-12-03 | `abf5b99`, `934d1d7` (direct to main) | Scope queue "session hold" to affected orders; let admin clear a stale lock |

Business flow (backend guide, see `TOW_TRUCK_BACKEND_GUIDE.md`):
customer creates order (InWaiting, price 0) → admin assigns driver + cost +
duration (payment Pending; driver can't see it yet) → customer pays (Paid, ZATCA
invoice) → driver sees it, `accept` → Shipped → `complete` → Received.
InterCity: price comes from the fixed `Road.cost`; admin assigns driver only.

## 2. Root cause pattern (why the سطحة kept breaking)

The module was built through many defensive increments by an agent instructed
to "fail closed" whenever the backend contract was not proven. Each increment
added guards, session journals and tests. Several guards blocked **legitimate**
operations (R2/H1 blocked _all_ IntraCity first assignments; removal was limited
to status 2 "Ready"; a session marker could trap an order forever). The December fixes
removed those guards **directly on main without updating the docs or the
regression scripts**, so docs and tests now describe behaviour the product no
longer has.

Rule going forward: backend is authoritative; frontend guards must map to a
documented backend rule or a real data-safety need, and every guard change
updates its test and this file in the same PR.

## 3. Open issues

### T-1 Regression scripts out of sync with main (HIGH — blocks safe changes)

`node scripts/check-tow-*.cjs` on `934d1d7`:

| Script                                                                                                                                                      | Result                           | Cause                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| check-tow-p4r-support, -cancellation, -driver-operations, -initial-assignment, -phase2a-navigation, -phase2c-corridor, -preview-continuity, -queue-redesign | PASS                             | —                                                                    |
| check-tow-truck-operational-recovery                                                                                                                        | FAIL                             | expects `r2LocalEligibilityUnverified` (removed by `d93b7fe`)        |
| check-tow-truck-preview-redesign                                                                                                                            | FAIL                             | same removed restriction                                             |
| check-tow-truck-reassignment-r2                                                                                                                             | FAIL                             | expects Shipped-only/blocked behaviour changed by Dec fixes          |
| check-tow-truck-intercity-operations                                                                                                                        | FAIL (already failing at PR #84) | expects `intercityMissingAgreedPrice`; code returns `null` → see T-2 |
| check-tow-truck-phase2-workspace                                                                                                                            | FAIL (already failing at PR #84) | stale structural assertions after P4-R restructure                   |
| check-tow-truck-phase2d3-intercity-workspace                                                                                                                | FAIL (already failing at PR #84) | expects `TowTruckInterCityHeader` inside workspace (moved by P4-R)   |

Action: one `chore/tow-tests-resync` PR — update assertions to the intended
current behaviour (after the product owner confirms T-2..T-5), delete assertions
for removed concepts, keep scripts runnable as a single command.

### T-2 InterCity assignment without an agreed price may be allowed (HIGH — verify)

The intercity script expects dispatch preflight to block an InterCity order
whose agreed price (`totalPrice` from `Road.cost`) is missing; current code
returns no block. Either the guard was intentionally dropped or it regressed in
P4-R. Diagnose `dispatchModel.ts` / InterCity dispatch section, confirm intended
rule with the product owner, then fix code or test.

### T-3 Docs describe blocked workflows that are now enabled (MEDIUM)

`TOW_TRUCK_R2_SAFETY_CORRECTIONS.md` still says all local first assignments are
blocked; `TOW_TRUCK_DRIVER_OPERATIONS.md` / R2 docs imply removal is status-limited.
`PROJECT_STATE.md` had no tow entry at all before 2026-12-08. Treat those files
as history; this file + code are current.

### T-4 Session journals / "hold" locks (MEDIUM — watch)

Assignment and driver-operation journals live in `sessionStorage`
(`miqwad:initial-assignment:<actor>:<orderId>`, driver-operation markers in
`lib/driverOperationGuards.ts`, `lib/cancellationJournal.ts`). They are per-tab
UX guards, not locks. `abf5b99` scoped the queue hold to affected orders and
added a "dismiss lock" action. Remaining risks: three different journal
mechanisms with different recovery rules; stale markers after an uncertain
response; no backend idempotency/ETag. Candidate for consolidation into one
small "pending operation" helper once behaviour is agreed.

### T-5 Eligibility rules not confirmed by backend (MEDIUM — product decision)

Confirmed by backend guide: initial assignment on unassigned InWaiting; paid
reassignment keeps payment and totals; DELETE clears driver + duration.
Still unconfirmed / decided ad-hoc in the frontend:

- removal while Shipped (driver en route) — now allowed by `cab9290`;
- re-assignment after removal on a quoted-but-unpaid order (does a new quote
  replace the old one? R2 assumed it must not);
- what cancellation (status 4) does to payment (refund is backend-owned).
  Ask the backend team for a written eligibility matrix (status × payment ×
  service type × action) and encode it in ONE place (`dispatchModel.ts`).

### T-6 No server-side IntraCity/InterCity filter (MEDIUM — backend)

`GET /api/Orders` has no `TowTruckServiceType` filter, so the UI filters the
loaded page (20) client-side: counts and pagination are distorted (see
`BACKEND_VERIFIED_FACTS.md` §10.4). Keep the visible notice; request the filter.

### T-7 No driver availability / realtime (LOW — backend)

`isActive` is account access, not online/available/busy. No GPS, no SignalR
for tow events in the admin UI yet (backend publishes `NewOrder`, `OrderPaid`,
`OrderShipped`, `OrderCompleted` on `/notificationHub`). Admin queue relies on
refresh. Candidate feature: subscribe to `NewOrder`/`OrderPaid` and invalidate.

### T-8 Complexity / maintainability (LOW — refactor later)

`towTruck.css` 2.2k lines (bespoke CSS instead of Tailwind tokens), `i18n.ts`
1.5k lines, many near-duplicate IntraCity/InterCity components. Do not refactor
inside a bug fix; plan a dedicated simplification after T-1..T-5 are settled.

### T-9 Browser / live QA never performed by agents (PROCESS)

Every tow increment reported "Browser QA BLOCKED BY ENVIRONMENT". Only the
product owner's manual checks exist. Use Claude Code on the owner's machine (or
the in-app browser) for rendered QA of 320/390/768/1280 widths in ar/en, and
a dedicated test order for live mutations with explicit approval.

### T-10 Order-status enum conflict (HIGH — ask backend)

Backend tow guide: 1 InWaiting, 2 Shipped, 3 Received, 4 Cancelled.
Swagger + shared source enum: 1 InWaiting, 2 Ready, 3 Shipped, 4 Received, 5 Canceled.
Tow code follows the source (cancel = 5; removal was limited to `statusCode === 2`
"Ready" until `cab9290`; initial assignment requires 1). If the guide is right,
"driver en route" orders show as "Ready" and cancelled ones as "Received".
Action: one live GET of a known Shipped/Cancelled tow order (or a written answer
from the backend team), then record the result in `BACKEND_VERIFIED_FACTS.md`.

### T-11 Driver removal left orders locked when status was not reset (HIGH — frontend fixed, backend open)

Seen live on order #20079 / driver #102 (2026-12-13): DELETE
`/api/Orders/{id}/tow-truck-driver` returned 200 and cleared the driver, but the
UI stayed on `opsAwaitingRead` ("server accepted… sending locked") and blocked
dispatch, because `reconcile()` required `statusCode === 1` after removal and
the paid/accepted order kept status 2/3.

- Frontend (`fix/tow-driver-removal-confirmation`): removal is complete when the
  driver is gone; if status is not InWaiting the admin sees
  no result box and no lock (owner asked to drop the box; dispatch shows
  `initialNeedsWaiting`); a payment change during
  removal is shown (`observed`) without locking; driver operations gained a
  "Clear lock & continue" action like assignment.
- Backend (open): DELETE should reset the order to InWaiting (1) when it clears
  the driver. Otherwise a new driver can never accept (accept requires Paid +
  InWaiting) and the frontend correctly refuses re-assignment
  (`initialNeedsWaiting`). Also confirm whether the new tow trip table
  (AcceptedAt/ArrivedAt/LoadedAt…, migration failures on test 2026-12-10)
  changes order-status meaning (see T-10).

### T-12 Order workspace redesigned from Figma (2026-12-13 — UI only, logic unchanged)

The order screen `/admin/tow-truck/:orderId` (IntraCity + InterCity) was
replaced by the designer's Figma flow «من العرض إلى اكتمال النقل»:
`TowTruckOrderWorkspace` (header, action column, details column),
`TowTruckOfferCard` («تجهيز العرض» / «متابعة الطلب»), `TowTruckDriverPickerDialog`,
`TowTruckDurationDialog`, `TowTruckDriverRemoval`, `TowTruckRouteMapDialog`,
`TowTruckOrderDetails`; stage mapping in `lib/orderJourney.ts`. 21 old components
(P4-R workspaces, dispatch, driver-operations section, decision evidence,
supporting sheet, InterCity sections, unknown-service fallback, two already-dead
files) and ~276 dead CSS rules were deleted.

- Hooks and libs (`useInitialAssignment`, `useDriverOperations`,
  `useTowTruckCancellation`, `dispatchModel`, `initialAssignment`,
  `driverOperations`, journals) are untouched; PR #103/#104 removal behaviour holds.
- «إرسال العرض للعميل» = the existing PUT (driver + cost + duration; InterCity
  driver only) after a fresh GET review and a confirmation dialog.
- Duration is composed as Arabic text (`formatDurationRange`, e.g. «من 1 إلى 2 ساعة»)
  because the backend stores free text shown to the customer.
- Not shown on purpose: «جارٍ التحقق من الدفع» (no backend signal), driver
  «متاح · متصل» (T-7: only `isActive` exists), order history log (no events API),
  driver account activate/deactivate (still in Admin → Users).
- Map: Google Maps via the existing `VITE_GOOGLE_MAPS_API_KEY` loader; road route
  needs the key to allow the Directions service, otherwise a dashed straight line
  - "Open in Google Maps" link (no key) is shown; no key → Leaflet/OSM fallback.
- Scripts: `check-tow-p4r-support` and `check-tow-truck-phase2d3-intercity-workspace`
  were deleted (their components no longer exist) and replaced by
  `check-tow-truck-order-workspace.cjs`; source paths in driver-operations,
  phase2-workspace and reassignment-r2 point to the new files. Baseline after the
  change: 8 PASS / 5 FAIL (same 5 logic failures as T-1; phase2d3 removed).
- Follow-up: ~120 i18n keys used only by the deleted components remain in
  `i18n.ts` (manual-edit rule); remove in a small chore PR.

### T-13 Orders list and quick preview restyled to match T-12 (2026-12-13 — UI only)

The queue `/admin/tow-truck{,/intracity,/intercity}` follows the Figma idea
«قائمة طلبات السطحات / 01» (node 10555-25835, owner: "take the idea, improve it"):
one `TowTruckQueueList` (table ≥ 860 px container, cards below) with columns
service · order/time · route & vehicle · status/amount · driver · next step · preview.
Row meaning comes from `lib/queuePresentation.ts` (`queueRowModel`) built on the
same `journeyStage` as the workspace, so list, preview and workspace agree.
The old advisory column («الإسناد متوقف — أهلية الإسناد المحلي غير مثبتة») was
removed: it contradicted the backend-authoritative rule (§2) and showed on every
new IntraCity order. `TowTruckTable`, `TowTruckMobileList`, `TowTruckInterCityTable`,
`TowTruckInterCityMobileList`, `TowTruckServiceIdentity`, `TowTruckStatusBadge` and
`previewLocations` were deleted with their CSS.

- The next step is a link into the workspace; no mutation runs from the list.
  Clicking anywhere else on a row/card also opens the workspace (owner, 2026-12-14);
  the eye button keeps the quick preview, Ctrl/⌘-click opens a new tab, and text
  selection does not navigate. Keyboard users keep the real link.
  Orders with a local operation still settling (assignment / removal / cancel
  journals) show «مراجعة الطلب».
- Quick preview (`TowTruckQuickPreviewDrawer`, same Radix focus/close contract):
  stage pill, «الإجراء التالي» card (orange frame only when action is required),
  facts list, restrictions, notes, «فتح الطلب». "Payment unknown" is not shown
  before an offer exists. InterCity shows city names, and the recorded address
  only when a city snapshot is missing.
- Not built: the Figma status chips with counts (بانتظار السائق / الدفع / التنفيذ /
  الأرشيف) and "كل المواعيد" — `GET /api/Orders` has no verified status filter or
  per-status counts; filtering one page client-side would mislead. Needs backend.
- Scripts: intercity-operations §14, preview-continuity and preview-redesign now
  target the new files; baseline unchanged (8 PASS / 5 FAIL, same first failures).

### T-14 Tow center polish: filters, copy, sidebar identity (2026-12-14)

Owner asked for a full polish of the tow center (list, messages, sidebar, theme).

- **Filters** (`lib/queueFilters.ts`, `components/TowTruckQueueFilters.tsx`): state
  lives in the URL (`trackNumber`, `range=today|7d|30d|custom`, `from`, `to`,
  `sort=oldest`) and is sent to `GET /api/Orders` only through verified params:
  `FilterBy=trackNumber`, `DateFilterBy=createdAt` + `FromDate`/`ToDate` (whole
  local days, inclusive), `SortDescending`. Changing a filter resets the page; an
  inverted custom range shows a message and is not sent. Sidebar workspace links
  carry the filters. Offline checks: `scripts/check-tow-truck-queue-filters.cjs`.
- **Still needs backend** (never filter one page client-side): `Status` (multi),
  `PaymentStatus`, "has driver" / `DriverId`, per-status counts, and search by
  customer name/phone. The Oct 2026 probe showed `Status`/`FilterBy=status` ignored.
- `DateFilterBy=createdAt` on Orders is accepted per `OrderFilters.tsx` notes, but
  boundary behaviour (time zone, inclusive end) is NOT live-verified.
- **Copy**: ~140 tow warnings/errors/validation strings rewritten in ar + en
  (shorter, say what happened and what to do, "النظام" instead of "الخادم", no
  "القراءة" jargon). Safety meaning kept (no resend on uncertain outcome, no
  attribution of observed state). Snapshot assertions in cancellation,
  driver-operations and initial-assignment scripts updated to the new wording;
  `cancelBlockedPaid` kept verbatim (backend parity) and `opsAvailability` still
  says availability is unknown. ~220 dead tow i18n keys remain (follow-up chore).
- **Structure**: the held-order logic moved from the page into
  `hooks/useHeldQueueOrders.ts` (read-only over the existing journals).
- **Visual**: sidebar uses the Figma towing pins and the same orange active state as
  the general admin nav; all four dashboard sidebars show the Miqwad logo
  (`src/shared/components/brand/MiqwadLogo.tsx`, blue variant of the finance PDF
  logo). Service identity is brand blue (orange only for actions); off-theme hex
  colours replaced by theme tokens; tow CSS tokens moved to `:root` so portalled
  dialogs share them. Loading uses a skeleton.
- **Dialogs and loading (owner review, same day)**: every tow dialog uses one
  surface (white, rounded-2xl, no dark border) and one footer (primary action first,
  full width, two columns from `sm`). Buttons no longer swap their label for a long
  progress sentence while a request runs: the shared `Button` gained an optional
  `loading` prop (spinner, same label and width, full colour, `aria-busy`,
  `aria-disabled` so focus is kept and clicks are ignored). The step text
  («جارٍ إرسال العرض…») is shown as a small `role="status"` line instead. The
  unsaved-draft banner became a leave dialog. The dark row focus frame was replaced
  by a light tint shown only for keyboard focus. Undefined colour shades
  (`warning-300/600/900`, `success-600`, `ink-600/800` …) were mapped to existing
  tokens; they were the reason some notices rendered unstyled. Copy shortened again
  (about 70 more keys) without changing safety meaning.
- **409 on `PUT /Orders/{id}/tow-truck-driver`**: the UI shows `assignmentConflict`
  for any 409 except the exact "driver busy" message; the real reason is in the
  backend `message`, which is never rendered. Backend ask: return reason codes
  (`ORDER_NOT_WAITING`, `DRIVER_ALREADY_ASSIGNED`, `ORDER_PAID`, `DRIVER_BUSY`) so
  each gets its own message.
- **Order times were 3 h behind (fixed)**: bare `createdAt` from the API is UTC but
  was read as local time, so a new request showed "3 hours ago" in UTC+3. Tow dates
  are now read as UTC and the date filters send UTC bounds for the user's local days.

### T-15 Backend error keys for driver assign/remove (2026-12-14)

- Backend shipped keyed errors for `PUT/DELETE /Orders/{id}/tow-truck-driver`
  (e.g. `Order.NotFound`, `TowTruckDriver.BusyWithWaitingOrder`,
  `Order.TowTruckDriverRemovalOrderClosed`). Each key now has its own short
  message (`ASSIGNMENT_KEY_MESSAGES` / `REMOVAL_KEY_MESSAGES` in
  `lib/assignmentFeedback.ts`); responses without a known key keep the old
  status mapping. Backend message text is still never rendered.
- `AppError.keys` is filled by `shared/lib/errorKeys.ts` from `code`, `errorCode`,
  `key`, `errors[]` (strings or `{code|key}` objects) or `errors` object keys.
  **Not live-verified**: which of these fields the backend actually uses. One real
  error response body is needed to confirm.
- The busy messages don't show the other order number: it is only inside the
  backend message text. Ask backend for a structured field (e.g. `otherOrderId`).
- T-11 (does DELETE reset the order to InWaiting?) is not covered by the list;
  removal reconcile stays tolerant of either status.
- `TowTruckDriver.Unavailable` means the driver is offline. The picker still
  shows account status only; no online flag is exposed to the frontend.

### T-16 Order status filter on the tow queue (2026-12-15)

- Backend confirmed (owner, 2026-12-14) that `GET /api/Orders?Status=<n>` filters
  by order status; an Oct 2026 probe had seen it ignored. The queue now has status
  tabs (all / InWaiting / Ready / Shipped / Received / Canceled) above the date and
  sort row. The value lives in the URL (`?status=Ready`) and is sent as `Status`
  via the shared enum helper (`orderStatusToNumber`), never a hardcoded number.
- Safety net: if any returned row has another status, the page shows a notice that
  the server ignored the filter (`statusFilterIgnored` in `lib/queueFilters.ts`).
- Not built: counts per status (no counts endpoint). **Not live-verified**: the
  backend actually applying `Status` on tow orders.
- `scripts/check-tow-truck-phase2c-corridor.cjs` no longer lists `status:` as an
  unsupported request param (backend confirmation + the ignore notice).
- 2026-12-15 fix: live test showed the filter ignored. Live Swagger names the
  params `Statuses` and `ServiceTypes` (arrays of the enum); the singular
  `Status`/`ServiceType` the frontend sent are ignored. Both renamed in
  `ordersApi.ts` (a scalar binds as a one-item array). This also means the
  IntraCity/InterCity pages were not filtered by the server either.

### T-17 Paid order cancel with fee + admin trip cancel (2026-12-21)

Source: backend System Update 2026-12-02 (owner-pasted) + live Swagger on the
test server (`CancelOrderDto.cancellationFee`, `CancelTripDto.cancelNote`).

- Paid orders are no longer blocked: the cancel dialog asks for a required fee
  (SAR, 0..total, 2 decimals; 0 = full refund) and shows the refund
  (`total - fee`). Unpaid orders send no body. Received (4) is blocked.
  Canceled + still Paid = a failed Tap refund → button «إعادة محاولة الاسترجاع»
  (server reuses the saved fee). Success needs Canceled AND not Paid.
  400/409 show the backend's localised message (`serverMessage`), never axios text.
- Admin «إلغاء الرحلة» (`PUT /trips/{id}/cancel`, note required ≤500) appears in
  the workspace header when `GET /trips/by-order/{id}` returns a trip that is not
  Accepted/Canceled. The trip cancel is idempotent, so re-sending is safe.
- 2026-12-22 owner decision: keep BOTH «إزالة السائق» (DELETE tow-truck-driver:
  change the driver; also cancels a started trip, no reason) and «إلغاء الرحلة»
  (stop a started trip with a recorded reason; order stays paid, back to Ready).
  They now sit together under «إجراءات السائق» in the follow-up card, each with a
  one-line hint of its effect; the trip button left the page header.
- Fee rules and payment facts: done in T-18.
- Checks: `check-tow-truck-cancellation.cjs` (paid/fee/received/retry cases),
  new `check-tow-truck-trip-cancel.cjs`. Not verified live or in a browser.

### T-18 Cancellation fee rules + payment facts (2026-12-22)

Source: backend docs `cancellation-fee-rules` / `tow-truck-orders` §6 (owner's
reference, 2026-12-22) + live Swagger. Owner approved via coordinator.

- Paid cancel: the fee field is optional. Empty sends no `cancellationFee` and
  the server applies the status rule; the dialog previews the rule («جاهزة للنقل»:
  10% = 25.00) and the refund. When the rules were read and the status has no
  active rule, empty is refused before sending (the backend would 400). Rules
  unknown (read failed / refund retry) → empty is allowed and the server decides.
  `resolveCancellationFee` + `submitOrderCancellation(…, feeRule)`.
- Admin editor «نسب رسوم الإلغاء»: button «رسوم الإلغاء» in the tow queue header
  (admin / super_admin only; the API is admin-only, so other roles never call it).
  One row per status 1/2/3: percentage + active switch + its own Save (PUT, then
  re-read). No delete in the UI: switching a rule off has the same effect.
- Follow-up card under the price: payment deadline and time left while awaiting
  payment, "window ended, cancelled automatically" once past; after a paid
  cancellation the fee kept and the amount refunded. Both only when the GET
  order body carries `paymentExpiresAt` / `cancellationFee` (not in the Swagger
  GET DTOs yet — unconfirmed).
- Checks: new `check-tow-truck-cancel-fee-rules.cjs`; `check-tow-truck-cancellation.cjs`
  empty-fee cases updated (empty is no longer invalid by itself);
  `check-tow-truck-preview-continuity.cjs` stubs the new admin-only hook.
  Screens checked in a local browser with stubbed API responses (ar/en, mobile);
  not verified against the live API.

- 2026-12-27: the active switch thumb sat 13px outside its track in Arabic. Cause was
  the shared `src/components/ui/switch.tsx` (physical `translate-x` in RTL), so the fix
  is there and covers every switch in the dashboards. Measured in a local browser,
  ar/en, both sizes.

- 2026-12-31 (owner request): the rates are a platform setting, so editing moved to
  `/admin/settings?tab=cancellationFees` (`TowTruckFeeRulesEditor`). «رسوم الإلغاء» in the
  tow center is now read-only, with «تعديل النسب» opening that tab. Same endpoints, same
  per-row Save. Also fixed: a failed re-read no longer hides rates already on screen.

### T-19 Route map: one Google map per order (2026-12-24)

- Every opening of the map dialog created a new Google map and a new Directions request,
  both billable. `lib/routeMapSession.ts` keeps one map per origin/destination while the
  order page is open; a failed route is retried on the next opening, on the same map.
- The Google script loads on the first opening, not with the order page.
- `check-tow-truck-order-workspace.cjs`: the two loader assertions now expect the
  `enabled` flag and the session; behaviour is covered by `check-google-maps-usage.cjs`.
- Open: the corridor explorer calls `/api/Roads/available`, which the backend no longer
  has (404). See BACKEND_VERIFIED_FACTS §31.

## 4. Before you touch the tow module

1. `git fetch` and work from latest `origin/main`; read §3 above.
2. Run all `scripts/check-tow*.cjs`; compare with the table in T-1.
3. Identify which action (assign / reassign / remove / cancel / account) and
   which service type (IntraCity / InterCity) you affect.
4. Change eligibility only in the shared decision functions; keep UI, preflight
   and submit using the same predicate.
5. Update tests + this file; open a PR. No merge, no live writes without approval.
