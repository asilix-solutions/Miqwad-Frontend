# PROJECT_STATE.md — Maqwad (مقود) Frontend

> Operational snapshot; repository history and verified runtime behavior take precedence.
> Engineering rules: `/AGENTS.md`. Backend evidence: `BACKEND_VERIFIED_FACTS.md`.

## Current work — Dealer notice for a missing Miqwad rate, 2026-12-31

- The dashboard alert (PR #99) never appeared and the profile showed 0%: the rate was read
  from the finance summary, which sends `0` when no rate is set (facts §4.3). It now comes
  from the dealer's own `/CommercialRates/dealer/{id}` record, where no rate is `null`.
- Dealers get a short notice without a button; the admin alert is unchanged. The existing
  "no rate = no products" rule on the dealer's products page now takes effect too.

## Current work — Tow cancellation fee rates edited in Settings, 2026-12-31

- New Settings tab «رسوم الإلغاء» holds the rate editor (T-18). The tow center dialog is
  read-only and its «تعديل النسب» button opens that tab.
- The tab is outside the settings form: it has its own endpoint, saves per status, and works
  when `/system-settings` cannot be read. Leaving with unsaved edits in either warns once.
- Checks: `check-tow-truck-cancel-fee-rules.cjs` (10); browser run with a mocked API
  (ar/en, phone). No live save was made.

## Current work — Settings texts in a visual editor, 2026-12-31

- Owner feedback on PR #181: admins must never see HTML. Privacy, terms and website
  conditions now use a Word-like editor (Tiptap 3, MIT, loaded only with this page).
- `settings/lib/legalHtml.ts` converts stored HTML and back; `{{…}}` placeholders show as
  blue words with their current value. `<section id>`, link classes and list markup are kept.
- An untouched text is never rewritten. A page with unsupported markup (e.g. tables) shows
  a note that editing will simplify it.
- Checks: `check-system-settings.cjs` (13); browser run with the live privacy policy: opening
  is clean, and a one-word edit changes only that word. No live save was made.

## Current work — Admin «الإعدادات» connected, 2026-12-31

- `/admin/settings` now runs on `/api/system-settings` (fact §34): platform names, logo,
  support email, and the privacy, terms and website-conditions texts in both languages.
- Fields without an API were removed with their mock: support phone, social links,
  currency, language, timezone and feature flags.
- The PUT clears any text left out, so a save re-reads the settings, applies only the
  edited texts and sends all nine. Nothing is sent if that read fails.
- Checks: `check-system-settings.cjs` (9); browser run with a mocked API (ar/en, phone).
  Not run against the live API: no admin token, and a save changes public texts.

## Current work — Discount amount field unit, 2026-12-28

- Dealer create/edit discount dialog showed a percent icon on a fixed-SAR amount.
  The field now uses `ProviderCurrencyInput` (riyal sign, «ر.س» / SAR).
  Validation and the request payload are unchanged.

## Current work — Subscription page re-check against backend docs v2.0.0, 2026-12-28

- Owner asked whether workshop/scrap «الاشتراك» (PR #120) is wired correctly.
  Checked against Swagger 2026-12-27 and docs v2.0.0 «Subscriptions»: same
  endpoints and DTOs; providers may read `/active`, `/user/{id}`, plans
  (confirmed live by owner screenshots); "check endDate, not status" already
  how the page works; checkout returns 400 for workshops/scrap (known backend
  gap) → no buy button is still correct.
- Gap fixed: salvage specialists need a PAID subscription (has `invoiceId`) to be
  listed, quote and chat; an admin-granted one is active but unlocks none of it.
  Scrap page now shows a warning note on an active subscription without invoice.
  `ProviderSubscriptionView` takes `providerKind`.
- Plan names containing "(…)" broke the "last subscription ended" sentence →
  name now quoted with «».

## Current work — Product save with images on slow connections, 2026-12-22 (applied 2026-12-28)

- Owner report: adding a product with an image never finished; the browser
  aborted every POST. Likely cause: the client's default 20 s limit (the request
  timings were not visible, so this is inferred). Seen again 2026-12-28 on the
  deployed site: a ~4 MB PUT with two new photos ended as `NS_BINDING_ABORTED`
  with no response, and the dialog showed "save not confirmed".
- Create/update of an offering (dealer + scrap) now waits up to 3 minutes. Photos
  above 400 KB are shrunk first (longest side 1600, JPEG, white background), and
  the save button shows the upload percentage.
- Checks: `check-provider-service-save.cjs` (15); browser run against a local
  stand-in server with a throttled upload and a 22 s reply. No live save was made.
- Other image uploads (brands, ads, profile, attachments) still use the 20 s limit.

## Current work — Admin «إدارة المسميات» (names tree), 2026-12-28

- New section `/admin/names` (`src/modules/service-names`), Figma design 1 adopted by the
  owner: one tree per type (dealer, workshop, salvage) plus «عامة لكل الأنواع», details
  beside it with parent, branches and the providers using the name. Wording is «النوع»,
  not «الدور»; there is no "add type". Type never changes here (owner rule); moves are
  within one type, by drag or from the edit dialog, with undo.
- Includes the add fix for every admin add dialog: `POST /Services` now needs
  `serviceNames[]` (fact §7.3). Taxonomy and «منتجات التجار» share it.
- The list has no user count per name, so rows show «مستخدم» and the details show the
  count and names (fact §30.1).
- «التصنيفات والخدمات» and «منتجات التجار» stay until management and the team approve the
  new section. In «منتجات التجار» the backend refuses changing the type of a name in use.
- Checks: `check-service-names.cjs` (14); browser run with a mocked API (ar/en, desktop,
  phone, drag, keyboard). Not run against the live API.

## Current work — Dealer removes product images in the edit dialog, 2026-12-28

- Backend added `DELETE /api/provider-services/{id}/attachments/{attachmentId}` (fact §33).
  In the dealer product edit dialog each existing image now has a remove button: it is
  marked «ستُحذف» (dimmed, red dashed border, undo button) and removed only on Save;
  Cancel keeps every image. The count badge shows how many images remain.
- Save order: removals first (the backend caps an offering at 10 images), then the PUT.
  A 404 on removal counts as removed. If a removal fails, nothing else is saved, the list
  is refetched and the dealer is told to reopen and retry. No automatic retries.
- Shared `ProviderServiceImagesPicker` gains optional props; scrap's form still shows its
  existing images read-only (same endpoint would work for it).
- Checked in a local browser with a mocked API (ar/en, desktop/mobile, success and a
  failed removal). The endpoint itself was live-probed; the dialog was not run live.

## Current work — Dealer product delete refused by the backend (409), 2026-12-27

- Backend v2.0.0: `DELETE /api/provider-services/{id}` returns 409 with a message when an
  order, invoice or discount uses the product. `DeleteProductDialog` now switches to a
  "can't delete" state that shows that message, explains the two cases (order/invoice:
  never; discount: remove it from the discount first) and links to Discounts, instead of
  a generic failure toast. The confirm step also states the rule up front.
- Checked in a local browser with a mocked 409 (ar/en, desktop/mobile). The real 409 was
  not triggered live (needs a product used by an order or discount). Scrap's
  `DeletePartDialog` uses the same endpoint and is not changed yet.
- Removing a single product image is still unsupported by the backend (fact §33).

## Current work — Switch thumb outside its track in RTL, 2026-12-27

- Shared `Switch` moved its thumb with a physical `translate-x`, so in Arabic an "on"
  switch pushed it 13px (9px for `sm`) past the track (seen in the tow cancellation fees
  dialog). It now uses a logical margin: "on" is the inline end in both directions.
  Switches with an explicit `dir="ltr"` keep their current look.
- Measured in a local browser with a mocked API (ar/en, desktop/mobile, both sizes).

## Current work — Admin «منتجات التجار», 2026-12-23 (merged as PR #149)

- `/admin/dealer-products` (`src/modules/dealer-products`): product names in two columns,
  general (type 7) and dealers only (type 2), moved by drag and drop (`@dnd-kit`) or
  buttons, with undo. Check: `check-dealer-products.cjs`. No live move confirmed yet.

## Current work — Google Maps loader race, add-city dialog, 2026-12-24

- Symptom: "search box failed" notice + empty map in add-city, and an empty tow route map.
  Cause: with `loading=async` the script `load` event fires before `google.maps` is
  usable, and the loader reported "ready". It now waits for Google's `callback` and
  reports an error (OpenStreetMap fallback) if the API is incomplete. Loading the script
  on first opening (PR #150) had exposed the same race in the tow map.
- The Google search box gets a fixed height (it grew to ~700px) and no longer empties the
  notice / selected-city card that replaces it.
- Checked in a browser with the real Google script and the project key: Google still
  refuses the domain, so add-city shows the authorization notice and the OSM map; the
  key's allowed referrers are the owner's step. `googlePlaceId` is required by the API,
  so a city cannot be saved without the Google search. Authorized state: fake script only.
- `/api/Cities` is back (GET, POST, GET/PUT/DELETE by id in live Swagger, 13:00 UTC).

## Current work — Admin dashboard wired to the live sections, 2026-12-27

- `/admin/dashboard` had kept its mock-only figures hidden while the sections went live.
  Now: users / customers / providers (`GET /Dashboard/admin`), this month's net profit and
  a 6-month trend (`/Incomes`, one request per month: the API has no series), "needs
  follow-up" counts (waiting parts and tow orders, unpaid dealer sales, stock), latest
  orders, and quick access to every live section. Every widget links to its section.
- Quick access and the sidebar share `admin/config/adminNavigation.ts`; "coming soon"
  sections are left out. `/admin/orders?type=<OrderType>` opens the list filtered.
- A figure the server did not confirm (ignored filter or period) shows an error, not a number.
- The mock `/admin/dashboard/stats` handler is removed. No API for: pending approvals,
  user growth, month-over-month change.
- Checks: `check-admin-dashboard.cjs` (7); Playwright with mocked responses (ar, en,
  mobile, failures). Not run on live data: needs an admin login.

## Current work — Google Maps: request only what is shown, 2026-12-24

- Google bills each `new Map`, each Directions request and Places usage. Tow order page:
  the script now loads on the first map opening (was: every order page), and one map +
  route per order is reused across openings (`tow-truck/lib/routeMapSession.ts`).
- Add-city dialog: typing in other fields no longer rebuilds the Google search box (it
  also lost the typed text), and saving no longer creates new maps.
- Checks: `check-google-maps-usage.cjs` (6); before/after counts in a local browser with
  a fake Google script (3 openings: 3 maps + 3 routes → 1 + 1). Not run against real Google.
- Open: Google rejects the current key on `miqwad-frontend.onrender.com`
  (`RefererNotAllowedMapError`, tested 2026-12-24), so the live site uses the
  OpenStreetMap fallback. The key is committed in a public repo; owner to replace it.
- Open (backend): no `/api/Cities` and no `/api/Roads/available`, see
  BACKEND_VERIFIED_FACTS §31.

## Current work — Product save: real failure reasons, no false "saved", 2026-12-22

- Dealer product and scrap part forms show the backend's own reason inside the
  dialog (was a generic toast). No response / 5xx reads "not confirmed" and the
  list is refetched, since the save may have been applied.
- Editing a dealer product: emptying brands, models or years is blocked with a
  notice and a one-click restore, because the PUT keeps omitted lists
  (BACKEND_VERIFIED_FACTS §27). Remove `lib/fitmentClearing.ts` once the backend
  documents how to clear a list.
- Checks: `check-provider-service-save.cjs` (13); Playwright with mocked responses.
  No live save was made. Still open: decimal prices, removing existing images.

## Current work — Dealer stepper: prominent "return to review" + remembered duplicates, 2026-12-22

- Owner ask: until the backend has an availability check, do everything the
  frontend can; make "Save and return to review" prominent.
- Once the review was reached, other steps lead with a full-width primary
  «حفظ والرجوع للمراجعة» (form submit / Enter); Back and Next become secondary
  (Next hidden on the last step before review). `useDealerWizard.next` = primary
  forward action; `nextStep` = strictly one step forward.
- Values the server rejected with 409 (email, phone, CR, VAT, company name) are
  remembered for the session; typing one again shows the conflict immediately
  on its step (email case-insensitive). Not a real availability check: a never-
  submitted duplicate still surfaces only at submit.
- Checks: `check-dealer-registration.cjs`, `check-admin-add-dealer.cjs`; browser
  run with mocked 409 (signup page only; admin page needs login).

## Current work — Admin invoices split: dealers / general, 2026-12-22

- `/admin/invoices` has two sections: «فواتير التجار» (the dealer is the seller:
  `isSelfBilled`, or `sellerId` is a dealer; filterable by dealer) and
  «الفواتير العامة» (everything else). Owner decision: a customer's invoice for a
  dealer's product stays in general, because Miqwad is its seller.
- Picking a dealer sends `FilterBy=sellerId`; picking a buyer (general section)
  sends `FilterBy=buyerId`. Buyer rows sold by a dealer are left to the dealers section.
- The sections, their counts and the picker options still read the whole register
  (100 per page, 4 at a time, latest 10,000) plus `/api/suppliers`: the API takes
  one filter field and has none for "any dealer". Needs a backend filter for that.
- Checks: `check-admin-invoice-groups.cjs` (10); Playwright with mocked responses.
  The page itself was not run on live data.

## Current work — Redirect to login after signup, 2026-12-22

- Cause: signup ended on the email-OTP step, which called
  `/api/auth/verify-email-otp`; the backend removed it (404), so nobody reached
  `/login`. Now uses `/auth/register/dealer/verify` (BACKEND_VERIFIED_FACTS §2.4).
- Dealer: wizard → OTP → `/login` with the email prefilled. Resend works (60 s
  cooldown) and the OTP step has a link to sign in.
- Workshop/scrap: straight to `/login` with the email prefilled (no OTP step).
- `/login`: an "email is not verified" rejection opens the same OTP step. It
  matches the English message text only (`isEmailNotVerifiedError`).
- Checks: `check-dealer-registration.cjs`; Playwright with mocked responses for
  all three types. Not verified live: a real signup (needs a POST), and whether
  workshop/scrap accounts can sign in without verification.

## Current work — Finance filters: plural `Statuses` / `Types`, 2026-12-21

- Backend list-filter update (2026-12-14): finance endpoints renamed `status` →
  `Statuses` and `type` → `Types` (arrays, repeated keys). The web still sent the
  old names, so dealer/admin sales, summary, trend, top products, CSV export and
  transactions came back UNFILTERED on the test server.
- `dealerFinanceApi` now sends `Statuses` / `Types` with
  `paramsSerializer: { indexes: null }`; `financeMultiFilter.ts` no longer fans
  out one request per value — the server's totals, paging and ranking are used.
  Exports (PDF) still read every page, capped at 10,000 rows.
- Checks: `check-dealer-finance.cjs` (30). Not verified live (needs a token).

## Current work — Dealer products: brand / model / year fitment, 2026-12-21

- Owner ask (handwritten note, task 1): dealer product add/edit must capture
  Brand, Model and manufacture year so the mobile app can show them; existing
  products must be completable too.
- Contract (Swagger 2026-12-21): `POST/PUT /api/provider-services` multipart now
  accepts `BrandIds[]`, `ModelIds[]`, `Years[]`; the response DTO returns
  `brands[] {id,name}`, `models[] {id,name,brandId}`, `years[]`. Catalog source:
  `GET /api/public/brands` (public, brands with embedded models, 40/296 live).
- UI: new shared `ProviderServiceFitmentFields` (brand logo grid → per-brand model
  chips, no chip = all models; year from/to range expanded to `Years[]`) in the
  dealer `ProductFormDialog` as section «السيارات المتوافقة». Cards/list/detail show
  a fitment line or an amber "not set" nudge; the products page has a
  «N منتج بدون سيارات متوافقة» filter chip to complete old products one by one
  (no bulk endpoint exists). Free-text `IsCompatibleWith` kept as «تفاصيل توافق إضافية».
- Not verified live: PUT that sends NO `BrandIds` (user removed all brands) —
  unknown whether the backend clears or keeps the old list; and whether the
  mobile app reads exactly these fields. Scrap parts use the same shared schema
  but the fields are not wired into the scrap form yet.

## Current work — Tow: paid order cancel with fee + admin trip cancel, 2026-12-21

- Backend System Update 2026-12-02 applied to the admin ops center (see
  `TOW_TRUCK_KNOWN_ISSUES.md` T-17): paid orders cancellable with a required fee
  and refund preview; failed-refund retry; Received blocked; new «إلغاء الرحلة»
  dialog with a required note (`api/tripsApi.ts`, `TowTruckCancelTripDialog`).
- Mobile-only parts of that update (strict trip steps, payment countdown, late
  payment refund) are not web work.
- Not verified live (needs a test order + owner approval for writes) or in a browser.

## Current work — Admin Revenues on `/api/Incomes`, 2026-12-22

- `/admin/revenues` called `/admin/revenues`, which the backend never had, so
  production showed "coming soon". It now reads `GET /api/Incomes`
  (BACKEND_VERIFIED_FACTS §29) and is `LIVE` in `featureCapabilities.ts`.
- The endpoint returns ONE TOTAL PER CATEGORY, not records (backend docs, read
  after the first version was merged as PR #135). Follow-up change: rows show the
  category name and its source, a category filter (`?type=`) was added, paging was
  removed, and `DateFilterBy` is no longer sent (not a documented filter; unknown
  fields answer 400).
- UI: one filter card (period: all / today / this month / last month / this year /
  custom; categories, multi-select; clear), applied at once and kept in the URL; the server's
  three totals, one row per category (cards on phones). Code: `src/modules/revenues/`.
- If the response does not echo the requested period, the page shows a warning.
- The dashboard's `monthlyRevenue` card is still mock-only; not touched.
- Checks: `check-admin-revenues.cjs` (12); Playwright with mocked responses.
- Not verified live (needs an admin token): that a row's `id` is its category
  number, that the totals follow the `categories` filter, and the period filter.

## Current work — Commercial rate: `data: null` instead of 404, 2026-12-21

- Backend change: `GET /api/CommercialRates/dealer/{id}` returns 200 with
  `data: null` for a dealer with no rate (was 404). 404 now = not a dealer.
- Adapter accepts `CommercialRate | null`; the "404 = not set" workaround and
  `isRecordNotFound` were removed. Admin `CommercialRateCard` (drawer + dealer
  page): no rate → «لم يتم تحديد نسبة تجارية» badge + products-hidden note + Set;
  inactive → «غير نشطة» + Edit; active → % + Edit; an error stays in the card.
  Editor pre-fills the current `isActive` (was always ON); always sends it; save
  invalidates every finance/suppliers query. Dealer profile pill text aligned
  ("No commercial rate set", no button; it reads `/api/profile`, not this GET).
- Checks: `check-commercial-rates.cjs` (20), `check-commission-setup-alert.cjs`.
- Not verified: live GET for a no-rate / 0% / inactive dealer (needs admin token).

## Current work — Dealer signup / Add dealer step validation, 2026-12-21

- Owner ask: better validation UX in the dealer stepper (`/register/dealer` and
  admin `/admin/users/new-dealer`, shared engine `useDealerWizard`). Decision:
  validate in the frontend per step, submit once; no per-step backend calls.
- Already in place (verified in browser): Next shows every error of the step at
  once and focuses the first; backend 400/409 messages are routed to their step +
  field (`dealerServerErrors.ts`).
- Changed: (1) a field that shows an error re-validates on every keystroke and
  clears as soon as it is valid (before, untouched fields kept the error until
  blur); password ↔ confirm and tax status ↔ VAT re-check together. (2) A server
  field error stays until that field is edited, so Next no longer silently clears
  "already registered" / IBAN rejections. (3) Step-change focus (`useDealerStepFocus`)
  no longer steals focus/scroll from the invalid field the wizard just focused.
- Pending backend request (owner sends it): availability check for email /
  phone / commercial register on blur, so duplicates surface on steps 1–2 instead
  of after the final submit (409 returns one conflict at a time).
- Checks: `check-dealer-registration.cjs`, `check-admin-add-dealer.cjs`.
- Not verified: admin page in browser (needs admin login), live backend messages.

## Current work — Products of dealers without a Miqwad rate (admin Suppliers), 2026-12-21

- Owner rule (follows a backend change): in «الموردين - التجار», a dealer whose
  `commercialRate` is `null` has their products listed in the supplier drawer and
  they are NOT part of the Inventory («المخزون»). Once a rate is set, the drawer
  shows the finance view again (figures, payment, sales / transactions / payouts
  / statement) and the products belong to Inventory (backend-side, no change in
  `src/modules/warehouse`).
- Contract (Swagger 2026-12-21, not live-verified): `GET /api/suppliers/{id}` →
  `providerServices: ProviderServiceResponseDto[] | null`. Parsed in
  `suppliersApi.ts` through the shared `adaptProviderService`; missing key = `null`.
- Rule in one place: `supplierShowsFinance(commercialRate)` in
  `dealer-finance/lib/supplierList.ts` (`null` → products; number or `undefined`
  → finance). Used by `SupplierDetailsSheet` (figures + footer links) and the
  desktop row menu in `SuppliersTable`. New read-only `SupplierProductsSection`.
- The dealer's own dashboard is unchanged (its Dec 9 rate gate stays).
- Follow-up (owner, same day): clicking anywhere on a supplier table row opens the
  full dealer page `/admin/transactions/dealers/:id` (Ctrl/⌘-click → new tab; the
  name is a real link for keyboard users); the «عرض» eye button keeps the side
  preview. A dealer without a rate has no finance view, so its row opens the
  preview (products). The dealer page scrolls to the top on open. Mobile cards
  unchanged (their «عرض» opens the full-screen preview).
- Check: `node scripts/check-admin-suppliers.cjs`.
- Not live-verified: real `providerServices` payload (attachments shape, whether
  it is also sent for dealers with a rate), admin finance page reached by URL for
  a dealer without a rate (still opens).

## Current work — Dealer «الفواتير» (invoices) section, 2026-12-21

- Owner ask (backend waiting on it): an Invoices section in the dealer dashboard.
- Backend: existing `GET /api/Invoices` (paged) + `GET /api/Invoices/{id}`, the same
  rich contract the admin register uses (BACKEND_VERIFIED_FACTS §12). No dealer-
  specific route exists; we rely on JWT scoping as with `/api/Orders`.
- Sidebar item «الفواتير» (after الطلبات) → `/provider/dealer/invoices` (table on
  desktop, cards on mobile, server pagination, empty/error/loading) and
  `/provider/dealer/invoices/:id` (the tax-invoice document: kind + number,
  issue/supply dates, order link, seller/buyer, lines, totals, ZATCA QR, print /
  save-as-PDF via the browser; dealer layout chrome hidden in print).
- Code: `src/modules/invoices/{pages/DealerInvoice*.tsx, components/DealerInvoiceLines.tsx,
hooks/useDealerInvoicesQueries.ts, lib/invoiceKind.ts, dealerI18n.ts}`; types
  gained optional newer Swagger fields (line discount/VAT/total, coupon, rounding,
  isSelfBilled). Admin invoice pages unchanged.
- Assumptions NOT live-verified (no dealer token): (1) `/api/Invoices` returns only
  the calling dealer's invoices; (2) `invoiceType` 1 = Simplified, 2 = Standard
  (from Swagger's generated example); (3) newer per-line fields are present.
  No search/date filters until `FilterBy`/`DateFilterBy` semantics are confirmed.
- Follow-up (owner, 2026-12-21): Miqwad commission on the invoice page. Card
  «حصة مقود ومستحقك» beside the totals from per-line `appliedCommercialRate` (a
  percentage), `miqwadShare`, `merchantEntitlement` (Swagger fields; only summed,
  never computed). Hidden when absent and in print (not part of the tax invoice).

## Previous work — Live notifications on every dashboard, 2026-12-17

- Contract: backend "Frontend: Notifications reference" (backend main `a3eb13d`),
  owner-provided. Hub `/hubs/notifications?lang=ar|en` + JWT, server→client
  events only; `title`/`body` already localised on events that also push;
  `orderType` on every order event.
- One layer in `src/modules/notifications/`:
  - `api/notificationsHub.ts` — single connection, subscribes every known event,
    automatic reconnect + own restart back-off after SignalR gives up / first
    start fails / browser `online`; restarts on UI language switch (`lang` is
    read only at connection start). Any gap → "reconnected" → refetch.
  - `lib/notificationEvents.ts` — pure per-dashboard decision. Admin: tow
    NewOrder, OrderPaid, OrderReady, TripArrivedAtPickup, TripLoaded,
    TripConfirmationRequested, OrderCompleted, TripCancelled (by driver/admin),
    OrderCancelled vs **driver left** (`towTruckDriverId: null` + status 1).
    `TripArrived` ignored (duplicate). `OrderShipped` = silent refresh. Scrap:
    salvage NewOrder. Dealer/workshop: no backend events yet (TestNotification
    only). `OrderQuoteReady` normalised to `OrderWaiting` (customer-only).
  - `lib/notificationText.ts` — server `title`/`body` shown as-is; local ar/en
    text (`notifications/i18n.ts`) only when absent (e.g. SignalR-only NewOrder).
    `#123` wrapped in a bidi isolate.
  - `lib/notificationRefresh.ts` — invalidates tow lists/detail, admin stats,
    driver lists, salvage orders; coalesced (400 ms). Never optimistic.
- UI: `NotificationBell` in admin, dealer, workshop and scrap top bars (count
  badge, ring on arrival, calm ring every 30 s while unread, halo; off under
  reduced motion; offline line). Toasts under the bell, deep links
  (`/admin/tow-truck/{id}`, `/provider/scrap/part-requests/{id}`), hidden while
  the bell is open. Notifications page now also on dealer/workshop
  (`/provider/{role}/notifications`, reached from the bell).
- Session-only (no persisted notifications API); duplicates within 60 s dropped;
  list capped at 100.
- Web FCM push NOT added: `DevicePlatform` enum is only 1 Android / 2 iOS, and
  the repo has no Firebase web config / service worker.
- Check: `node scripts/check-notification-events.cjs`.
- Not live-verified: hub auth with a real admin/scrap token, `?lang` behaviour,
  real payloads. Verify with `POST /api/notifications/test/signalr-broadcast`.

## Current work — Workshop + Scrap «الاشتراك» wired to the backend, 2026-12-17

- Owner report: `/provider/workshop/subscription` and `/provider/scrap/subscription`
  always showed «حصل خطأ». Cause: both pages called mock-only
  `GET /workshop/subscription` / `/scrap/subscription` (and `POST …/renew`),
  which do not exist on the backend.
- Now one shared view `src/modules/subscriptions/components/ProviderSubscriptionView.tsx`
  (both pages are thin wrappers): `GET /api/ProviderSubscriptions/active`
  (404 or `data: null` → "no active subscription"), plan price/VAT/duration from
  `GET /api/SubscriptionPlans/{id}` and history from
  `GET /api/ProviderSubscriptions/user/{me}` — both optional, hidden on failure.
- States: active (days left, progress, amber ≤7 days), upcoming (start date in
  the future), expired / none (with "last subscription ended on …" from history),
  loading, error + retry. Phase comes from the dates; the bare `status` int
  `[1, 2]` is undocumented and not shown.
- Removed false affordances: renew button (mock endpoint), fake privileges, fake
  "other plans" prices. No subscribe/renew action: the only provider write is
  `POST /ProviderSubscriptions/checkout`, which needs a payment `chargeId`.
- Workshop dashboard «الاشتراك» KPI now reads the same query (was "—").
- Not live-verified (no provider token): `/active` "none" shape, whether
  provider tokens may read plan/history endpoints, money/date formats.
- Drift noted, not fixed: Swagger plan DTO now has `taxRate/taxAmount/totalPrice/
durationInDays` and no `billingCycle`; the admin plans screen still models
  `billingCycle` (separate task).

## Current work — Phone change from the profile + scrap single profile, 2026-12-17

- Owner follow-up to #119: after the phone left the edit form there was no
  visible way to change it from «تعديل», and the scrap sidebar still had
  «ملف التشليح» (legacy `ScrapProfilePage` on mock-only `/scrap/profile` →
  «حصل خطأ» on the real backend).
- Phone: the account edit dialog shows the current phone (+966 …) with a
  «تغيير الرقم» action that opens the OTP flow. The flow is now its own
  `ChangePhoneDialog` (also used by the security card). New number is typed in
  `SaudiMobileInput` after a fixed «+966» (pasted 05…/966…/00966…/Arabic digits
  reduced to 9 local digits) and sent as `00966XXXXXXXXX`. Button styles moved
  to `profile/components/accountButtons.ts`.
- Scrap: removed the sidebar item, `ScrapProfilePage`, `scrapProfileSchema`,
  `scrapApi.getProfile/updateProfile`, `useScrapProfileQuery`/mutation and the
  unused `scrap.nav.profile` / `scrap.profile.*` keys (brand labels
  `scrap.profile.specializations.brand.*` kept — used by part-request rows).
  `/provider/scrap/profile` redirects to `/account`. Mock handlers and the
  `ScrapProfile` type left as-is (mock mode only).
- Validation: typecheck/build PASS, eslint no new issues, check scripts = baseline
  (+1 new check in `check-provider-navigation-cleanup.cjs`). Playwright with
  mocked API (ar/en, 390). Not verified: live change-phone on the backend.

## Previous — Workshop profile: validation fix + redesign, 2026-12-17

- Owner ask (after PR #118): on `/provider/workshop/account` the edit mode showed
  «هذا الحقل مطلوب» on identity number / address / city and «يجب أن يبدأ بـ 5» on
  a phone the owner never touched (stored as `00966XXXXXXXXX`). Wanted those
  three fields optional, every field's validation audited, and the page
  reorganised around its content with the addresses shown prominently.
- Contract (swagger 2026-12-17): `PUT /api/profile` = `UpdateProfileRequestDto`
  — only `fullName` required (1..100); `address` (≤250), `identityNumber`,
  `city` nullable. The DTO has NO phone field (phone changes via the OTP flow).
  Verify code = exactly 6 chars. `Create/UpdateAddressDto`: title ≤150,
  description ≤500, shortNumber ≤50, all required.
- Validation: account edit moved to `AccountProfileEditDialog` (name required,
  others optional; identity, when changed, = 10 digits starting 1/2; a value
  already stored is never flagged; Save disabled until something changed).
  Phone left the edit form. Change-phone dialog accepts 5…/05…/+966/00966/Arabic
  digits, rejects the current number, sends `00966…` (same as signup/login);
  code must be 6 digits. Address schema gained trim + backend max lengths.
  `AdminProfilePage` used the same schema → same fix applied there (phone input
  removed from its edit mode).
- Layout (`ProviderAccountPage`, shared with scrap `/account`): identity banner
  (photo, name, phone, e-mail, rating when the GET carries `rating`/`ratingCount`),
  then locations as map cards (`AddressMiniMap`, Google Maps link, short-number
  badge, no raw coordinates) beside a side column: account details (dialog
  edit), working hours (workshop only, via new `WorkshopAccountPage` wrapper —
  restores the editor lost with the old workshop page in #118, shows «not set»
  instead of a fake default), security. `check-provider-navigation-cleanup.cjs`
  updated for the wrapper.
- Not verified: live backend with a real workshop account (GET `/api/profile`
  shape for workshop, real change-phone with `00966` new number, OSM tiles —
  previews used placeholder tiles because the sandbox cannot reach them).

## Previous — Workshop: one profile page only, 2026-12-17

- Owner ask: the workshop sidebar item «ملف الورشة» opened a second, broken
  profile page (`WorkshopProfilePage` on the mock-only `/workshop/profile`
  endpoint → «حصل خطأ» on the real backend), conflicting with the real profile
  opened from the header user menu («الملف الشخصي» → `/provider/workshop/account`,
  shared `ProviderAccountPage` on `/api/profile`).
- Removed the sidebar item, `WorkshopProfilePage`, `workshop.schemas.ts`, the
  profile methods/hooks in `workshopApi`/`useWorkshopQueries`, and the unused
  `workshop.nav.profile`, `workshop.profile.*`, `accountProfile.image.workshopPhoto`
  i18n keys (ar + en). `/provider/workshop/profile` now redirects to `/account`
  (old links/bookmarks). Dashboard «اكتمال الملف» card and quick action now open
  `/account`; quick action renamed «الملف الشخصي» / "Profile".
- Left as-is: mock handlers for `/workshop/profile` (mock mode only) and the
  `WorkshopProfile` type used by `profileCompleteness` (dashboard shows "—").
- Validation: typecheck/build PASS, eslint on touched files = baseline (39 in
  router.tsx, 0 new). Playwright with mocked API (ar/en 1440, ar 390). Not
  verified: live backend with a real workshop account.

## Previous — Pay a supplier from the Suppliers page (guide §8.4), 2026-12-16

- Backend guide §8.4: a supplier is a dealer, so payments reuse `/api/payouts`
  (`DealerId` = supplier id). No new page: the supplier details drawer
  (`?supplier=<id>`) now loads `GET /suppliers/{id}` and
  `GET /financial-accounts/{id}` in parallel and shows both figures:
  «الرصيد المستحق» (`outstandingBalance`, all owed incl. paid orders not received)
  and «المستحق للدفع الآن» (`balanceDue`, the payout cap).
- `RecordPayoutButton` (drawer + admin dealer page header): enabled only when
  `balanceDue > 0`; otherwise disabled with a visible reason
  (`payoutAvailability()` in `lib/payoutForm.ts`: awaiting delivery vs nothing due).
  Opens the existing `RecordPayoutDialog`, which now shows both figures; after a
  rejected amount (e.g. `DealerPayout.ExceedsBalance`) the invalidated balance is
  re-read, an untouched amount follows the new cap, an edited one is re-validated,
  dialog stays open. Allocations shown on 201 (existing).
- Payments tab: a Void icon on each Paid row (admin only) opens the existing
  `VoidPayoutDialog`; 409 keeps the message while the list refreshes.
- Refresh: every payout write invalidates `dealerFinanceKeys.all` (header,
  payouts, sales, transactions, suppliers list/summary/details).
- Admin dealer page balance card renamed «المستحق للدفع الآن» (admin scope only)
  so admin never sees «الرصيد المستحق» with two meanings. Dealer view unchanged.
- Validation: typecheck/build PASS, eslint clean on touched files, dealer finance
  30/30, suppliers 11/11. Playwright with a stateful mocked API (ar/en 1440, 390):
  pay, ExceedsBalance, allocations, awaiting-delivery, void. Not verified: live
  backend (Testing shares Production DB — no real payouts recorded).

## Previous — Admin Warehouse page (المستودع), 2026-12-15

- New read-only admin page `/admin/warehouse` on `/api/warehouse`
  (summary, stock, dealers). Sidebar item «المستودع» right after
  «الموردين - التجار» (lucide `Warehouse`). Admin RoleGuard only; capability
  `warehouse: LIVE`. Owner first called the item «السندات»; built as
  «المستودع» to match the backend spec — the label is `adminNav.warehouse`.
- Module `src/modules/warehouse/{api,hooks,lib,components,pages,i18n.ts,types.ts}`.
  Reuses dealer-finance `FinanceMoney`, `SuppliersPagination`, `parse`,
  `financeServerMessages`, `retryTransient`, and provider-ui primitives.
- UX: low-stock threshold stepper (debounced, sent to all 3 endpoints);
  4 totals + a stock-status bar whose 3 parts filter the Stock tab; tabs
  Stock / By dealer; a dealer row (or a dealer name in the stock table)
  filters Stock + summary by `dealerId` with a removable chip; all view
  state in the URL (`tab, low, dealer, q, stock, active, page, size, dq, dpage, dsize`).
- Validation: typecheck/build PASS, eslint/prettier clean on touched files,
  `scripts/check-admin-warehouse.cjs` 8/8, suppliers 11/11. Playwright with
  mocked API (ar/en 1440, tablet 834, phone 390, error/empty/loading).
  Not verified: live backend with an admin token.

## Previous — Suppliers list without balance/aging, 2026-12-15

- Backend removed `outstandingBalance` and the four `unpaid*Days` buckets from
  `GET /api/suppliers` rows (Swagger `SupplierResponseDto`, checked 2026-12-15);
  the strict list parser rejected every page ("contract" error). They remain on
  `GET /api/suppliers/{id}` (`SupplierDetailsResponseDto`), so the details drawer
  keeps balance + aging. `HasOutstandingBalance` filter still exists → kept.
- Table: Balance and Aging columns, 90+ overdue row tint/flag removed. Phone
  cards show total purchases/paid instead. Unused i18n keys removed (ar+en).
- Validation: typecheck/build PASS, lint 125 = baseline, eslint + prettier clean,
  suppliers 11/11, rates 17/17, alert 14/14. Playwright with mocked API (ar 1440,
  390, en 1440, drawer). Not verified: live backend.

## Previous — Dealer profile redesign, 2026-12-15

- `/provider/dealer/profile` is now its own page (`DealerProfilePage`), no longer
  the shared `ProviderAccountPage`. Side column: identity (photo, store/owner
  name, name/email/phone/ID with an edit dialog, password/phone actions) and the
  read-only Miqwad rate. Main column: business & VAT, national address, payout
  bank — from `GET /api/profile/dealer` (new `dealerProfileApi.ts`; 404 = no
  record → empty state). Copy buttons for CR, VAT, short address, IBAN; map link
  when coordinates exist.
- Left out on purpose (owner: show only what the dealer needs): raw lat/lng,
  `businessAddressId`, legacy free-text `address`/`city`, and the generic
  addresses list (still on workshop/scrap). Business/address/bank are read-only;
  `PUT /api/profile/dealer` exists but editing payout data is a separate task.
- Password/phone dialogs moved unchanged into `profile/components/AccountSecurityActions.tsx`
  (used by `ProviderAccountPage` too).
- Validation: typecheck/build PASS, eslint clean on touched files, prettier clean
  on new files (ProviderAccountPage was already unformatted on main), dealer /
  provider scripts PASS. Playwright previews with mocked API (ar/en, 1440/900/390,
  not-registered, no record, edit dialog). Not verified: live `GET /api/profile/dealer`.

## Previous — Suppliers rate fields aligned with the backend guide, 2026-12-15

- Backend confirmed `commercialRate` (null = no effective rate, 0 is a real 0%),
  `hasCommercialRate` true/false and `suppliersWithoutCommercialRate`. All three
  were already wired in PR #100; the only gap: the summary count matches the
  filter only without other filters, so the "without rate" card now clears
  search/status/balance and is shown as active only in that exact state.
- Validation: typecheck/build PASS, eslint + prettier clean, suppliers/rates/alert
  scripts PASS. Not verified: live backend.

## Previous — Tow queue order-status filter, 2026-12-15

- See `TOW_TRUCK_KNOWN_ISSUES.md` T-16. Status tabs above the date/sort filters,
  URL-backed, sent as `Status` to `GET /api/Orders` (additive change in shared
  `ordersApi.ts`). Notice shown if the server ignores the filter.
- Validation: typecheck/build PASS, eslint + prettier clean on touched files, tow
  scripts: same 5 baseline failures, queue-filters and corridor PASS. Playwright
  previews with mocked API (ar/en, 1440 and 390 px). Not verified: live backend.

## Previous — Tow center polish (filters, copy, sidebar logo), 2026-12-14

- See `TOW_TRUCK_KNOWN_ISSUES.md` T-14. Builds on the row-click commit (T-13).
- Filters are server-side and URL-backed; status/payment/driver filters and counts
  wait for backend params (listed in T-14).
- Validation: typecheck/build PASS, eslint clean and prettier clean on touched files
  (provider sidebars were already unformatted on main), tow scripts 9 PASS / 5 FAIL
  (same baseline failures and first assertions; new queue-filters script passes).
  Playwright previews with mocked API (ar/en, 1440/1280/390 px). Not verified:
  live backend date filtering.
- Follow-up the same day: dialog polish, `Button` `loading` prop, leave dialog,
  keyboard-only row focus, shorter copy (T-14). Same validation result.

## Previous — Tow orders list + quick preview restyle, 2026-12-13

- Follows PR #105 (workspace). See `TOW_TRUCK_KNOWN_ISSUES.md` T-13.
- Pending owner input: dates beside each «خطوات الطلب» step — the repo Swagger
  (Sep 2026) only has `createdAt`; waiting for a live order response body.
- Validation: typecheck/build PASS, eslint + prettier clean on touched files, tow
  scripts 8 PASS / 5 FAIL (same baseline). Playwright previews with mocked API
  (ar/en, 1440 and 390 px). Not verified: live backend data.

## Previous — Tow order workspace redesign from Figma, 2026-12-13

- Branch delivered as patch (`/mnt/project-files/tow-order-workspace-redesign/`);
  cloud push still 403. See `TOW_TRUCK_KNOWN_ISSUES.md` T-12 for scope.
- Validation: typecheck PASS, build PASS (baseline chunk warning), eslint clean on
  touched tow files, tow scripts 8 PASS / 5 FAIL (all 5 pre-existing logic baselines).
- Rendered with Playwright against mocked API responses (ar/en, 1440 and 390 px).
  Not verified: live backend, real Google Maps route (key/Directions not available
  in the cloud), real driver list.

## Previous — Miqwad brand identity on exported finance PDFs, 2026-12-13

- Owner asked for Miqwad branding on the sales / transactions PDFs (logo,
  watermark, professional statement layout). Source: owner's identity guide
  (navy #043168 field, orange #F45E2B accent, white logo on navy, wheel mark as
  graphic device) + logo SVGs, saved as `dealer-finance/assets/miqwad-logo-light.svg`
  (original white/orange) and `miqwad-mark(-white).svg` (wheel only, navy/orange
  and white).
- Layout (`lib/financePdf.ts`): navy header band with white logo + title and an
  orange rule (compact band on later pages, oversized faint wheel as device);
  account card + details (period, statuses/types, rows, issue time); key-figure
  cards (earnings / closing balance highlighted orange); navy table header,
  translucent zebra, orange-ruled totals row (`column.total`) on the last page,
  never alone; wheel watermark at 5% on every page; footer with mark, "issued
  electronically by Miqwad", currency note, page x of y.
- Fix: an owner export from Chrome on Windows showed reversed brackets in RTL
  text. `lib/pdfBidiText.ts` writes every RTL-resolved bracket already mirrored
  inside an LTR isolate (Unicode N0/N1 rules), so the canvas paints the visible
  glyph on any platform. Covered in `check-dealer-finance` (29/29).
- Validation: typecheck/build PASS, lint 125 = main, touched files clean.
  Previews: Playwright, mocked API, ar (3-page sales, transactions) + en. NOT
  verified: a Windows export of the new build (the bracket fix targets it).

## Previous — Finance multi-status filters + PDF exports, 2026-12-11

- Owner asked for several statuses at once in finance filters (admin dealer
  page in "الموردين - التجار" and dealer "المستحقات") and a sales PDF.
  Both views share `FinanceWorkspace`, so one change covers admin and dealer.
- Sale status (overview + sales) and transaction type are now toggle chips
  (`FinanceChoiceChips`): "All" = nothing selected; selecting every value
  folds back to "All". The Supplier index filters are two-valued (picking both
  = all), so they stay single-select.
- Backend binds ONE `status` / `type` (guide); a repeated key would silently
  keep only the first value. `api/financeMultiFilter.ts` therefore sends one
  request per selected value and combines: money summed, order counts
  recomputed from rows (an order can span statuses), trend summed by period,
  top-products merged from each status's top 50. Combined lists are read in
  full (pages of 100) and paged locally; >10,000 rows → "choose a shorter
  period" (same ceiling as the server export). CSV/Excel with several
  statuses merge the per-status server CSVs under one header.
- PDF: "تصدير PDF" on Sales and Transactions. No backend PDF exists for these
  lists, so `lib/financePdf.ts` lays out A4-landscape pages in the DOM (app
  fonts, browser bidi/shaping) and draws them with `html2canvas-pro` into
  `jspdf` (both lazy chunks, loaded on click). Content = every row of the
  current filter + totals (sales) / period balances (transactions), account
  name, period, selected statuses, generated time, page x of y. Trade-off:
  page text is an image (not selectable). jsPDF's own text/bidi was tested and
  rejected: it mis-ordered dates and brackets in Arabic.
- Validation: typecheck/build PASS, lint 125 = main, touched files clean,
  `check-dealer-finance` 28/28 (4 multi-filter cases added). Browser
  (Playwright, mocked backend): chips ar/en/390 px, request log (one status
  per request), sales PDF ar (3 pages) and en, transactions PDF. NOT verified:
  live backend.

## Previous — Miqwad percentage in the Suppliers index, 2026-12-10 (on top of the commission management commit)

- `/api/suppliers` items/details now carry `commercialRate` (active % or null =
  0% at checkout), the list takes `hasCommercialRate=true|false`, and the summary
  returns `suppliersWithoutCommercialRate` (BACKEND_VERIFIED_FACTS §23.1).
- 5th summary card "بدون نسبة مقود": warning + button (applies `?rate=notset`)
  when > 0, success style when 0. Filter "نسبة مقود" (All / Set / Not set) kept in
  the URL as `rate`, resets the page, combines with search/status/balance.
- Table column "نسبة مقود" after Status (locale %, or a warning "غير محددة" badge
  with "0% at checkout" tooltip) + pencil that opens `CommercialRateEditor`;
  phone cards show it under the status badge and add "تحديد النسبة" to a ⋮ menu.
  The drawer keeps the commission card (record-based, shows Inactive too).
- Editor now loads the record itself (GET, 404 → empty), pre-fills an inactive
  rate with Active ON (backend guidance), shows 400 `errors[]` under the input.
  Saving invalidates every finance query → list page + summary refetch.
- Admin dashboard: `SuppliersWithoutRateAlert` (count from the summary) links to
  `/admin/transactions?rate=notset`; the per-dealer alert links there too.
- Validation: typecheck/build PASS, lint 125 = main, touched files clean,
  `check-admin-suppliers` 11/11 (rate filter cases added), `check-commercial-rates`
  17/17, `check-commission-setup-alert` 14/14; tow baseline unchanged. Browser
  (Playwright, mocked backend): card count + click, filter set/notset + search,
  first set (badge gone, count 3→2), change 12.5→15 with confirm, deactivate →
  Not set, -1/101/12.345 errors, ar/en 1440, ar 900, ar/en 390 (no overflow),
  dashboard alert. NOT verified: live backend.

## Current work — Admin Miqwad commission management, 2026-12-10

- Admin manages each dealer's commission on `/api/CommercialRates/dealer/{id}`
  (BACKEND_VERIFIED_FACTS §23.2). `CommercialRateCard` sits in the supplier
  drawer (`?supplier=<id>`) and on `/admin/transactions/dealers/:id`: skeleton,
  not set (GET 404 with envelope — expected state), active (rate, badge, last
  updated), inactive (muted rate + "0% at checkout"), error + retry.
- `CommercialRateEditor`: dialog ≥640 px, bottom sheet on phones. Text input
  with % suffix (Arabic digits accepted), 0..100, ≤2 decimals, active switch
  (ON for a first rate), helper "new orders only", live example table for a
  100 SAR dealer price. Changing an existing rate/status asks for a confirmation
  showing old → new. PUT never replayed; success toast uses the backend
  message; uncertain outcome re-reads and hides Save. Every finance query is
  invalidated after settle.
- Admin side of `useDealerCommercialRate` now reads the CommercialRates record
  (404 → missing; an inactive record counts as configured), so the admin alert
  disappears as soon as the rate is saved. Alert copy updated to the task-5
  text ("each dealer", "View Dealers / عرض التجار").
- Not done (owner decision 2026-12-10): a global "dealers without a rate" banner
  waits for `/api/suppliers` to expose the rate status, a filter and a count.
  `GET /api/CommercialRates` (list) is not used. Old MOCK_ONLY providers page
  commission editor untouched.
- Validation: typecheck PASS, build PASS, lint 125 = main, touched files
  ESLint/Prettier clean, `check-commercial-rates.cjs` 15/15,
  `check-commission-setup-alert.cjs` 14/14, other checks unchanged (tow
  baseline). Browser (Playwright, Vite dev, backend mocked): ar/en desktop,
  ar 390 px (no horizontal overflow), set/edit/confirm/deactivate/validation
  flows. NOT verified: live backend.

## Current work — Merchant commission setup alert, 2026-12-10

- One rule for "the dealer has no Miqwad commission": `useDealerCommercialRate`
  (rule in `dealer-finance/lib/commercialRate.ts`). Dealer: `GET /api/profile`
  → `miqwadPercentage` (`decimal?`, null ≠ 0); if the response does not carry
  the field, falls back to `/financial-accounts/me/summary` →
  `currentCommercialRate`. Admin (one dealer): `/financial-accounts/{id}/summary`.
  Products gating, the profile rate card and the new alert all read this hook.
- `CommissionSetupAlert` (warning tokens, role="alert"): dealer dashboard
  (action → `/provider/dealer/profile`, the dealer cannot open admin pages) and
  admin dealer page `/admin/transactions/dealers/:id` (action "View Merchants"
  → `/admin/transactions`). Renders nothing while loading / on error / when set.
- Owner chose "dealer dashboard + admin dealer page" (2026-12-10). The ask said
  "Admin Dashboard", but `/api/profile` only describes the caller.
- Backend gaps (owner to raise): (1) confirm `miqwadPercentage` in
  `GET /api/profile` for Dealer (local swagger.json, Sep 2026, lacks it);
  (2) no admin endpoint/UI to assign the rate exists (`PATCH
/admin/providers/{id}/commission` is mock-only), so "View Merchants" lands on
  a list where the rate cannot be set yet.
- Validation: typecheck PASS, build PASS, lint total unchanged vs main, touched
  files ESLint/Prettier clean, new `scripts/check-commission-setup-alert.cjs`
  14/14, `check-provider-navigation-cleanup.cjs` 11/11 (assertion moved to the
  new rule module), `check-dealer-finance.cjs` PASS; tow baseline failures
  unchanged. Browser (Playwright, Vite dev, backend mocked): ar/en desktop,
  ar 390 px. NOT verified: live backend.

## Current work — Admin Suppliers index (الموردين), 2026-12-10

- The default view of "الموردين - التجار" (`/admin/transactions`) is now the
  read-only Suppliers index (`SuppliersPanel`), on `/api/suppliers`
  (BACKEND_VERIFIED_FACTS §23.1). It replaces the old "dealers to pay" panel
  (`DealersToPayPanel`, `GET /financial-accounts` list), which was removed with
  its hook/adapter to avoid two competing lists. Payouts are still recorded from
  each dealer's finance page (`/admin/transactions/dealers/:id`). The manual
  records view (`?view=manual`) is unchanged.
- Page: 4 summary cards (own query; failure does not block the list), filters
  (search debounced 400 ms, status, balance), table (sticky supplier column,
  aging bar + chips, 90+ rows highlighted, negative balance in blue with
  tooltip), pagination (numbers, prev/next, page size 10/25/50/100,
  "Showing X–Y of N"). URL keeps `q`, `status`, `balance`, `page`, `size`;
  `?supplier=<id>` opens the details drawer (full screen on phones), which links
  to the existing Sales / Transactions / Payouts / Statement tabs.
- Phones: card list, filters in a bottom sheet, prev/next pagination.
- Validation: typecheck PASS, build PASS, lint total unchanged (125 = main),
  touched files ESLint/Prettier clean, `scripts/check-admin-suppliers.cjs` 11/11,
  `scripts/check-dealer-finance.cjs` 24/24 (dropped the removed list test).
  Browser (Playwright, Vite dev, backend mocked): filters, debounce, URL/back/
  refresh, negative balance, 90+ supplier, 404 drawer, summary 500, empty states,
  1440/900/390 px in ar and en, no horizontal page scroll.
- NOT verified: live backend (test API unreachable from the cloud sandbox).
  5xx `message` text is shown as the generic error (existing finance rule).

## Current work — Admin "Add dealer", 2026-12-10 (depends on feat/dealer-registration-wizard)

- Users page header: new "إضافة تاجر / Add Dealer" button next to "Add admin"
  (gated by `users.create`, live — not behind the MOCK_ONLY `createUser` flag).
  Opens `/admin/users/new-dealer` (`AdminAddDealerPage`): 5-step stepper
  Account → Business & Tax → National Address → Bank → Review; no password
  (set-password email notice), phone optional, no terms.
- Posts `POST /api/Users` role 2 + nested `dealer` (BACKEND_VERIFIED_FACTS §3.4)
  via `adminApi.createDealer` / `useCreateDealerMutation` (invalidates admin
  users + providers + dealerFinance). 201 → toast + `/admin/users/{data.id}`.
- Reuse: the signup wizard's engine was extracted to
  `auth/register/dealer/useDealerWizard.ts` (steps + schemas + onSubmit);
  `DealerStepBody` (variant signup|admin), `DealerWizardChrome` (error summary,
  actions), `dealerPayload.ts` (`toDealerDetailsBody`, shared wire body),
  `ADMIN_DEALER_STEPS` / `ADMIN_DEALER_STEP_SCHEMAS`. Business/address/bank
  steps and schemas are the very same objects in both forms.
- The mock-only generic "Add user" dialog no longer offers Dealer.
- Checks: new `scripts/check-admin-add-dealer.cjs`; Playwright run with mocked
  backend (Registered, Not-registered, 409 CR, 400 errors[], Add admin has no
  `dealer`, mobile). NOT verified against the live API.
- Noticed, not changed: `AddAdminDialog` sends `phoneNumber` as typed
  (e.g. `5XXXXXXXX`), not `009665…`.

## Current work — Dealer registration via the new dealer endpoint, 2026-12-10

- `/register/dealer` is now a 5-step wizard (`src/modules/auth/register/dealer/`):
  Account → Business & Tax → National Address → Bank Account → Review & Terms,
  then the existing inline email-OTP phase (extracted to
  `register/components/RegisterVerifyEmailPanel.tsx`, shared with the generic form).
  Submits to `POST /api/auth/register/dealer` (contract: BACKEND_VERIFIED_FACTS §2.4).
- One RHF form, per-step Zod schemas mirroring backend regexes/lengths; "Next"
  validates only the step on screen. VAT field shows/required only for
  Registered; Not registered never sends `vatNumber`. IBAN accepts spaces /
  lowercase, displayed in groups of 4, sent normalized. Digit fields convert
  Arabic-Indic digits and cap length. Live address preview in the backend format.
- Server errors: 400 `errors[]` and 400/409 `message` are shown verbatim in a
  summary at the top of the step; a keyword map (ar + en) ties messages to
  fields and moves the user to the earliest affected step (409 email/phone →
  Account, company/VAT/CR → Business). Values are always kept.
- Workshop/scrap keep the generic form on `POST /api/auth/register` with an
  explicit role (`GENERIC_REGISTER_ROLE`: 3/4). Dealer removed from that path
  at the type level (`GenericRegisterProviderType`); `dealer.config.ts` deleted.
- Shared touches: `Stepper` gained an opt-in `compact` prop; `AuthLayout`
  gained an opt-in `wide` prop (form column only, brand panel unchanged).
- Validation: typecheck PASS, build PASS, ESLint clean on touched files,
  prettier clean on new files, new `scripts/check-dealer-registration.cjs` PASS,
  other check scripts unchanged vs main (6 tow baseline failures identical).
  Browser run (Playwright, Vite dev, backend responses mocked): Registered,
  Not-registered (incl. 409 email → Account, 400 IBAN → Bank), workshop role 3.
- NOT verified: live backend (test API unreachable from the cloud sandbox).
  Out of scope: dealer profile `POST/PUT /api/profile/dealer` new shape, admin
  create-user nested `dealer` object.

## Current work — Dealer "Offers" → "Discounts", 2026-12-09

- Owner: the dealer "العروض" section is now "الخصومات". UI renamed (ar/en,
  sidebar, page, dialogs, states); routes `/provider/dealer/discounts[/:id]`,
  old `/offers/*` links redirect.
- Cause of "تعذّر تحميل العروض": backend renamed `/api/Offers` → `/api/Discounts`
  (same request/response DTOs, per live Swagger shared by the owner). Client path
  is one constant in `dealer/api/offersApi.ts`. Not exercised live from the cloud.
- Aligned with the backend "Discount API guide" (2026-12-09): write dates sent
  as UTC ISO with `Z` (local day start 00:00 / end 23:59:59, converted in
  `localDayToUtcIso`); edit prefill converts back to the dealer's local day;
  `title` optional (max 250, empty → omitted); same-day discount allowed
  (end ≥ start); delete copy says the discount stops showing (backend soft delete).
  `/api/public/discounts` + `activeDiscount` are storefront (mobile) concerns;
  this frontend never used `/api/public/offers`.
- Validation: typecheck PASS, build PASS, no new ESLint diagnostics in touched files.

## Current work — Dealer dashboard & provider navigation cleanup, 2026-12-09

- Branch from `origin/main` `c983d30` (PR #92 merged). Seven owner asks:
  1. Dealer products render only when the backend sends the dealer's Miqwad
     rate: `GET /financial-accounts/me/summary` → `currentCommercialRate`
     (`null` = no rate). Hook `dealer-finance/hooks/useDealerCommercialRate`
     (shares the dashboard's month-summary cache). With no rate the products
     query is disabled everywhere, the products page shows an explanation
     (no add button) and the dashboard KPI shows "—". Fails closed on error.
     ASSUMPTION: this is the field the backend uses; not live-verified.
  2. Shipments removed from the dealer dashboard (page, 3 components,
     lifecycle, API, query keys/hooks, mutation, StatusBadge kind, ar/en
     strings, MSW routes; mock seed version 4). Order-detail "shipment info"
     (order `trackNumber`) is not the Shipments feature and stays.
     Provider skeleton shimmer 320ms → 1.6s ease-in-out (`--dur-shimmer`).
  3. Admin sidebar "أرصدة التجار" → "الموردين - التجار" / "Suppliers - Dealers";
     tabs label and back link inside the section follow.
  4. Dealer sidebar gains "الملف الشخصي" → `/provider/dealer/profile`: the shared
     `ProviderAccountPage` + a read-only Miqwad rate card (`extraSections` slot).
  5. Western digits in every dashboard: `src/app/latinDigits.ts`, installed in
     `main.tsx`, makes every `Intl.NumberFormat/DateTimeFormat/RelativeTimeFormat`
     and `toLocale*String` use `numberingSystem: "latn"`. One place, covers
     i18next and third-party components. Arabic wording is unchanged.
  6. Money: the finance API sends JSON numbers (no separators). Display keeps
     2 decimals + "," grouping; with (5) Arabic now shows `1,234.50` exactly like
     English instead of `١٬٢٣٤٫٥٠`. No other change to amounts.
  7. Generic provider shell `AppLayout` ("خدماتي / الملف الشخصي") deleted with the
     mock-era "My services" pages/components/hooks/api (`/providers/{id}/services`,
     not in the backend). Account page now lives inside each dashboard
     (`/provider/dealer/profile`, `/provider/{workshop|scrap}/account`), topbar
     menus point there. `/provider/pending` and `/provider/register` render
     standalone; any other `/provider/*` (old links) redirects to the user's own
     dashboard. `providerHomeFor` fallback is now `/unavailable` (RoleGuard).
     The frozen customer `/app` block referenced AppLayout and needs a new shell
     before it can be re-enabled.
- Validation: typecheck PASS, build PASS (baseline chunk warning), ESLint on
  touched files no new diagnostics (router 43 → 39 baseline), new
  `scripts/check-provider-navigation-cleanup.cjs` 11/11, `check-dealer-finance`
  25/25, other checks unchanged (tow baseline T-1 failures identical to main).
  Playwright with mocked API (ar, desktop): dealer dashboard/products/profile with
  rate 10 and with `null`, workshop/scrap account inside their layouts, old
  `/provider/account` and `/provider/services` redirect. NOT live-verified.

## Current work — Accountant feedback on finance screens, 2026-12-09

- Branch `feat/finance-accountant-feedback` from `origin/main` `b9b0592`.
- Feedback: multi-select filters, Excel + PDF export, search by voucher number,
  statement by any date range. Only what the API supports correctly was built;
  the rest is a backend request (`/mnt/project-files/dealer-finance/backend-requests-accountant-feedback.md`).
- Built: sales "Export Excel" converts the backend CSV to a real `.xlsx`
  (`lib/csvToXlsx.ts`, `write-excel-file` loaded on demand, RTL, numeric cells);
  Transactions tab shows opening / net change / closing balance of the selected
  range from the ledger (`balanceAsOf` = newest `balanceAfter` with `to`, pageSize 1).
- Backend needed: `status`/`type` arrays, sales PDF, `search` on payouts /
  transactions / sales, statement `from`/`to` (+ PDF).
- Validation: typecheck, build, focused ESLint/Prettier, `check-dealer-finance` 25/25;
  Playwright with mocked API: real `.xlsx` download (RTL, numeric cells), period
  balances render (Dec: 827.20 → 998.30). Not live-verified.

## Current work — Financial accounts API alignment, 2026-12-09

- Branch `feat/financial-accounts-api` from `origin/main` `312f8e6`.
- Cause: the 2026-12-08 guide's `/api/dealer-finance/*` + `/api/dealer-payouts`
  were never deployed (bare 404 on every call, absent from Swagger). The backend
  owner sent a replacement guide (ADR-0074..0078); see BACKEND_VERIFIED_FACTS §23.
- Same module and screens, extended (no new pages): routes moved to
  `/financial-accounts/{me|userId}` and `/payouts`; void is `POST /payouts/{id}/void`
  with a required reason; voided payouts shown struck through with badge/date/reason
  and no void action; statement adds "earnings reversed" and "payouts voided"
  sections (empty sections hidden) and a Download PDF button; new "Transactions"
  tab inside the same workspace (type filter, signed amounts, balance after,
  opens the sale or payout); negative balance shown as "owed to Miqwad"; admin
  accounts list gains "View payouts"; 409 has its own message.
- Validation: typecheck PASS, build PASS, focused ESLint/Prettier clean,
  `check-dealer-finance.cjs` 23/23, `check-admin-workspace-navigation` 53/53.
  Playwright with mocked §7 seed figures (ar, desktop): overview, payouts with a
  voided row, transactions, December statement (all sections), admin accounts
  with a negative balance, void dialog reason validation.
- NOT verified live (cloud cannot reach the test API). Testing shares its DB with
  Production: no payout was recorded or voided.

## Current work — Dealer Finance & Payouts, 2026-12-08

- Branch `feat/dealer-finance-payouts` from `origin/main` `dce0cd6`.
- Diagnosis: `/provider/dealer/dues` called `GET /dealer/dues`, a DEV-only mock
  bridge that does not exist on the real backend, so the page always showed the
  generic error. Backend now ships Dealer Finance & Payouts (integration guide,
  Dec 2026, ADR-0074/0075): `/api/dealer-finance/*` and `/api/dealer-payouts`.
- New module `src/modules/dealer-finance/` (types, zod-validated adapter, query
  hooks, payout mutations, presentation built from `provider-ui`, i18n `dealerFinance`).
- Dealer: the existing dues page and route are kept and rewired (overview /
  sales / payouts / monthly statement tabs, CSV export via authenticated blob).
  Dealer dashboard "monthly sales" and "dues" KPIs now read the live API; the
  frontend `getDues`/`useDealerDuesQuery` path to the mock was removed (the MSW
  handler itself is untouched).
- Admin (owner decision 2026-12-08): calculated balances live inside the existing
  "أرصدة التجار" page `/admin/transactions` as the default view; the manual
  `/transaction` records moved to a second view (`?view=manual`), unchanged.
  New `/admin/transactions/dealers/:dealerId` (same workspace with `dealerId`,
  record payout multipart form, void payout with confirmation).
- Validation: typecheck PASS, build PASS (baseline chunk warning), focused ESLint
  clean on touched files (router.tsx keeps its 43 baseline errors), new
  `scripts/check-dealer-finance.cjs` 14/14, `check-admin-workspace-navigation`
  updated to bind the new module dictionary (53/53), tow baseline unchanged (T-1).
- Visual check with Playwright + mocked API (not the live backend): ar/en,
  desktop and 390px, record-payout validation/success, void confirmation.
- NOT verified live: test backend unreachable from the cloud agent. Response
  shapes, `Content-Disposition` exposure on CSV, and receipt upload are per the
  guide only. No live POST/DELETE was performed.
- Without mocks this feature has no MSW handlers; in mock mode it shows errors.
- After an unconfirmed payout create/void (timeout, 5xx, unparseable 2xx) the
  dialog removes the submit action and asks to check the payouts list, so a
  payout cannot be duplicated by a quick retry.
- Follow-ups: filters use local calendar days while statements use UTC months
  (confirm backend day semantics); old `dealer.dues.*` / `dealer.dashboard.demoData`
  strings and the `/dealer/dues` MSW handler are now unused.

## Snapshot — 2026-12-08 (Claude Code onboarding)

- Repository `asilix-solutions/Miqwad-Frontend`; integration baseline `origin/main`
  `934d1d7` (2026-12-03). `Develop`/`Test`/`Stage` are stale environment branches.
- Tooling change: work moves from ChatGPT (architect) + Codex/Astra/Antigravity
  (executor, patch files applied by hand on Windows `D:\maqwad-frontend-project`)
  to Claude Code: one task = one branch = one PR; the product owner reviews and merges.
- Since the 2026-10-07 entry below, main gained (no PROJECT_STATE entries were written):
  - Tow Truck Operations Center: PR #81, #82, `8040ddf` (ops restructure + admin
    reference data: cities, InterCity roads, brands/models, Google Places city
    picker), R1 cancellation, F1/F2 conflicts, R2 reassignment (PR #83),
    P4-R decision-first UX (PR #84), and direct-to-main fixes on 2026-12-02/03
    (IntraCity first assignment re-enabled, removal in all assigned statuses,
    scoped queue hold + clear stale lock).
  - Provider dashboards resilience (Scrap/Workshop hero uses live identity, no fake
    zeros) and redesigned add-part / add-product dialogs with
    `ProviderCurrencyInput` (official SAR symbol) and `ProviderQuantityInput` (`8040ddf`).
  - Workshop profile image management (PR #86); admin brand image upload fix (PR #85).
- Note: `8040ddf` (129 files) and the December tow fixes were committed directly to
  `main` without PR review. Future work goes through PRs.
- Validation at `934d1d7` (2026-12-08, cloud): `npm ci` OK, `npm run typecheck` PASS.
  Tow regression scripts: 8 PASS, 6 FAIL — see `TOW_TRUCK_KNOWN_ISSUES.md` T-1.
  Lint/format baselines unchanged (not re-measured).
- Open priorities: `ROADMAP.md`. Tow truck problems: `TOW_TRUCK_KNOWN_ISSUES.md`.

## Historical work — Chat voice recording / attachment picker, 2026-10-07

- Existing checkout and branch `feat/conversations-multimedia`; starting HEAD
  `0c3b813971a9c05f3f15d94f8e427cbc6c02d022` contains the completed responsive refinement.
  The original feature is its parent `1f672734e2795f5979b2ab82c4dff912675eab25`.
- Current enhancement is uncommitted. No branch/worktree/clone creation, reset,
  stash application, push, PR or merge. Historical stash remains untouched.
- Paperclip now opens the existing accessible Radix menu for PNG images and WAV
  audio files. Both have prior **VERIFIED BY LIVE REQUEST** evidence in backend
  facts §16. JPEG, Video and generic File remain **UNKNOWN** and are not offered.
  No fresh authenticated upload probes were performed for this enhancement.
- Explicit microphone action uses `getUserMedia({ audio: true })`, AudioWorklet
  mono PCM capture and RIFF/WAVE PCM16 encoding into `audio/wav`. No MediaRecorder
  container assumptions, transcoding dependency or new MIME allowlist. Sample
  rate is the actual AudioContext rate; prior live PCM WAV was 8 kHz mono/16-bit.
  New browser-captured WAV output is source/offline verified, **not live tested**.
- Stop releases microphone tracks immediately, then creates a draft preview;
  upload and standalone message POST happen only on explicit Send. Native audio
  controls, duration, discard and localized Voice message labels are provided.
- Text is preserved for the next message while audio is sent with `message:null`
  and existing `attachmentIds`. New-conversation draft-key migration also
  preserves carried text if another destination send is already in flight.
- Capture cancels on composer unmount. Hidden tab/view, window focus loss, device interruption or
  suspended audio context stop capture and retain already received PCM as a
  preview when possible. Late permission results are stopped after cancellation.
  Timers, audio nodes, contexts and tracks are released; the existing draft owner
  revokes preview URLs on removal, successful send or account-session unmount.
- Completed previews survive conversation switches within the mounted chat
  session; active recording is cancelled on conversation replacement. Reload or
  leaving the chat session does not persist drafts. No duration limit is invented;
  PCM uses memory proportional to duration. Pause/resume is intentionally omitted.
- A failed history refresh with cached messages keeps the composer mounted and
  shows a retry banner, so a transient read failure cannot discard active capture.
- REST API, media policy, SignalR reconciliation and read/unread hooks are unchanged.
  Prior image mosaic, responsive grids, ownership menus and long press remain.
- Validation: typecheck, affected-file ESLint, focused formatting and production
  build pass (existing large-chunk warning). Offline source tests cover encoding,
  capture lifecycle/errors, draft recovery/text retention, reconciliation and
  active-only read behavior. Worklet is emitted as a standalone production asset.
- Browser/MIME capability probing: **BLOCKED BY ENVIRONMENT**, Chromium missing;
  no install/download retried. Real microphone, permission UI, playback, mobile
  320/360/390px, desktop, Arabic/English and keyboard/focus QA remain pending.
  No generated recordings, secrets or scratchpad artifacts are proposed for commit.

## Historical work — Conversations / multimedia, reviewed 2026-10-06

- Existing checkout only; branch `feat/conversations-multimedia` from verified
  `origin/main` / HEAD `c071bb68a49db10781971258627552aa66bb0dfe`.
- The unrelated prior PROJECT_STATE edit remains in the named
  `preexisting-project-state-do-not-touch` stash. It was not popped or copied.
  This update starts from committed main documentation.
- Scrap and Workshop retain their existing routes and share the upgraded Chat
  module: paginated conversations, rich messages, image/WAV attachments,
  upload/draft recovery, own text editing, confirmed deletion and unread handling.
- TanStack Query is the sole message/server cache; Redux retains connection
  state. REST and SignalR reconcile by server message IDs, with no polling.
- Live verification used authorized test accounts in both directions. Multipart
  field `File`, numeric `attachmentIds`, PNG/WAV, image-only, images+text,
  audio-only, own edit/delete and read/unread were verified. Audio+text is rejected.
  The exact evidence and unknowns are in BACKEND_VERIFIED_FACTS §16.
- No recording, unverified upload formats, fabricated avatars/presence, invented
  media limits or edit/delete SignalR event names were added.
- Important backend constraints: detail GET marks messages read; media URLs were
  publicly fetchable; no conversation-delete endpoint exists; orphan retention
  is unknown. UI draft removal does not claim to delete uploaded server media.
- Test-created messages/media were cleaned; empty conversation `10019` remains.
  No historical messages/media were edited/deleted.
- Validation: typecheck/build and focused source ESLint/Prettier pass; full lint
  matches baseline (106 errors, 24 warnings); full format has existing failures
  including UTF-16 swagger.json. No automated test script exists.
- Live API/SignalR and source adapter checks passed. Browser interaction/visual
  QA remains blocked: Chromium download failed and Cloud Browser denied the
  local dev URL. Arabic/English, 320/360/390px, desktop, playback, error/retry,
  keyboard, reconnect and logout-in-flight must still be verified before commit.
- No dependencies, commits, pushes, PRs or merges. Implementation is uncommitted
  and awaits review; no release-ready visual claim is made.
- Recovery review confirmed that all content outside this Conversations section
  equals origin/main (apart from the historical-section heading). Read-only
  comparison of the stash found no historical content mixed into this change.
  Preserved stash SHA: `953838a68295564d0cf061dd931a5e13dc063fea`.
- JPEG live evidence could not be recovered. The previous claim was corrected;
  JPEG is UNKNOWN and removed from the upload allowlist. No backend probes were
  repeated. Historical server media still renders by MIME when the browser supports it.
- Review fixes: conversation-ID selection/draft keys, delayed creation-event
  protection for edited/deleted messages, cancellation of hidden/switched detail
  requests, post-await unmount guards, and removal of unused Redux selection.
- Current-source checks rerun: typecheck PASS; focused ESLint PASS; full ESLint
  BASELINE FAILURE (106 errors / 24 warnings, zero new diagnostics); all 19 changed
  and new files pass focused formatting; production build PASS with chunk warning.
  Secret scan found no credentials or persisted test response dumps in the feature.
- Offline recovered-source checks PASS for attachment reconciliation in both
  orders, stale creation events, draft retry/uncertainty/unmount, preview cleanup,
  and active-only QueryObserver invalidation. These use in-memory transport and a
  hook lifecycle harness, not browser rendering or live backend requests.
- One browser launch check: BLOCKED BY ENVIRONMENT (Chromium executable missing).
  No install/download retried. Existing cleanup statements above are retained
  historical evidence, not a new verification of backend state.
- Read limitations: cancellation cannot undo a request already processed by the
  server; a conversation-wide read may include arrivals during the request. Drafts
  survive conversation changes only within this mounted account session, not reloads.
  Remote edit/delete notifications remain unverified; refresh/focus/reconnect is
  required to reconcile changes made elsewhere.

## Historical work — Admin Dealer Balances, 2026-09-29

- Source of truth: `origin/main`; Develop is no longer the integration baseline
  for this work. Exact base: `e5014281cbb31526de5f0b3ec30ef0d0593d5f59` (PR #78).
- Admin Production Feature Availability is now merged, including production-only
  Coming Soon. Existing classifications, guards and mock restrictions remain intact.
- Branch: `feat/admin-transactions-live-contract`; isolated worktree rebuilt from
  current main. Other dirty worktrees remain untouched.
- New LIVE `/admin/transactions`: Dealer Balances / أرصدة التجار, with paginated
  reads, detail, create, final-balance/status editing and confirmed deletion.
  Admin-level RBAC is preserved; no Transactions permission currently exists.
- Users.id for roleId=2 is sent as dealerId. Final balance is SAR, never a delta.
  Explicit paginated Dealer selection; no unsupported global filters/search.
- V1 one-record-per-dealer UX uses uncached preflight; backend uniqueness remains
  unconfirmed. Mutation responses/authorization have not been live write-tested.
- Delivery: self-contained patch against the exact base above. No commit, push,
  merge, live writes, browser automation or claimed visual QA.
- Validation: typecheck/build pass; new module and non-router touched sources
  pass focused ESLint; all touched source passes Prettier. Router retains its
  43 baseline Fast Refresh errors. Full lint matches clean main (106 errors,
  24 warnings); full format retains baseline failures, including UTF-16 Swagger.
  Seven offline contract/domain check groups pass; no automated test script exists.
- Manual Arabic/English, responsive, error and CRUD QA remains a release gate.
  Existing fixed-width Admin sidebar behavior is outside this module's scope.

## Verified baseline — 2026-09-23

- Repository: `asilix-solutions/Miqwad-Frontend`.
- `origin/Develop`: `4d7986d867bb3ed0fa69b36f821f3b2c0cb9097a` (PR #74).
- `origin/main`: `178763bea610bc9fd4b4cead6e06c29c53eda578` (PR #73).
- Develop contains main; their file trees are identical at this baseline.
- **Reconciliation blocker resolved.** Production user deactivate/reactivate,
  rich live Invoices (`1f7c342`), and all governance files are present in Develop.
- Test/Stage and historical branches were not changed or re-audited for this task.
- `p6-dropdown-theme` remains intentionally preserved for separate manual UI review.

## Historical Coupons work (now incorporated in main)

- Branch: `feat/admin-coupons-live-contract`, based exactly on the Develop SHA above.
- Admin Coupons implemented as an uncommitted patch: list/detail, verified query
  controls, create/edit, independent activation toggle, and confirmed deletion.
- Read contracts use the completed GET audit. Mutation requests follow current
  Swagger and have **not** been live write-tested.
- The original worktree's existing PROJECT_STATE modification is separate and
  was not copied, overwritten, or included in this worktree.
- Delivery is patch-only. No commit, push, PR or merge is authorized for this task.

## Validation and release gates

- Baseline typecheck/build pass; lint and formatting have existing repository-wide
  failures, including UTF-16 `swagger.json` parsing. No automated test script exists.
- Coupons typecheck/build pass. Full lint retains the same 107 errors and 24
  warnings as baseline; formatting retains existing failures, with no new warned
  files. Coupon source passes focused lint/Prettier. Eight offline contract/domain
  check groups pass; no live writes or browser automation were performed.
- Static checks do not establish visual or live mutation correctness.
- Next engineering task: apply the patch to the exact base, perform user visual QA
  in Arabic/English (list/cards, filters, dialogs, keyboard and narrow widths),
  then separately authorize controlled live mutation verification before release.
- Existing Admin shell uses a fixed 260px sidebar at all widths. Coupons uses
  container-responsive cards and bounded dialogs, but the shared shell's mobile
  layout remains a separate limitation; no unrelated shell redesign is included.
- Coupons: actual multi-record sorting, exact date boundaries, null-limit business
  semantics, write responses and backend mutation authorization remain unverified.

## Other unresolved backend dependencies

- Subscription Plan `billingCycle` numeric meanings.
- Authenticated, per-user, persisted order notifications.
- Provider-Subscriptions Stage 3 contract; no implementation in this task.
