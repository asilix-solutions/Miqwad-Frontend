# BACKEND_VERIFIED_FACTS.md — Maqwad (مقود)

> **Purpose:** Stable reference for backend behavior that was verified through real requests, live probes, or production behavior and is unsafe to infer from Swagger alone.
>
> Use this file to prevent repeated rediscovery of known backend quirks.
>
> This file is **not** a replacement for Swagger and is **not** a complete API specification.
> Only record facts that were actually verified.
>
> If a fact becomes stale, update or remove it after re-verification.

---

## 1. General Integration Rules

### 1.1 Swagger is not the final source of truth

Across Maqwad, live behavior has repeatedly differed from Swagger in:

- response shapes,
- enum representation,
- number binding,
- date/time representation,
- supported query parameters,
- mutation responses,
- authorization/scoping behavior.

Therefore:

- inspect Swagger for request discovery;
- verify uncertain behavior live before building on it;
- isolate uncertain mappings behind adapters/helpers;
- never spread an unverified assumption across the UI.

---

### 1.2 Common response envelope

A common backend shape is:

```ts
{
  success: boolean;
  message: string | null;
  data: unknown;
  errors: unknown;
}
```

Paginated endpoints commonly use:

```ts
data: {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
```

However, **do not assume every endpoint is consistent**.

Known exceptions exist.

---

### 1.3 Page size

A safe project-wide list size is generally:

```text
PageSize <= 100
```

A live backend probe confirmed at least one endpoint rejects `PageSize=200`.

Do not assume all endpoints have identical pagination limits.

---

### 1.4 Date/time behavior

All backend dates are **UTC**, and most come **without an explicit timezone suffix**
(backend docs v2.0.2, `api-conventions.md` §4). Read them with `asUtcTimestamp`
(`src/shared/lib/utcTimestamp.ts`); the shared date formatters already do.

Do not blindly treat Swagger examples containing `Z` as proof that live responses are UTC-qualified.

Use the project’s established date handling utilities and verify endpoint-specific behavior when correctness matters.

**Orders `createdAt` is UTC (2026-12-14, owner observation, not a cloud probe):** a
tow request created a moment earlier showed "3 hours ago" for a user in Asia/Aden
(UTC+3) when the bare timestamp was read as local time. The tow module now reads
bare `createdAt` values as UTC (`asUtcTimestamp` in `tow-truck/lib/towTruckDate.ts`)
and sends date-filter bounds as UTC instants. Other dashboards that read bare order
dates as local time likely show the same shift; not changed yet.

List filters (docs v2.0.2, `pagination.md`): one `FilterBy`/`FilterValue` pair per
request plus one date range. Text fields match when they contain the value. A bare
`ToDate` day means its first instant, so send the end of the day (`dayBoundary`).

---

## 2. Authentication and Roles

### 2.1 Numeric role mapping

Verified internal role mapping:

```text
1 = Admin
2 = Dealer
3 = WorkshopOwner
4 = SalvageSpecialist
5 = TowTruckDriver
6 = Customer
```

Provider routing should use the established JWT/provider-type logic rather than inventing a parallel role system.

---

### 2.2 Login response

Verified login behavior includes an envelope whose `data` contains fields such as:

```text
id
fullName
email
phoneNumber
token
role
```

A verified login response did **not** include `isActive`/status.

Do not derive activation status from a field that login does not provide.

---

### 2.3 Phone login

Verified behavior:

- `POST /api/auth/phone/login` sends the code (see the drift note below).
- `POST /api/auth/phone/verify` performs verification.
- Phone login is for Customer and tow truck driver accounts; non-customer accounts were rejected during live verification.

Drift 2026-12-22: `/phone/login` now returns 404 on the test server and Swagger
lists `POST /api/auth/phone/login` instead. The web uses the new path since 2026-12-28
(GET probe that day: old path 404, new path 405; no code was sent live).

### 2.4 The two kinds of 401 (backend docs v2.0.2, `errors.md` §2)

- Empty body: token missing, invalid or expired → sign in again. LIVE-PROBED 2026-12-28
  with an invalid token: 401, empty body, `WWW-Authenticate: Bearer error="invalid_token"`.
- JSON body with `message`: the token is fine and the request was refused (for example an
  item of another user, seen live on conversations and attachments) → show the message,
  keep the session. The shared axios interceptor follows this since 2026-12-28.

---

### 2.4 Provider registration (owner-provided contract, 2026-12-10 — NOT yet live-probed)

Source: backend contract shared by the owner ("already live on main"). The
cloud sandbox cannot reach the test API, so treat this as unverified until a
live sign-up confirms it.

- `POST /api/auth/register/dealer` — dealers only. camelCase body: account
  (`fullName` ≤100, `email` ≤150, `phoneNumber` `009665XXXXXXXX`, `password`
  min 8 upper/lower/digit/special, `confirmPassword`, optional
  `identityNumber` ≤20 — correct spelling, the old endpoint used
  `idenityNumber`, `termsOfServiceAccepted: true`), business (`companyName`
  ≤200, `commercialRegister` 10 digits), tax (`taxRegistrationStatus` 1 =
  Registered / 2 = Not registered; `vatNumber` `^3\d{13}3$` required only when
  1, ignored when 2), national address (`city`/`district` ≤100, `street` ≤150,
  `buildingNumber` 4 digits, `postalCode` 5, `additionalNumber` 4), payout
  bank (`bankName` ≤100, `bankAccountHolderName` ≤200, `iban` `^SA\d{22}$`).
  Backend stores the address as "{building} {street}، {district}، {city}
  {postal} - إضافي: {additional}، المملكة العربية السعودية".
- `POST /api/auth/register` now REJECTS role 2 (Dealer) with 400 and no longer
  defaults `role`; it must be sent: 3 WorkshopOwner, 4 SalvageSpecialist,
  5 TowTruckDriver, 7 Driver (5/7 are mobile signups).
- Errors (same envelope, `success:false`): 400 validation → `errors` is a FLAT
  list of localized strings (no field keys); 400 business rule → `message`;
  409 duplicate email / phone / company name / VAT / commercial register →
  `message`. Language follows `Accept-Language`.
- Success 200: `data` = `{ id, fullName, email, userRole, … }`, no token
  (dealers: email OTP verification follows).
- Email OTP moved (Swagger + live route check, 2026-12-22):
  `POST /api/auth/register/dealer/verify` `{ email, otp }` and
  `POST /api/auth/register/dealer/resend-otp` `{ email }` exist (GET → 405).
  The old `/api/auth/verify-email-otp` is gone (404). Swagger has no verify
  endpoint for workshop/scrap; whether they need one is unconfirmed.
- `GET /api/profile/dealer` (Swagger re-read 2026-12-15, NOT live-probed):
  `DealerProfileResponseDto` = companyName, commercialRegister,
  taxRegistrationStatus (1/2), vatNumber, address (composed), city, district,
  street, buildingNumber, postalCode, additionalNumber, bankName,
  bankAccountHolderName, iban, shortNumber, latitude, longitude,
  businessAddressId, businessAddress, miqwadPercentage. `POST`/`PUT` take the
  same business/address/bank fields (+ optional shortNumber ≤50, lat/lng);
  `DELETE` exists. `PUT` replaces the whole record and requires every
  business/address/bank field, so a stored value that breaks the rules (e.g.
  commercialRegister "string") blocks every save (backend docs, 2026-12-22; no
  live PUT). What `null` does to shortNumber/lat/lng is undocumented.
  `PUT /api/profile`: an omitted field keeps its value, the text "clear"
  empties it. `GET /api/profile` itself is documented only as an
  untyped object; `PUT /api/profile` returns `ProfileResponseDto` (id,
  fullName, email, phoneNumber, address, city, identityNumber, emailConfirmed,
  isActive) and its body has no `phoneNumber`.

---

## 3. Users

### 3.1 User list shape

Verified user list fields include:

```text
id
fullName
email
phoneNumber
address
city
idenityNumber
isActive
roleId
createdAt
```

Important:

- the backend field is `roleId`, not `role`;
- `idenityNumber` is intentionally misspelled by the backend contract.

Keep raw backend spelling contained at the adapter boundary.

---

### 3.2 User filtering

Verified:

```text
FilterBy=roleId
```

works server-side.

Using:

```text
FilterBy=role
```

caused backend failure during verification.

Activation filtering uses textual boolean values:

```text
true
false
```

Do not assume `1/0` is accepted.

---

### 3.3 User activation

Verified endpoints use `PATCH`:

```text
PATCH /api/Users/{id}/activate
PATCH /api/Users/{id}/deactivate
```

Mutation responses may return `data:null`.

Refetch/invalidate instead of depending on a rich mutation payload.

---

### 3.4 Admin create user — Dealer (owner-provided contract, 2026-12-10 — NOT yet live-probed)

`POST /api/Users` (admin bearer token; others 401/403). `201` →
`{ success: true, message, data: { id, fullName, email, ... } }`. No password:
the backend emails the new user a welcome message with a set-password link.

For `role: 2` (Dealer) the nested `dealer` object is REQUIRED (400 without it):

```text
fullName (req, ≤100) · email (req, ≤150) · phoneNumber (opt, 009665XXXXXXXX)
identityNumber (opt, ≤20; spelled correctly here) · role: 2
dealer: companyName (≤200) · commercialRegister (^\d{10}$)
        taxRegistrationStatus (1 Registered | 2 Not registered)
        vatNumber (^3\d{13}3$, only when 1; ignored when 2)
        city (≤100) · district (≤100) · street (≤150)
        buildingNumber (^\d{4}$) · postalCode (^\d{5}$) · additionalNumber (^\d{4}$)
        bankName (≤100) · bankAccountHolderName (≤200) · iban (^SA\d{22}$)
```

- Dealers: do NOT send top-level `address` / `city` (backend builds them from
  the national address). Other roles: never send `dealer` (ignored).
- Errors: 400 `errors` = flat list of localized strings; 400 business rule
  (dealer missing, VAT missing while Registered) and 409 conflict (email,
  phone, company name, VAT number, commercial register) → `message`.
  Language follows `Accept-Language`.
- Frontend: `adminApi.createDealer` + `/admin/users/new-dealer`.
- Admin cannot edit dealer business/bank details yet (admin update endpoint
  lacks these fields).

---

## 4. Provider Profile

### 4.1 Profile image

Verified:

```text
GET    /api/profile/image
POST   /api/profile/image
PUT    /api/profile/image
DELETE /api/profile/image
```

Observed behavior:

- GET with no image → `404`, which means “no image”, not an application failure;
- POST is create-only and can return `409` if an image already exists;
- PUT replaces the existing image;
- DELETE returns success with `data:null`;
- response field is `url`;
- multipart field is `File`.

Established upload decision:

```text
GET
→ 404 => POST
→ existing image => PUT
```

---

### 4.2 Profile update

Verified `PUT /api/profile` behavior:

- `fullName` is required;
- omitting `phoneNumber` is safe;
- `null` does not behave the same as an empty string.

Do not send partial fields casually without checking the endpoint’s replacement semantics.

---

### 4.3 A dealer's own Miqwad percentage (live GETs, dealer tokens, 2026-12-31)

| GET (dealer token)                                             | No rate set       | Rate set (9%)         |
| -------------------------------------------------------------- | ----------------- | --------------------- |
| `/api/CommercialRates/dealer/{own id}`                         | 200, `data: null` | record with `rate: 9` |
| `/api/profile/dealer` → `miqwadPercentage`                     | `null`            | `9`                   |
| `/api/financial-accounts/me/summary` → `currentCommercialRate` | `0`               | `9`                   |
| `/api/profile`                                                 | field not sent    | field not sent        |

- The summary cannot tell "no rate" from a real 0%, so never use it for that.
  `useDealerCommercialRate` reads the CommercialRates record for both audiences.
- An explicit `0` is a valid rate (backend docs v2.0.2). An inactive rate hides
  the dealer's products like no rate; `isActive: false` was not seen live.

---

## 5. Working Days / Hours

Verified:

```text
PUT /api/profile/working-days
```

Behavior:

- `workingDays` and `workingHours` are both sent together;
- omitting one can clear it;
- backend storage for this field is not Unicode-safe;
- Arabic text was persisted as `?????`;
- ASCII values such as `Sat-Thu` / `09:00-18:00` are used for storage;
- Arabic is a presentation concern on the frontend;
- this endpoint is Workshop-only; Salvage/Scrap was rejected.

Do not send localized Arabic storage values unless the backend is fixed and re-verified.

---

## 6. Addresses

Verified `/api/Addresses` behavior:

- endpoint is JWT-scoped to the current user for provider-side use;
- provider `userId` should not be fabricated into the request body when the backend derives it from JWT;
- create works for provider roles.

Keep admin and provider scoping distinct.

---

## 7. Categories and Services

### 7.1 Categories

Verified real endpoints:

```text
GET    /api/Categories
POST   /api/Categories
GET    /api/Categories/{id}
PUT    /api/Categories/{id}
DELETE /api/Categories/{id}
```

Verified category payload uses a single:

```text
name
```

—not parallel `nameAr` / `nameEn` fields.

---

### 7.2 Category → Services relationship

Verified:

```text
GET    /api/Categories/{id}/services
POST   /api/Categories/{id}/services/{serviceId}
DELETE /api/Categories/{id}/services/{serviceId}
```

Important response-shape exception:

The GET relationship endpoint returns assigned services nested under:

```text
data.services
```

—not the normal paginated `data.items` shape.

Do not generalize the normal list envelope to this endpoint.

---

### 7.3 Services

Verified real service endpoints support self-join hierarchy through:

```text
parentServiceId
```

The taxonomy `Service` entity is **not** the same concept as an older priced provider-service/offering model.

Do not merge these concepts just because both were historically named “Service”.

Write contract (backend docs + Swagger, 2026-12-23; not probed with a live write):

- `POST /api/Services` requires `type` (1–7; 7 = General, 2 = Dealer) and, since backend
  v2.0.x (docs v2.0.2 + live Swagger 2026-12-28), **`serviceNames[]` instead of `name`**;
  unknown fields are not allowed. All or nothing; `data` is the **list** of created
  services in the order sent. PUT still takes `name`. More in fact §30.1.
- `PUT /api/Services/{id}` **replaces** `categoryIds` and `parentServiceId`:
  omitting them removes the stored values. Omitting `type` keeps it.
- `name` is unique **within its `type`** (case ignored), max 150. `409` = name used, or deleting a service that has
  active sub-services or providers offering it.
- Live GET: `type` is a number and `categories[]` comes with every list item.
  `GET /api/Services/{id}` needs an admin token (401 without one).

---

## 8. Brands and Models

Verified facts:

- Brand create/update requires `multipart/form-data` with `Name` (string, required);
- Brand image upload uses binary field `ImageFile` via `PUT /api/Brands/{id}` (or `POST /api/Brands`);
- Sending JSON body `{ name, image }` to `PUT /api/Brands/{id}` is rejected with 400 (`"بيانات غير صالحة."`, `"الاسم مطلوب."`) due to the `[FromForm]` model binder;
- Uploaded brand images are stored and returned as absolute HTTPS URLs matching `https://miqwad-test.runasp.net/brands/{guid}.png`;
- Submitting `PUT /api/Brands/{id}` with `FormData` containing only `Name` preserves the previously uploaded image URL;
- Updating a brand's image does not alter the brand ID, name, or existing model relationships;
- Model create includes `name` and `brandId`;
- Model writes use standalone `/api/Models/{id}` endpoints rather than nested write routes under Brands;
- Reads include `/api/Brands` and `/api/Brands/{brandId}/models`. All 40 catalog brands (IDs 9–48) currently have verified, resolving PNG manufacturer logos.

---

## 9. Provider Services / Dealer Products

Verified product/catalog work uses:

```text
/api/provider-services
```

for provider-scoped priced offerings.

The backend derives provider identity from JWT in the verified dealer flow.

Do not send `providerId` unless the current endpoint contract explicitly requires it.

Historical documentation around the meaning of `provider-services` has changed over time; inspect the current code and live contract before extending it to a new provider workflow.

---

## 10. Orders

### 10.1 Order type

Verified numeric query usage includes:

```text
OrderType=2
```

for salvage/scrap order flow.

This is a dedicated query parameter, not automatically equivalent to generic `FilterBy/FilterValue`.

---

### 10.2 Dealer orders

Verified dealer UI behavior is primarily read/display when no real action endpoints exist.

Do not expose “prepare”, “ship”, “deliver”, or similar actions unless the backend actually provides and authorizes them.

---

### 10.3 Order display quirks

Observed backend data required defensive frontend behavior, including:

- `trackNumber` may be null;
- list-level item counts may be unreliable compared with detail payloads;
- some financial values were temporarily derived client-side because the backend did not provide them.

Any temporary client-side financial calculation must remain clearly marked and should be replaced when the backend becomes authoritative.

---

### 10.4 Tow Truck Service Type and InterCity Filtering (Gate Verification)

**Verified behavior:**
- The current Swagger documentation and live API contract for `GET /api/Orders` support: `OrderType`, `Status`, `PageNumber`, `PageSize`, `SortBy`, `SortDescending`, `FilterBy`, `FilterValue`, `DateFilterBy`, `FromDate`, and `ToDate`.
- `GET /api/Orders` does **not** expose or document a dedicated server-side `TowTruckServiceType` query filter parameter.
- The order entity schema (`Order`) contains:
  - `towTruckServiceType`: Numeric enum (`1 = IntraCity`, `2 = InterCity`).
  - `intercityTowTruckDetails`: Object containing `roadId`, `originCityId`, `destinationCityId`, `originCityNameSnapshot`, `destinationCityNameSnapshot`, `receiverName`, and `receiverPhone`.
- There are no direct flat route/city snapshot fields on the root `Order` object; they reside exclusively within `intercityTowTruckDetails`.
- `totalPrice` represents the agreed, fixed price snapshotted from the predefined `Road.cost` at order creation.

**Frontend consequence:**
- The frontend currently queries `GET /api/Orders?OrderType=3` and performs client-side filtering on the loaded page batch (20 items) using `order.isInterCity`.
- This causes pagination distortion: `totalCount` and `totalPages` reflect all TowTruck orders rather than the filtered subset, and InterCity orders on subsequent pages are not discoverable without paginating through all orders.
- The frontend must NOT send an unverified `TowTruckServiceType` query parameter until the backend implements and publishes it.
- 2026-12-15 (live Swagger `/swagger/v1/swagger.json`): `GET /api/Orders` filters are `Statuses` (array of OrderStatus 1..5) and `ServiceTypes` (array of TowTruckServiceType 1..2). The singular `Status`/`ServiceType` are ignored (live test: all statuses returned). The tow queue sends `Statuses=<n>` / `ServiceTypes=<n>` and still flags any response with other statuses.
- A visible warning notice must remain in place to inform operators that the current view is scoped to the loaded page batch until server-side filtering is deployed.

**Re-verification trigger:**
Deployment of server-side `TowTruckServiceType` filter on `GET /api/Orders` with accurate pre-pagination `totalCount`.

---

## 11. Request Quotations / Scrap

The old `/api/Offers` scrap flow was retired in favor of request quotations.

Verified current flow includes:

```text
GET/POST/PUT/DELETE /api/request-quotations
```

with multipart writes.

### Critical numeric binder fact

Swagger described `Price` as a floating-point value, but live verification showed the backend binder accepted whole numbers and rejected decimal values in the tested flow.

A placeholder whole-number price was used as a compatibility workaround.

Do not assume the binder has been fixed without re-verification.

### Attachments

Verified attachment items are objects such as:

```ts
{
  filePath: string;
}
```

—not plain URL strings.

---

## 12. Invoices

### Rich read-only invoice contract

**Verified behavior:** Current live verification supplied by the user for the
Invoices migration (2026-09-12) supersedes the former four-field DTO. This entry
records that supplied evidence; it does not claim a new agent-authenticated probe.

- GET `/api/Invoices`: `{success,message,data:{items,pageNumber,pageSize,totalCount,totalPages},errors}`.
- GET `/api/Invoices/{id}`: the same rich invoice entity inside `data`.
- Identity: numeric `id`, real `invoiceNumber`, numeric `invoiceType`,
  `customerName`, `issueDate`, `supplyDate`, `itemCount`, encoded `qrCode`.
- `buyerId`, `sellerId`, `orderId`, and `orderNumber` can be null.
- `facilityInformation`: `name`, `taxIdNumber`, `commercialRegister`, `address`.
- `buyerInformation` can be null; otherwise it contains `name`, `vatNumber`,
  `address`, and `commercialRegister`.
- `items[]`: numeric `id`, `providerServiceId`, `price`, `quantity`,
  `grossAmount`, `netAmount`; `serviceName`, `providerName`; nullable `offer`
  and `offerName`.
- Totals: `subtotal`, `discountAmount`, `taxableAmount`, `taxRate`,
  `taxAmount`, and `totalPrice` are numbers.

Observed arithmetic is consistent with `grossAmount = price × quantity`,
`taxableAmount = subtotal - discountAmount`,
`taxAmount = taxableAmount × taxRate`, and
`totalPrice = taxableAmount + taxAmount`. Display server amounts rather than
recomputing financial truth from these observations.

`itemCount` appears to mean total quantity: three lines with quantities 6, 6,
and 3 return 15. Use `items.length` for line count. `offer` appears to be a
line-level monetary discount, not a percentage.

**Frontend consequence:** Use the real invoice number, rich parties, lines, and
financial summary. Preserve decimal money; do not default absent amounts to zero.
Dates have no timezone suffix; retain established date handling. The QR payload
is encoded text, not an image URL. Invoice type values 1 and 2 were observed but
their semantic names remain unverified. No payment/status fields or write UI are
justified by this read contract.

Swagger exposes PageNumber, PageSize, SortBy, SortDescending, FilterBy,
FilterValue, DateFilterBy, FromDate, and ToDate. Accepted filter field/value
semantics still need live confirmation before exposing filters. POST exists,
but no POST probe or invoice mutation is authorized for this migration.

**From the backend docs (2026-12-22, not live-probed):** `invoiceType` 1 =
Simplified, 2 = Standard. Miqwad is the seller on customer orders, tow orders and
subscriptions. The dealer is the seller on self-billed invoices
(`isSelfBilled: true`, one per dealer per paid order, only when both sides are
VAT-registered) and on standalone admin invoices. Admin sees all, newest first.

**List filters (read-only GETs on the test API with an admin account, 2026-12-22):**
`FilterBy=sellerId`, `buyerId` (both exact id match) and `isSelfBilled`
(`true`/`false`) return 200 with only matching rows; an unsupported field returns
400. `isSelfBilled=false` still includes standalone dealer invoices. The docs page
does not list these filters. Untested: a filter together with page 2+, sorting or
dates. No filter covers "any dealer" or a seller role.

**Re-verification trigger:** Changes to invoice DTOs, type semantics, QR encoding,
currency/timezone rules, filtering/sorting, or financial calculations. The API
does not provide a currency field; SAR remains the established frontend convention.

---

## 13. Advertisements

Verified Advertisement model is relatively flat:

```text
id
title
image
deepLink
isActive
createdAt
updatedAt
```

The backend did not justify the older campaign/placement/status/scheduling model.

Multipart boolean serialization was live-verified using textual:

```text
"true"
"false"
```

Do not recreate removed campaign concepts without a real backend model.

---

## 14. Subscription Plans

Verified plan shape includes:

```text
id
name
description
price
billingCycle
isActive
createdAt
updatedAt
```

Important:

- there is a single `name`;
- there is a single `description`;
- there are no verified `features`, `sortOrder`, or rich plan-status fields;
- `price` was verified as a true decimal;
- `billingCycle` is returned as a numeric value despite Swagger representing it differently;
- the exact semantic mapping of the numeric `billingCycle` values remains **unconfirmed** unless re-verified with the backend team;
- no plan DELETE endpoint existed in the verified contract.

Do not expose plan deletion until the backend provides it.

---

## 15. Dealer Offers

Verified Offer model represents a titled, date-windowed bundle of fixed-amount discount lines.

Verified behavior:

- lines target a provider-service ID;
- `discountAmount` is a true decimal;
- server computes values such as original/discounted prices;
- `providerId` is derived from JWT and is not part of the normal write payload;
- write dates use the verified project-specific bare-local format;
- PUT replaces the items array as a full replacement.

### Critical status fact

Backend `isActive` was not a reliable business-status indicator in the verified flow.

UI status must be derived from the offer date window according to the established helper.

### Critical mutation-response fact

Offer POST/PUT responses were observed to return stale/ghost item data.

Do **not** render authoritative post-mutation state directly from those mutation responses.

Use:

```text
mutation
→ invalidate
→ re-GET
→ render refreshed data
```

---

## 16. Conversations / multimedia — verified 2026-10-05

Evidence labels below distinguish live requests, Swagger, source and unknowns.
Tests used only authorized Scrap and Workshop test accounts and newly created
QA messages/media. Credentials and private message bodies are not recorded.

### Route surface and authenticated results

**VERIFIED BY LIVE REQUEST** on `https://miqwad-test.runasp.net`:

| Route                                               | Scrap              | Workshop                 | Observed result                                                                       |
| --------------------------------------------------- | ------------------ | ------------------------ | ------------------------------------------------------------------------------------- |
| GET `/api/Conversations`                            | 200                | 200                      | Paginated conversation summaries                                                      |
| POST `/api/Conversations`                           | 201                | Not independently tested | Creates conversation + initial message                                                |
| GET `/api/Conversations/{id}`                       | 200                | 200                      | Peer metadata + messages; also marks inbound messages read                            |
| POST `/api/Conversations/{conversationId}/messages` | 200                | 200                      | Persisted message DTO                                                                 |
| GET `/api/Conversations/messages/{messageId}`       | 200                | 200                      | Participant can read the message                                                      |
| PUT `/api/Conversations/messages/{messageId}`       | 200 own            | 200 own                  | Text edit persists; receiver editing sender's message returned 401                    |
| DELETE `/api/Conversations/messages/{messageId}`    | 200 own            | 200 own                  | Removed from history; subsequent message GET 404; receiver delete 401                 |
| GET `/api/Conversations/unread-count`               | 200                | 200                      | `data: { unreadCount: number }`                                                       |
| PUT `/api/Conversations/{conversationId}/read`      | 200                | 200                      | No request body; `data: null`; inbound unread clears                                  |
| POST `/api/Conversations/media`                     | 200                | 200                      | One multipart `File`; attachment DTO returned                                         |
| DELETE `/api/Conversations/media/{id}`              | 200 own unattached | 401 other's unattached   | Attached media deletion returned 400; post-message-delete media deletion returned 404 |

These results establish participant/ownership behavior for this pair only.
Non-participant access and all possible role combinations were not probed.
A 401 on a mutation can be ownership rejection, not necessarily token expiry.

### Request contracts

**VERIFIED BY SWAGGER**, with successful live payloads for the tested flows:

- Create conversation: `{ receiverId: number, message: string | null,
attachmentIds: number[] | null }`.
- Send message: `{ message: string | null, attachmentIds: number[] | null }`.
- Edit message: `{ message: string }`; documented length 1–2000. Attachment
  replacement is not in the documented edit DTO and is not implemented.
- Create/send text maximum: 2000 characters (Swagger). No boundary stress tests.
- Media: `multipart/form-data`, one binary **`File`**, capital F. Upload first,
  then use returned numeric IDs in **`attachmentIds`**. The upload is persisted
  before sending a message. Do not use Blob URLs or `mediaIds` in message JSON.
- List parameters: `PageNumber`, `PageSize` (documented 1–100), `SortBy`,
  `SortDescending`, `FilterBy`, `FilterValue`, `DateFilterBy`, `FromDate`, `ToDate`.
  Only page/size are used by this implementation; field/value semantics of the
  remaining parameters are **UNKNOWN**.
- Swagger documents upload 201; both roles actually returned **200**.

### Exact response structure

**VERIFIED BY LIVE REQUEST**:

```text
Envelope: { success: boolean, message: string, data: T, errors: null }
List data: { items: Summary[], pageNumber, pageSize, totalCount, totalPages }
Summary: { conversationId, receiverId, receiverName, phoneNumber,
           lastMessage, date, unreadCount }
Detail data: { conversationId, receiverId, receiverName, phoneNumber,
               messages: Message[] }
Message: { id, senderId, receiverId, message, isRead, isSent, date,
           attachments: Attachment[] }
Attachment: { id, originalFileName, filePath, contentType, type,
              fileSize, createdAt, userName }
```

- IDs, counts, `fileSize` and `type` are JSON numbers; `isRead`/`isSent` booleans;
  names, paths, content, MIME and dates strings. Successful tests had `errors:null`.
- Media-only message text can be empty; request text can be null. No attachment
  thumbnail, duration, dimensions, participant avatar/role, edited timestamp,
  edited indicator or deletion marker was observed. Do not fabricate these.
- **SWAGGER DOCUMENTED nullable**: message, attachment array, attachment filename,
  path, MIME and userName. Adapters also tolerate null peer names/phone/preview
  and the historical bare-array empty list. The current live list
  was paginated; the historical array compatibility is not a new live finding.
- Immediate message responses used UTC `Z`; subsequent GET dates omitted the
  timezone suffix. Preserve established date parsing; timezone meaning is
  **UNKNOWN** for bare timestamps.
- `isSent` is perspective-dependent in the tested responses. Identify ownership
  using `senderId === currentUserId`, not `isSent`.
- Attachment `type:8` occurred for both images and audio. Swagger enumerates
  numeric values 1–8; meanings are **UNKNOWN**. Render using `contentType`.

### Supported flows and media lifecycle

**VERIFIED BY LIVE REQUEST**:

- PNG (`image/png`) and WAV (`audio/wav`) upload successfully.
  Tiny non-sensitive image files and a short silent PCM WAV were used.
- Text-only, image-only, two images + text, and audio-only messages persist and
  are readable by the opposite role. Scrap and Workshop both sent audio-only.
- Audio + text returned 400; empty text + no attachments returned 400.
- Direct unauthenticated GET of the returned test media URLs succeeded (200,
  matching MIME/byte count). **Do not claim these URLs enforce private access.**
  Backend clarification is needed before treating attachments as access-protected.
- Own unattached upload deletion returned 200; the other participant received 401. Deleting an attached upload returned 400 and left its message intact.
  After deleting its message, media deletion returned 404. This does not prove
  physical storage erasure, retention policy, or hard-versus-soft DB deletion.
- There is no conversation DELETE in current Swagger. Empty QA conversation
  `10019` remains after removal of all created messages.

**UNKNOWN**: JPEG live acceptance. An earlier draft claimed JPEG was tested, but
no concrete request/response evidence was recoverable; the 2026-10-06 review
removed JPEG from the upload allowlist without repeating live writes. General
Swagger multipart support does not prove JPEG acceptance.

**UNKNOWN**: other MIME/extension acceptance (including MP3/WebM/Ogg/MP4), video,
PDF/documents, size/count limits, audio duration limit, MediaRecorder-compatible
formats, orphan retention/automatic cleanup, physical deletion semantics.

**VERIFIED BY SOURCE CODE** for the new shared frontend:

- Composer exposes only the two live-tested MIME types. Audio is offered as
  one separate attachment without text; this is a UI policy, not a verified
  backend one-audio/count limit. No microphone/recording capability is claimed.
- Drafts distinguish local File/Blob URL from uploaded server attachment ID.
  Upload timeout is 120 seconds, progress comes from Axios, and no multipart
  boundary is manually set. Successful uploads are reused after definite failures.
- Mutations disable the shared interceptor's automatic 401 replay. Unknown
  delivery (timeout/network/5xx/unexpected contract) locks automatic resending;
  users must refresh/review before explicitly discarding the local draft.
- Removing an uploaded draft reference or leaving the page does **not** silently
  delete server media. The UI states this; orphan cleanup is a remaining lifecycle
  limitation. Blob previews are revoked on removal, confirmed send and unmount.
- Only own text-only messages expose editing; own messages expose confirmed
  deletion. Failed edits retain text. No optimistic message deletion.

### Blocking users — SWAGGER-CHECKED 2026-12-22, NOT LIVE-PROBED

- `POST /api/Conversations/block/{userId}` and `/unblock/{userId}`, no body.
  Documented: 409 already blocked, 404 not blocked or no such user, 400 when
  sending either way across a block. Phone numbers are hidden between the two.
- `GET /api/Conversations/blocked-users` (paged): `{ id, blockedUserId,
blockedUserName, phoneNumber, blockedAt }`, only users the caller blocked.
- Conversation summary and detail carry one boolean, `isBlocked`. An earlier
  announcement described `isBlockedByMe` / `isBlockedByOther`; Swagger has neither.
- **INFERRED**: `isBlocked` is true in both directions, so "flagged but not in my
  blocked list" is shown as blocked by the peer (`chat/lib/blockState.ts`). If the
  flag covers only my own blocks, that notice never appears and the peer's block
  surfaces as the backend's 400 message under the composer.
- Blocks are not pushed over SignalR; the chat re-reads on focus, refresh and a
  rejected send. **UNKNOWN**: whether editing an old message works across a block.
- Checks: `scripts/check-chat-blocking.cjs`.

### SignalR, cache and read behavior

**VERIFIED BY LIVE REQUEST**: authenticated `/hubs/chat` `ReceiveMessage` events
arrived at the recipient with:

```text
{ id, conversationId, senderId, senderName, receiverId, content, sentAt,
  attachments: Attachment[] }
```

- LongPolling succeeded for both test connections. The Node probe's initial SSE
  handshake failed; production/browser transport selection was not changed.
- No sender echo, edit/delete/read event was observed in the controlled probe.
  Their absence is not proof the backend can never emit such events.
- GET detail itself marked inbound messages read. Background preload of unopened
  conversations is therefore unsafe for unread UX.
- REST sends remain independent of hub connection status. The client's connection
  is not evidence that the peer is online.

**VERIFIED BY SOURCE CODE**: both portals share one chat UI/API. TanStack Query
owns server messages, summaries and unread state; Redux only owns connection
state. REST and hub merge by numeric message ID, never content/time windows.
Missing-ID/legacy events invalidate queries instead of inventing IDs. Queries
are user-scoped; only visible selected history is enabled. Refresh, focus and
reconnect reconcile server snapshots; no polling is introduced. Logout retains
existing hub teardown/cache clearing. Offline adapter assertions passed both
REST/event arrival orders and preservation of confirmed read state.

**2026-10-06 review — VERIFIED BY SOURCE CODE, no new live requests**:

- Selection and draft identity use conversation IDs; a new recipient uses a
  separate temporary recipient key until creation succeeds. Draft data stays in
  memory for the mounted account session, not across reloads or route unmounts.
- Duplicate ReceiveMessage creation events preserve existing REST content and
  attachments. Confirmed local deletions have session-local tombstones, preventing
  delayed creation events from resurrecting deleted messages while mounted.
  Late REST edit/send responses also respect confirmed-deletion tombstones.
  No edit/delete event name or remote event ordering is assumed.
- Only a selected, visible detail query is enabled. Disabled histories are not
  refetched by active-query invalidation. Detail retries are disabled, and
  requests are cancelled when hidden/switched/unmounted. Cancellation cannot
  undo an already processed server read. Conversation-wide read semantics cannot
  guarantee that only messages already painted on screen are marked read.
  A successful detail GET invalidates list/unread counts independently of PUT read.
- Offline current-source tests covered both attachment arrival orders, stale
  creation events after edit/delete, partial upload retry without repeating a
  successful upload, uncertain POST suppression, per-conversation drafts,
  audio/text restriction, Blob URL cleanup, unmount during upload, and disabled
  history invalidation with the actual TanStack QueryObserver.
- Prior documentation records controlled message/media cleanup and remaining
  empty conversation `10019`. Retained scripts show the cleanup logic; raw live
  response logs were not recovered. Cleanup was not repeated in this review,
  and physical media erasure remains UNKNOWN.

**NOT TESTED in a browser**: live component rendering, playback, RTL, mobile,
keyboard interaction, reconnect/HMR lifecycle, failed-upload interaction and
logout while a request is pending. Local browser tooling was unavailable;
Cloud Browser denied localhost with `ERR_BLOCKED_BY_CLIENT`. These remain QA gates.

---

## 17. Notifications

The previously verified notification implementation was **not** a production-grade persisted user notification system.

Observed behavior at that time:

- SignalR hub path: `/hubs/notifications`;
- test event: `TestNotification`;
- payload included fields such as:
  - `type`
  - `title`
  - `message`
  - `sentAt`
- no verified notification ID;
- no verified persisted read/unread state;
- no verified order reference in the payload;
- no verified per-user targeting;
- test broadcast was effectively global;
- the hub was observed without the required authenticated targeting behavior.

Therefore:

Do not treat the historical Scrap notification shell as proof that real order notifications exist.

**Update 2026-12-17 (documented, not yet live-verified):** the backend team's
"Frontend: Notifications reference" (backend main `a3eb13d`) defines real
per-recipient events on `/hubs/notifications` (admins: tow-truck lifecycle;
salvage specialists: salvage `NewOrder`), `?lang=ar|en` on the hub URL,
localised `title`/`body` on events that also push, and `orderType` on every
order event. Negotiate without a token returns 401 (probed 2026-12-17), so
the hub is authenticated. Still no persisted notifications REST API and no
web FCM platform (`DevicePlatform` = 1 Android, 2 iOS).

**Update 2026-12-22 (documented, not yet live-verified):** the owner made the
backend docs site (`miqwad-documentation.runasp.net/en/v1/`, page
`notifications`) the reference for every backend change. Its reference adds
web recipients beyond tow/salvage: admins get spare-parts `NewOrder`,
`RefundFailed`, `OrderWaitingForDriver`, `AccountRegistered`; dealers get
spare-parts `NewOrder`/`OrderCancelled`, `DealerInvoiceIssued`, `OrderDeleted`,
`PayoutRecorded`/`PayoutVoided`; workshops/salvage specialists get subscription
events (+ workshop `RatingReceived`); every user gets `NewChatMessage` and
own-account events (`AccountDeactivated` = sign out, show the note). Its header
still says backend `a3eb13d`, so whether all of it is deployed on the test
server is unconfirmed. Still one hub only (`/hubs/notifications`; `chat` and
`tracking` are separate hubs, probed 2026-12-21) and no notification history.

**Update 2026-12-31 (docs v2.0.2 §2.17, not live-verified):** `ServiceUpdated` is sent when an
admin changes a catalogue name, its parent or its categories (also from `POST /api/sync/service`
and the category link endpoints). Recipients: every active user with an offering for that service,
even an inactive offering; nobody else. Payload `serviceId, serviceName, changes[]` plus localised
`title`/`body`; `body` has one line per change (`\n`). Saving without a real change sends nothing.
**There is no event for adding a name** (`POST /api/Services`), so providers are not told about new
names. Requested from the backend team.

A production notification implementation requires re-verification of:

- authenticated hub connection,
- per-user targeting,
- persisted notification REST API,
- read/unread state,
- reference/order ID,
- real event emitted from business workflows.

---

## 18. Mutation Response Safety

Project-wide lesson:

Do not assume a successful POST/PUT response is always the newest authoritative entity representation.

Where backend behavior is uncertain or known to echo stale data:

```text
mutate
→ invalidate query
→ re-fetch
→ render server truth
```

Prefer this pattern over tightly coupling UI state to mutation response shape.

---

## 19. No False Product Behavior

If the backend lacks:

- DELETE,
- update,
- lifecycle transition,
- persisted notification,
- presence,
- filtering,
- relationship data,
- or another capability,

the frontend must not invent it.

Allowed product handling:

- hide unavailable action;
- clearly disable it;
- show a deliberate “coming soon” state when product-appropriate.

Never create a working-looking control backed only by mock behavior in a production/live section.

---

## 20. Adding a New Verified Fact

Add a fact to this document only when one of these is true:

1. observed through a live backend request;
2. proven through current production behavior;
3. confirmed by current backend implementation/team and reflected in the current product contract.

Use this format:

```md
### Fact name

**Verified behavior:**
...

**Frontend consequence:**
...

**Re-verification trigger:**
...
```

Do not record guesses as facts.

If uncertain, put the issue in `PROJECT_STATE.md` as a blocker/question instead.

---

## 21. Admin Coupons

### LIVE VERIFIED — reads and query behavior

**Verified behavior:** The pre-implementation Admin GET audit (2026-09-23),
provided in the approved Coupons task, observed:

- GET `/api/Coupons`: `{success,message,data:{items,pageNumber,pageSize,totalCount,totalPages},errors}`.
- GET `/api/Coupons/{id}`: the same Coupon entity in `data`.
- Entity: numeric `id`, `discountPercentage`, `minimumOrderAmount`, `usageLimit`,
  `usedCount`; `code`, `startDate`, `endDate`, `createdAt`; boolean `isActive`.
  `minimumOrderAmount` was observed null. Preserve Swagger's wider nullable
  contract for `code`, `minimumOrderAmount`, `usageLimit`, and `endDate`.
- An enabled coupon had already expired: `isActive` is administrative activation,
  not proof of temporal validity or remaining usage.
- Dates have no timezone suffix. The frontend preserves bare-local calendar/time
  values, following existing date handling; it does not append `Z`. Unchanged
  edit dates retain the original seconds/fractional precision.
- Nonexistent detail: HTTP 404, `success:false`, `data:null`, `errors:null`.
- `FilterBy=code&FilterValue=<full or partial code>` works; a nonmatching value
  returns an empty page. `FilterBy=isActive&FilterValue=true|false` works.
- `FilterBy=discountPercentage` and invalid filter fields returned HTTP 400.
- `DateFilterBy=createdAt` with `FromDate`/`ToDate` was tested successfully.
  `startDate`/`endDate` date queries were accepted; precise boundaries remain
  unverified. The UI exposes only created-at ranges.
- `SortBy=createdAt|endDate|usedCount` was accepted with `SortDescending`.
  One returned record proves field acceptance, not multi-record sort correctness.
- Beyond-last-page requests return HTTP 200, empty items and correct totals.

**Frontend consequence:** Use server pagination and recover an out-of-range page
with one bounded re-read. Code search and activation are alternative modes because
there is only one documented generic filter pair; do not invent combined filters.
Derive temporal status separately from activation and display usage independently.
Null limits/expiry are shown as “not set”, not as verified unlimited/never-expiring
semantics. No discount-percentage filter is exposed.

### SWAGGER DOCUMENTED — NOT LIVE-MUTATION-VERIFIED

Swagger request schemas were re-inspected on 2026-09-23. These are documentation
facts, not observed write behavior:

- POST `/api/Coupons`: `code` required, 1–50 characters;
  `discountPercentage` required, 1–100; `startDate` required date-time;
  nullable `minimumOrderAmount` (at least 0.01 when supplied), `usageLimit`
  (integer 1–2147483647), and `endDate` (date-time). **No `isActive` field.**
- PUT `/api/Coupons/{id}` uses the same rule/date fields. Since the live Swagger of
  2026-12-28 **`code` is required** there too (it was not accepted in September); still
  no `isActive`. The frontend resends the stored code unchanged.
- PATCH `/api/Coupons/{id}/toggle-active` has no request body.
- DELETE `/api/Coupons/{id}` exists. Its live response and deletion constraints
  remain unverified.
- Read DTOs document nullable code/minimum/usage limit/end date. Page size is
  documented as 1–100. Frontend page choices are 10/20/50.
- Write responses are not treated as authoritative entities. Validate the success
  envelope, invalidate the affected lists/detail and re-GET. No live write probe
  was performed during implementation. Runtime write validation and response
  compatibility remain a release gate.

**Re-verification trigger:** Write deployment, date/timezone or boundary semantics,
multiple simultaneous generic filters, null business semantics, authorization,
sort correctness with multiple records, or any DTO/envelope change.

## 22. Transactions / Dealer Balances

### LIVE VERIFIED — supplied pre-implementation audit

The approved task reports GET `/api/transaction` returning
`{success,message,data:{items,pageNumber,pageSize,totalCount,totalPages},errors}`;
PageNumber starts at 1 and PageSize is at most 100. Missing detail and dealer
lookup return 404. GET `/api/transaction/dealer/{dealerId}` returns a single
entity, not a collection. Users filtered with `FilterBy=roleId&FilterValue=2`
return Dealer users. These are the supplied prior audit findings, not new
authenticated probes during this implementation.

### BACKEND BUSINESS CLARIFICATION — 2026-09-29

- `balance` is the FINAL stored balance; POST and PUT set/replace it. No delta,
  deposit, withdrawal, settlement, payment history, or ledger semantics.
- Currency is SAR. Display formatting does not round or alter the write value.
- `dealerId` is `Users.id` for `roleId=2`; there is no separate Dealer identity.
  The existing Users adapter calls the wire `roleId` field `role`.

### SWAGGER DOCUMENTED — re-read 2026-09-29, NOT LIVE-MUTATED

- Entity: `id`, `dealerId` (int64); nullable `dealerName`; `balance` (double);
  `isActive` (boolean); `createdAt` and nullable `updatedAt` (date-time).
- POST `/api/transaction`: required `dealerId`, `balance`.
- PUT `/api/transaction/{id}`: required `balance`, plus `isActive` (always sent
  explicitly by this UI). No dealer reassignment field.
- Neither write DTO specifies a minimum balance: negative/fractional finite
  numbers are accepted by the form, without client arithmetic or rounding.
- POST documents 200/201, PUT 200 with entity envelope; DELETE 200 with a
  Task-shaped `data` envelope. Validate success and refetch; do not display the
  mutation body as financial truth. No live POST/PUT/DELETE was performed.
- Generic filter/sort parameters are documented but their semantics are not
  proven; only pagination is exposed. Nullable page `items` is tolerated only
  when totalCount is zero, never used to conceal a populated response failure.
- Bare date strings retain existing formatting; no timezone suffix is appended.

### IMPLEMENTATION ASSUMPTION — V1, not backend uniqueness proof

One record per Dealer is a conservative UI policy isolated in
`createDealerBalance.ts`. Before POST, re-read the selected User (must still
be roleId=2) and perform an uncached dealer lookup. Existing record blocks POST
and offers editing; only a JSON failure-envelope 404 with null data establishes
absence. Other errors abort. The loaded list is an additional local warning,
not a complete uniqueness index. A concurrent external creation can still race
this preflight: backend uniqueness enforcement is unconfirmed.

Transactions has no dedicated permission in the current frontend permission
registry. The route remains inside the authenticated Admin/super_admin role
guard; server write authorization is still the security boundary. No unrelated
permission is substituted. Production availability is LIVE, independent of mocks.

**Re-verification trigger:** live mutation behavior, concurrency/uniqueness,
permission deployment, new query semantics, or DTO/currency/timezone changes.

## 23. Dealer Finance & Payouts (DOCUMENTED, NOT LIVE-VERIFIED)

Source: backend "Frontend Integration Guide: Dealer Finance & Payouts" (Dec 2026,
ADR-0074..0078), implemented in `src/modules/dealer-finance/api/dealerFinanceApi.ts`.

- 2026-12-08: the first guide's `/api/dealer-finance/*` and `/api/dealer-payouts`
  were never deployed (bare 404, absent from Swagger v1). The guide was replaced
  on 2026-12-09 by the routes below.
- Account routes: `/api/financial-accounts/{account}` + `/summary`, `/sales`,
  `/sales/{orderItemId}`, `/sales/export`, `/trend`, `/top-products` (`sortBy`
  1 Earnings, 2 Sales, 3 Units), `/statement`, `/statement/pdf`, `/transactions`.
  `{account}` = `me` for a Dealer (Admin calling `me` → 403) and the dealer's
  user id for an Admin; these routes take no `dealerId`. Unknown account → 404
  `FinancialAccount.NotFound`. `GET /api/financial-accounts` = Admin accounts list.
- Payouts: `GET /api/payouts` (Admin must send `dealerId`, else 400
  `Dashboard.DealerRequired`; Dealer's is ignored), `GET /api/payouts/{id}`,
  `POST /api/payouts` (multipart `DealerId, Amount, PaidAt, Reference, Notes?,
  Receipt?`, 201 with allocations, oldest earned first, last may be partial),
  `POST /api/payouts/{id}/void` with JSON `{ reason }` (≤500; 409
  `DealerPayout.AlreadyVoided`). Voided payouts stay listed with `status` 2,
  `voidedAt`, `voidReason`.
- `balanceDue` can be negative (a paid sale reversed later) → shown as "owed to
  Miqwad". Statement adds `reversals` and `voidedPayouts`; closing = opening +
  earnings − reversals − payouts + voided. Past months never change.
- Transactions: `type` 1 Earning (+), 2 Earning reversed (−), 3 Payout (−),
  4 Payout voided (+); signed `amount`; `balanceAfter` counts every row even when
  filtered; corrections are new rows pointing back via `reversesEntryId`.
- Envelope `{ success, message, data, errors }`; `message`/`errors[]` already
  localised via `Accept-Language`. Money = pre-VAT SAR, 2 decimals. Dates UTC.
- Filters `from`/`to` = inclusive `YYYY-MM-DD`; statement months are UTC months
  and `periodEnd` is exclusive. Trend returns only periods with sales.
- Enums: sale status 1 PendingDelivery, 2 Earned, 3 PaidOut; trend 1 Day,
  2 Week (Sunday), 3 Month. Unknown enum values fail the adapter (no guessing).
- CSV export and statement PDF are files (not the envelope); errors come back as
  the JSON envelope. Export >10,000 rows → 400 `DealerFinance.ExportTooLarge`.
- Writes are sent with `_retry: true` (no interceptor replay) and every finance
  query is invalidated after settle.
- Testing shares its database with Production. Seed dealer: user id 33
  (`SEED-D2-*` orders, `SEED-TRX-*` payouts); expected figures in the guide §7
  (balanceDue 998.30 as of 2026-12-08). Never record or void payouts there
  without the backend team's go-ahead.

- 2026-12-11: multi-status / multi-type filters are combined on the client
  (one request per value, `api/financeMultiFilter.ts`) because the guide binds a
  single `status` / `type`. If the backend starts accepting arrays (requested),
  switch that one file. No list PDF on the server: sales/transactions PDFs are
  built in the browser.
- 2026-12-21 (backend list-filter update of 2026-12-14, confirmed in live
  Swagger on the test server): `/summary`, `/sales`, `/sales/export`, `/trend`,
  `/top-products` take `Statuses` (array, DealerSaleStatus 1..3) and
  `/transactions` takes `Types` (array, DealerLedgerEntryType 1..4), sent as
  repeated keys (axios `paramsSerializer: { indexes: null }`). The old singular
  `status` / `type` are silently ignored (unfiltered data), so the client
  fan-out was removed: every selection is one request and the server's totals /
  paging / ranking are used as they are. Unknown values return 400.

**Re-verification trigger:** first live GET with a dealer and an admin token
against dealer 33's expected figures; check that `Content-Disposition` is exposed
cross-origin in production (CSV and PDF filenames fall back if not).

### 23.1 Admin Suppliers (owner-provided contract, 2026-12-10 — NOT live-probed)

Implemented in `src/modules/dealer-finance/api/suppliersApi.ts`. Admin only
(401/403 otherwise), same envelope; `message` localised by `Accept-Language`.

- `GET /api/suppliers/summary` → `totalOutstandingPayables` (sum of positive
  balances due), `purchasesThisMonth` (net of reversals), `paymentsThisMonth`
  (net of voids), `unpaidSales` (a COUNT of received sale lines), `monthStart`,
  `monthEnd` (exclusive, UTC month), `currency`.
- `GET /api/suppliers?search=&isActive=&hasOutstandingBalance=&pageNumber=&pageSize=`
  → paged `{ items, pageNumber, pageSize, totalCount, totalPages }`. `search` ≤100
  chars (company name / full name / phone, contains); `pageSize` 1..100;
  out-of-range → 400 with `errors`. Ordered by name; no sort/period params;
  figures all-time. Item: `id` (= dealer user id), `name` (company or full
  name), `phoneNumber`, `email`, `isActive`, `totalPurchases`, `totalPaid`,
  `outstandingBalance` (= purchases − paid, CAN be negative), `unpaid0To30Days`,
  `unpaid31To60Days`, `unpaid61To90Days`, `unpaidOver90Days`, `currency`.
- `GET /api/suppliers/{id}` → item fields + `fullName`, `companyName`,
  `vatNumber`, `commercialRegister`, `address`, `city`, `pendingDelivery` (not
  payable yet), `oldestUnpaidSince` (null when settled). 404 when not a dealer.
- The adapter treats empty strings as missing and defaults a missing currency
  to SAR; any wrong type fails the parse (no silent zeros).

- 2026-12-10 additions (owner-provided, live per backend, not probed here):
  items and details carry `commercialRate` (active % or `null` = no active rate
  → 0% at checkout; an inactive record still exists in CommercialRates but shows
  `null` here); list filter `hasCommercialRate=true|false` (combines with the
  others, `totalCount` respects it); summary `suppliersWithoutCommercialRate`
  (non-deleted dealers incl. inactive accounts with no active rate). Missing keys
  are tolerated (shown as "—").

**Re-verification trigger:** first live GET with an admin token: check dealer 33
appears with the figures of §23, a negative-balance dealer keeps its minus, and
the 400 text for `pageSize=101`.

### 23.1.1 Paying a supplier (guide §8.4, owner-provided 2026-12-16 — NOT live-probed)

- No supplier-payment endpoint: `POST /api/payouts` (multipart) with `DealerId` =
  supplier id; void `POST /api/payouts/{id}/void {reason}`.
- Two figures: `outstandingBalance` (`GET /suppliers/{id}`, purchases − paid,
  includes paid orders not received) vs `balanceDue` (`GET /financial-accounts/{id}`,
  received sales − payouts) = the payout cap. Example Dealer2 on Testing:
  2,483.30 vs 998.30 (1,485.00 in delivery).
- Button enabled only when `balanceDue > 0`. `400 DealerPayout.ExceedsBalance`
  message includes the available amount → reload `balanceDue`, keep dialog open.
  The frontend cannot read error keys from this envelope, so any 400 re-reads it.

### 23.2 Commercial rates / Miqwad commission (owner-provided contract, 2026-12-10 — NOT live-probed)

Implemented in `src/modules/dealer-finance/api/commercialRatesApi.ts`. Admin,
Bearer token, usual envelope with localised `message`.

- `GET /api/CommercialRates/dealer/{dealerId}` → `{ id, dealerId, dealerName,
  rate, isActive, createdAt, updatedAt }`. **Changed 2026-12-21 (backend
  System Update):** a dealer with no rate now returns 200 with `data: null`
  (was 404). A 404 now means the user does not exist or is not a dealer and is
  shown as an error. The old "404 = not set" workaround was removed. Admin: any
  dealer; Dealer: only their own (the dealer UI still reads `/api/profile`).
- `PUT /api/CommercialRates/dealer/{dealerId}` body `{ rate, isActive? }`
  (isActive defaults true) creates or updates; 200 with the record. 404 here =
  dealer not found. 400 validation errors come back in `errors[]`.
- `GET /api/CommercialRates?pageNumber&pageSize` (paged list) exists; unused.
- Rules: rate 0..100, ≤2 decimals; null/no record = not configured; 0 is valid;
  while a dealer has no ACTIVE rate (none or inactive) its products are hidden
  from the public store and the warehouse page; Miqwad adds the rate on top of the dealer price;
  a change applies to new orders only.
- Open: whether the dealer profile `miqwadPercentage` is null or the value while
  the record is inactive.

**Re-verification trigger:** first live GET for a dealer with and without a
record, then (with owner approval, test dealer only) one PUT.

---

## Dealer discounts (formerly Offers) — 2026-12-09

- Live Swagger (shared by the owner): `GET/POST /api/Discounts`, `GET/PUT/DELETE
  /api/Discounts/{id}`, `GET /api/Discounts/active`, `GET /api/Discounts/provider/{providerId}`.
  Same DTOs as the old `/api/Offers` (`title, startDate, endDate, items[{providerServiceId,
  discountAmount}]`); list supports the standard paging/sort/filter query params.
  `/api/Offers` no longer serves the dealer list.
- Backend "Discount API guide" (2026-12-09, document, not live-probed): route
  `/api/discounts`; flat SAR `discountAmount` per item (not %); `title` optional,
  max 250, no description; `startDate`/`endDate` are UTC ISO and `startDate <
  endDate`; items must be the dealer's own active services, no duplicates;
  `pageSize` default 10, max 100; DELETE is a soft delete; PUT soft-deletes
  removed items, updates kept ones, adds new ones; errors in `errors[]`
  (400/401/404/409, 201 on create); `/active` is anonymous. Storefront uses
  `/api/public/discounts` with `activeDiscount {name, discountAmount}`, final
  price `max(0, price - discountAmount)`; `/api/public/offers` and the `offer`
  field are deprecated.

## 24. Warehouse (`/api/warehouse`) — 2026-12-15 (SWAGGER-CHECKED, NOT LIVE-PROBED)

- Source: owner-provided backend guide + live Swagger
  (`miqwad-test.runasp.net/swagger/v1/swagger.json`, fetched 2026-12-15); both agree.
- GET only, Admin only. `/summary?DealerId&LowStockThreshold`,
  `/stock?Search(≤100)&DealerId&ServiceId&IsActive&StockStatus&LowStockThreshold&PageNumber&PageSize(≤100)`,
  `/dealers?Search&LowStockThreshold&PageNumber&PageSize`. Standard envelope + paged result.
- `stockStatus` int enum 1 InStock, 2 LowStock, 3 OutOfStock. Rule: qty ≤ 0 → out;
  1..threshold → low; above → in. Threshold default 5, range 0..1,000,000.
- Stock rows sorted lowest quantity first; dealer rows by name (server side).
- No warehouse table: stock = `ProviderService.Quantity`, lowered by issuing an invoice.
- **2026-12-28 (docs v2.0.2, Swagger and live 404): `/summary` and `/dealers` were
  removed. `GET /api/warehouse/stock` is the only endpoint left**, and it lists only
  dealers with an active commercial rate. The page and the dashboard rows count each
  status from `totalCount` of `/stock?StockStatus=…&PageSize=1`; total quantity, total
  value and per-dealer totals have no source any more, so they are not shown. The
  dealer picker uses `GET /api/suppliers?HasCommercialRate=true`.


## 25. Own profile edit (`PUT /api/profile`) — 2026-12-17 (SWAGGER-CHECKED, NOT LIVE-PROBED)

- `UpdateProfileRequestDto`: `fullName` required (1..100); `address` (≤250),
  `identityNumber`, `city` nullable/optional. No `phoneNumber` field — the phone
  changes only via `POST /api/profile/change-phone-number` (+ `/verify`, `code`
  exactly 6 chars).
- Stored phones look like `00966594168350` (seen live in the header and owner
  screenshot); the frontend sends the new phone in the same `00966` form.
- `PUT /api/profile/working-days` returns `WorkshopProfileResponseDto` (adds
  `workingDays`, `workingHours`, `rating`, `ratingCount`, `subscription`); GET
  `/api/profile` is documented as `object`, so those fields are read defensively.

## 26. Provider's own subscription — 2026-12-17 (SWAGGER-CHECKED, NOT LIVE-PROBED)

- `GET /api/ProviderSubscriptions/active` (no params, user from JWT) →
  `ProviderSubscriptionResponseDto` {id, userId, userFullName, subscriptionPlanId,
  subscriptionPlanName, startDate, endDate, status (int enum [1,2], names not
  exposed), invoiceId?, createdAt, updatedAt}. Documents 404.
- `GET /api/ProviderSubscriptions/user/{userId}` paginated history (same DTO).
- `GET /api/SubscriptionPlans/{id}` plan DTO now: name, description, price,
  taxRate, taxAmount, totalPrice, durationInDays, isActive (no `billingCycle`).
- Provider buy/renew = `POST /api/ProviderSubscriptions/checkout`
  {subscriptionPlanId, chargeId, paymentMethod} — needs a gateway charge.
- LIVE-PROBED 2026-12-31 with a scrap token: checkout → 400 "Provider profile is incomplete.
  Company name, VAT registration number, and address are required…", answered before the
  payment is checked (the charge was unpaid). `/profile/dealer` → 403 for scrap. No documented
  write lets workshops or scrap accounts set those fields.
- `POST /Payments/create` works for a scrap token (sandbox `chargeId` + `checkoutUrl`);
  `GET /Payments/verify?tap_id=` then returns `paid`.
- Plan create/update body: `name`, `description?`, `price` (before VAT), `durationInDays` ≥ 1
  (required). `billingCycle` is gone (Swagger 2026-12-31).
- `/workshop/subscription` and `/scrap/subscription` do NOT exist (mock-only).

## 27. Provider-service vehicle fitment — 2026-12-21 (SWAGGER-CHECKED; catalog GET live-probed)

- `POST /api/provider-services` and `PUT /api/provider-services/{id}` (multipart)
  accept `BrandIds` (int64[]), `ModelIds` (int64[]), `Years` (int32[]) — sent as
  repeated form keys. `GET` list also filters by `BrandIds`, `ModelIds`, `Years`.
- `ProviderServiceResponseDto` returns `brands[] {id,name}`, `models[] {id,name,brandId}`,
  `years[]` (plus `categories`, `activeDiscount`, `offer`).
- `GET /api/public/brands` (no auth, live-probed): paginated envelope, PageSize ≤ 100,
  each item `{ id, name, image, models: [{ id, name }] }`; 40 brands / 296 models.
  `GET /api/Brands` returns 401 without a token.
- PUT with `BrandIds`, `ModelIds` or `Years` omitted KEEPS the stored list; omitting
  `OrderId` clears it (backend docs, read 2026-12-22, not live-probed). How to
  clear a list is not documented, so the web blocks that edit.
- `Notes` / `IsCompatibleWith`: max 500 each. Images: 5 MB each, 10 per offering.
- Open: `Price` is `double` in Swagger and the docs say money has two decimals, but
  an earlier live probe rejected decimals in multipart. The web still sends whole
  numbers until a write probe is approved.

## 28. Tow cancel rules (backend System Update 2026-12-02) — SWAGGER-CHECKED 2026-12-21, NOT LIVE-PROBED

- `PUT /api/Orders/{id}/cancel` body `CancelOrderDto { cancellationFee?: number }`;
  tow orders only (others 400). Unpaid InWaiting/Ready: no fee. Paid
  InWaiting/Ready/Shipped: admin only, fee required 0..totalPrice (SAR), refund
  `total - fee` via Tap → paymentStatus Refunded. Received → 409. Tap failure →
  order stays Canceled + Paid and 409; calling again retries with the saved fee.
- `PUT /api/trips/{id}/cancel` `CancelTripDto { cancelNote }` (1..500, trimmed);
  admin: any trip not Accepted; already cancelled → 200 no change. Order goes back
  to Ready, stays paid, loses its driver; event `TripCancelled`.
- `GET /api/trips/by-order/{orderId}` → `TowTruckTripResponseDto` (single trip;
  404 = none). Trip status 1..8 (6 Accepted, 8 Canceled).
- Order entity has `cancellationFee` and `paymentExpiresAt`, but Swagger's
  `GET /Orders/{id}` example (OrderSummaryResponseDto) does not list them.
- 2026-12-22 (backend docs + live Swagger): the paid-cancel fee is OPTIONAL.
  Without it the status rule applies: `/api/cancellation-fee-rules` (admin only)
  `GET` list (not paged) → `{id, orderStatus, percentage, isActive, createdAt,
  updatedAt}`; `PUT /{orderStatus}` `{percentage 0..100 (required), isActive
  (default true)}`; `DELETE /{orderStatus}`; 404 = no rule. Only statuses 1, 2, 3.
  Fee = total × percentage / 100, rounded to 2 decimals. No fee and no active
  rule → 400. Payment window: 60 min (1 min in Development/Testing).

## 29. Incomes / admin revenues (`/api/Incomes`) — SWAGGER-CHECKED 2026-12-22, NOT LIVE-PROBED

- Source: backend docs (`miqwad-documentation.runasp.net`, Incomes page) + Swagger.
- `GET /api/Incomes`, Admin only (401 without a token). Filters: `categories`
  (repeated), `fromDate`, `toDate`. One total per category:

| Category        | Source              | `netProfit`                       |
| --------------- | ------------------- | --------------------------------- |
| 1 Sales         | Spare-parts orders  | Miqwad's share, not the full sale |
| 2 Subscriptions | Paid subscriptions  | Amount before VAT                 |
| 3 Services      | Tow-truck orders    | Amount before VAT                 |
| 4 Other         | Cancellation fees   | Amount before VAT                 |

- `data`: `from`, `to`, `items.items[] { id, note, amount, discount, netProfit }`,
  `totalAmount`, `totalDiscount`, `totalNetProfit`. No currency field (SAR).
- Services does not subtract driver costs (not recorded). Dealer payouts are not
  expenses here.
- Assumed: a row's `id` is the category number.

**Re-verification trigger:** first GET with an admin token.

## 30. Service `type` and who sees a service — 2026-12-23 (GET LIVE-PROBED; writes SWAGGER-CHECKED)

- `ServiceType`: 1 Admin, 2 Dealer, 3 WorkshopOwner, 4 SalvageSpecialist,
  5 TowTruckDriver, 6 Driver, 7 General. Live GET returns the number; the Swagger
  example shows the name. The adapter accepts both.
- A provider sees, and can offer, active services of its own type plus General (backend docs).
- `CreateServiceDto` requires `serviceNames` (was `name` until v2.0.x) and `type`. `UpdateServiceDto`: omitted `type` is
  kept, omitted `categoryIds` / `parentServiceId` are removed. No bulk update, no
  `isActive` on update.
- Live catalogue on 2026-12-23: 109 services, all type 7, all active; list order is
  newest id first.
- Unknown: effect of changing a service to type 2 on offers other providers already have.

**Re-verification trigger:** first live type change of a service (no web screen does it since
«منتجات التجار» was removed on 2026-12-28).

### 30.1 Service in use, details and users — 2026-12-28 (backend docs v2.0.2 + live Swagger; list GET LIVE-PROBED; details and writes NOT live-probed)

- List, details, create and update responses carry `isInUse`: a provider offers the
  service or it has sub-services (inactive ones count, deleted ones do not). While true,
  DELETE → 409 and changing `type` → 400; every other field can change.
- `GET /api/Services/{id}` (admin) adds `canDelete`, `canChangeType` and
  `usage { providerServicesCount, childServicesCount, users[] }`. A user has `userName`,
  first saved `address` (or null) and `providerServicesCount`, but **no id**. The list has
  no user count, only `isInUse`.
- Changing name, parent or categories sends `ServiceUpdated` to every active provider
  offering the service.
- Live list 2026-12-28: 111 services (107 type 7, 4 type 2), 89 with `isInUse: true`. No
  parent and child of different types; the docs do not say whether that is refused.

**Re-verification trigger:** first add, move and delete from «إدارة المسميات».

### 30.2 Several offerings per service — 2026-12-28 (owner + GET LIVE-PROBED)

- The backend team lifted the "one offering per service" rule on 2026-12-28. Live proof: the public
  storefront lists offerings 10197 and 10208 of provider 33, both for service 110, with different
  prices and vehicles. A few hours earlier no provider had the same service twice.
- Backend docs v2.0.2 still state the old rule and its 409; treat that line as outdated.
- Unknown: whether two offerings with the same service AND the same vehicles are refused, and a
  second offering from a salvage account. A 409 shows the backend's own message in the form.
- The names come from the same `GET /api/Services` that «إدارة المسميات» manages; for a provider
  token the backend returns its own type plus General (docs).

## 31. Cities and roads endpoints — 2026-12-24 (GET LIVE-PROBED without a token)

- `/api/Cities` returns 404 and is absent from the live Swagger. Existing protected
  routes (`/api/Roads`, `/api/Categories`) return 401 without a token, so 404 means the
  route does not exist. Backend docs (roads §3) say why: `CitiesController.cs` holds a
  copy of `CityCommandService` instead of a controller.
- `/api/Roads/available` returns 404. The documented list for apps is
  `GET /api/public/roads` (200, no token, paginated, with nested city objects).
- City rows still exist: public roads return them with ids and Google place ids.
- Frontend impact: Cities tab, city pickers in add-road and add-user, and the tow
  corridor explorer (`getAvailableRoads`) fail until the backend restores the routes or
  the frontend moves to the public list.

**Update, same day 13:00 UTC:** the backend restored `/api/Cities` (GET, POST) and
`/api/Cities/{id}` (GET, PUT, DELETE), seen in live Swagger and in the owner's admin page.
`CreateCityDto` requires name, countryCode and googlePlaceId. `/api/Roads/available` is
still absent.

**Re-verification trigger:** first live city create, update or delete.

## 32. Admin dashboard counts (`/api/Dashboard/admin`) — SWAGGER-CHECKED 2026-12-27, NOT LIVE-PROBED

- Admin only. `data`: `totalUsers`, `activeUsers`, `inactiveUsers`, `totalCustomers`,
  `inactiveCustomers`, `totalProviders`, `inactiveProviders` (integers).
- "Providers" are dealers, workshops, salvage specialists and tow drivers (backend docs).
- No time series, no comparison with an earlier period, no approval-queue count.

## 33. Provider-service delete and image removal — 2026-12-27/28 (backend docs v2.0.0; images LIVE-PROBED)

- `DELETE /api/provider-services/{id}` returns **409** with a user-facing `message`
  when an order (any status, even deleted), an invoice or a discount (even expired)
  uses the offering; nothing changes. Orders/invoices block permanently, a discount
  until the offering is removed from it. Baskets and favorites do not block.
  Source: backend docs v2.0.0 changelog (Breaking). The 409 itself is NOT live-probed
  (needs an offering used by an order or discount); message wording unknown.
- Removing one image from an offering: **`DELETE /api/provider-services/{id}/attachments/{attachmentId}`**
  (in Swagger since 2026-12-28; not yet in the backend docs). LIVE-PROBED 2026-12-28
  with a dealer token on a test offering (created and deleted): 200 `{success:true}`
  and the image leaves `attachments[]`; the same id again → 404 "attachment N not
  found"; deleting the last image works (offering keeps 0 images, PUT `Files` can
  add again). The stored file stayed publicly reachable after removal.
- Not usable for product images: `GET/PUT/DELETE /api/attachments/{id}` → 401 "this
  attachment does not belong to this user" (a refusal with a message, §2.4);
  `/api/Users/{id}/attachments/{attachmentId}` → 403. PUT `Files` appends (docs: "New
  files are added to the existing ones"); max 10 images per offering.
- Docs v2.0.0 (2026-12-28): "paid" = bought via checkout (has invoice). Scrap
  needs paid for public lists, quotations and chat; workshop needs any active
  one for lists + quotations. An expired subscription keeps status Active —
  use `endDate`. Checkout needs company name + VAT that only dealers can set →
  400 for workshop/scrap until the backend fixes it.

## 34. System settings (`/api/system-settings`) — 2026-12-31 (public GETs LIVE-PROBED; admin GET/PUT SWAGGER- and docs-checked)

- Public GETs answer without a token: names, `brandImageUrl` (null today) and
  `supportEmail`; `/privacy-policy`, `/terms`, `/website-conditions` return `contentAr`/`contentEn`.
  Today only the privacy policy has text (HTML); the other two are null.
- `GET /admin` (Admin) returns everything with raw placeholders; 401 without a token.
- `PUT` (Admin, multipart) replaces every text; one left out is cleared. Without
  `BrandImageFile` the logo stays; there is no way to remove a logo. An empty privacy
  policy falls back to a built-in text. Names and email are required, max 150. The logo size limit is not documented.
- No fields for support phone, social links, currency, language, timezone or feature flags.
