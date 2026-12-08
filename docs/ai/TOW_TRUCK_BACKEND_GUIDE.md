# Tow Truck — Backend Integration Guide (as supplied by the backend team)

> Source: "Tow Truck Order Integration Guide (Front-End & Mobile)" posted by the
> backend team and shared by the product owner on 2026-10-08. Restated here so
> agents stop re-asking for it. It is **documentation, not live-verified truth**:
> where `BACKEND_VERIFIED_FACTS.md` or real responses disagree, those win.
> Known drift: the guide shows `isSuccess` and string enums; the real API returns
> `success` and numeric enums (e.g. `orderType: 3`, `status: 1`, `paymentStatus: null`).
> The guide predates InterCity (`towTruckServiceType`, `intercityTowTruckDetails`,
> fixed `Road.cost`) — see `BACKEND_VERIFIED_FACTS.md` §10.4.

## Workflow

```text
Customer app                     Admin dashboard                    Driver app
1. POST /api/Orders (TowTruck)
   status InWaiting, price 0  ─► NewOrder event
                                 2. PUT /api/Orders/{id}/tow-truck-driver
                                    (driver + cost + duration)
   ◄─ OrderWaiting event            paymentStatus = Pending          (hidden from driver)
3. Pay via Tap SDK
4. POST /api/Orders/{id}/pay ─►  status InWaiting, Paid, ZATCA invoice
                                                                 ◄─ OrderPaid (appears in queue)
                                                                    5. PUT /api/Orders/{id}/accept → Shipped
   ◄─ OrderShipped
                                                                    6. PUT /api/Orders/{id}/complete → Received
   ◄─ OrderCompleted
```

## Admin endpoints

| Action                 | Endpoint                                                                         | Body / notes                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List                   | `GET /api/Orders?OrderType=3&PageNumber=1&PageSize=20`                           | `Status` filter documented but historically ignored by the server (see `TOW_TRUCK_PHASE1.md`)                                                                                          |
| Detail                 | `GET /api/Orders/{id}`                                                           |                                                                                                                                                                                        |
| Assign + quote         | `PUT /api/Orders/{id}/tow-truck-driver`                                          | `{ "towTruckDriverId": number, "cost": number > 0 (Swagger min 0.01), "duration": string 1–100 }` → 200, `paymentStatus = Pending`. Driver must be active, role 5.                     |
| Reassign on paid order | same PUT with new driver                                                         | Backend keeps `Paid` and locks totals to the paid invoice; new driver gets `OrderPaid` immediately. DTO still requires `cost` (ignored for paid per backend team — not live-verified). |
| Unassign               | `DELETE /api/Orders/{id}/tow-truck-driver`                                       | Clears driver and duration. No body.                                                                                                                                                   |
| Driver account         | `PATCH /api/Users/{id}/deactivate` `{ note }` / `PATCH /api/Users/{id}/activate` | Account access only, not availability                                                                                                                                                  |

## Customer / driver endpoints (mobile — context only)

- `POST /api/Orders` multipart: `OrderType=3`, `TowTruck.DestinationAddressTitle` (required),
  `…DestinationAddressDescription`, `…DestinationLatitude/Longitude`, `TowTruck.AddressId`
  **or** `…PickupLatitude/Longitude/PickupAddressTitle`, `TowTruck.VehicleId` **or**
  `…BrandName/BrandModel/BrandYear/PlateNumber`, `TowTruck.Notes`, `TowTruck.Files[]`.
- `POST /api/Orders/{id}/pay` `{ chargeId, paymentMethod }` (Tap / Apple Pay).
- Driver: `GET /api/Orders` returns only assigned **Paid** orders;
  `PUT /api/Orders/{id}/accept` (requires Paid + InWaiting, else 400) → Shipped;
  `PUT /api/Orders/{id}/complete` → Received.

## SignalR — hub `/notificationHub` (Bearer JWT); FCM mirrors these

| Event            | To                | Trigger          | Payload                                                            |
| ---------------- | ----------------- | ---------------- | ------------------------------------------------------------------ |
| `NewOrder`       | Admin dispatchers | customer submits | `{ orderId, orderNumber, type, status, brandName, brandModel, … }` |
| `OrderWaiting`   | Customer          | admin quotes     | `{ orderId, orderNumber, cost, duration }`                         |
| `OrderPaid`      | Driver            | customer pays    | `{ orderId, orderNumber, totalPrice, paidAt }`                     |
| `OrderShipped`   | Customer          | driver accepts   | `{ orderId, orderNumber, status }`                                 |
| `OrderCompleted` | Customer          | driver completes | `{ orderId, completedAt }`                                         |

The admin UI does not consume these yet (see known issue T-7).

## Enums

- OrderStatus **according to the guide**: 1 InWaiting, 2 Shipped (en route), 3 Received, 4 Cancelled.
  **Conflict:** Swagger and the shared source enum (`src/modules/orders/lib/orderEnums.ts`)
  use 1 InWaiting, 2 Ready, 3 Shipped, 4 Received, 5 Canceled, and the tow code
  (cancellation = 5) follows the source. Unresolved — see known issue T-10.
- PaymentStatus: 1 Pending, 2 Paid, 3 Failed, 4 Refunded; `null`/0 on unquoted legacy orders.
- PaymentMethod (guide): 1 CreditCard, 2 DebitCard, 3 ApplePay.
- TowTruckServiceType: 1 IntraCity, 2 InterCity.
- Role: 5 TowTruckDriver.

## Not provided by the backend (do not fake)

Driver online/available/busy state, GPS tracking, server-side service-type filter,
first-assignment eligibility flag, idempotency keys / ETags, a written
status × payment × action eligibility matrix.
